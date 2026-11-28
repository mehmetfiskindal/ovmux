#include "esp32cam_hal.h"
#include "esp32cam_sd_upload.h"

#include <dirent.h>
#include <sys/stat.h>

#include <cerrno>
#include <cstdio>
#include <cstring>
#include <ctime>

#include "driver/sdmmc_host.h"
#include "esp_log.h"
#include "esp_vfs_fat.h"
#include "freertos/FreeRTOS.h"
#include "freertos/semphr.h"
#include "freertos/task.h"
#include "sdmmc_cmd.h"

namespace esp32cam {

namespace {
constexpr const char* TAG = "esp32cam_sd";
constexpr const char* MOUNT_POINT = "/sdcard";
constexpr const char* RECORDINGS_DIR = "/sdcard/recordings";

bool s_sdMounted = false;
sdmmc_card_t* s_card = nullptr;
SemaphoreHandle_t s_recMutex = nullptr;

bool s_recording = false;
bool s_uploadActive = false;
FILE* s_videoFile = nullptr;
FILE* s_audioFile = nullptr;
uint32_t s_audioDataBytes = 0;
uint32_t s_nextRecIndex = 1;
uint32_t s_nextSnapIndex = 1;

struct WavHeader {
  char riff[4] = {'R', 'I', 'F', 'F'};
  uint32_t chunkSize = 36;
  char wave[4] = {'W', 'A', 'V', 'E'};
  char fmt[4] = {'f', 'm', 't', ' '};
  uint32_t subchunk1Size = 16;
  uint16_t audioFormat = 1;  // PCM
  uint16_t numChannels = 1;  // Mono
  uint32_t sampleRate = 16000;
  uint32_t byteRate = 32000;
  uint16_t blockAlign = 2;
  uint16_t bitsPerSample = 16;
  char data[4] = {'d', 'a', 't', 'a'};
  uint32_t subchunk2Size = 0;
};

bool pathExists(const std::string& path) {
  struct stat st = {};
  return stat(path.c_str(), &st) == 0;
}

void ensureRecordingsDir() {
  struct stat st = {};
  if (stat(RECORDINGS_DIR, &st) != 0) {
    mkdir(RECORDINGS_DIR, 0775);
  }
}

// Always picks a brand-new unused filename on MicroSD (reboot-safe, never overwrites).
std::string nextUnusedStem(const char* prefix,
                           const char* ext1,
                           const char* ext2,
                           uint32_t& counter) {
  char stem[32];
  for (uint32_t attempt = 0; attempt < 100000; ++attempt) {
    const uint32_t idx = counter++;
    std::snprintf(stem, sizeof(stem), "%s_%04lu", prefix, static_cast<unsigned long>(idx));
    const std::string p1 = std::string(RECORDINGS_DIR) + "/" + stem + ext1;
    if (pathExists(p1)) continue;
    if (ext2 != nullptr) {
      const std::string p2 = std::string(RECORDINGS_DIR) + "/" + stem + ext2;
      if (pathExists(p2)) continue;
    }
    return stem;
  }
  return "";
}

std::string resolveUniqueSdUploadName(const std::string& requested) {
  return resolveUniqueFilename(requested, [](const std::string& candidate) {
    return pathExists(std::string(RECORDINGS_DIR) + "/" + candidate);
  });
}
}  // namespace

bool initSdCard() {
  if (s_recMutex == nullptr) {
    s_recMutex = xSemaphoreCreateMutex();
  }
  if (s_sdMounted && s_card != nullptr) {
    return true;
  }

  esp_vfs_fat_sdmmc_mount_config_t mountConfig = {};
  mountConfig.format_if_mount_failed = false;
  mountConfig.max_files = 8;
  mountConfig.allocation_unit_size = 16 * 1024;

  sdmmc_host_t host = SDMMC_HOST_DEFAULT();
  // 10 MHz improves 1-bit SDMMC noise margin on ESP32-CAM alongside WiFi + 80 MHz PSRAM
  host.max_freq_khz = 10000;

  sdmmc_slot_config_t slotConfig = SDMMC_SLOT_CONFIG_DEFAULT();
  // 1-bit SDMMC mode: uses CLK=14, CMD=15, D0=2; keeps GPIO 4 (Flash LED) and GPIO 12/13 free!
  slotConfig.width = 1;
  slotConfig.flags |= SDMMC_SLOT_FLAG_INTERNAL_PULLUP;

  esp_err_t ret = esp_vfs_fat_sdmmc_mount(MOUNT_POINT, &host, &slotConfig, &mountConfig, &s_card);
  if (ret != ESP_OK) {
    ESP_LOGE(TAG, "MicroSD mount basarisiz (0x%x). FAT32 kart takili mi?", ret);
    s_card = nullptr;
    s_sdMounted = false;
    return false;
  }

  s_sdMounted = true;
  ensureRecordingsDir();
  ESP_LOGI(TAG, "MicroSD hazir: %s (1-bit SDMMC, 10MHz)", MOUNT_POINT);
  return true;
}

bool remountSdCard() {
  if (s_recMutex == nullptr) {
    s_recMutex = xSemaphoreCreateMutex();
  }
  if (s_recording) {
    stopRecording();
  }

  xSemaphoreTake(s_recMutex, portMAX_DELAY);
  if (s_uploadActive) {
    xSemaphoreGive(s_recMutex);
    ESP_LOGW(TAG, "SD yukleme aktif, remount atlandi");
    return false;
  }
  if (s_card != nullptr) {
    esp_vfs_fat_sdcard_unmount(MOUNT_POINT, s_card);
    s_card = nullptr;
  }
  s_sdMounted = false;
  xSemaphoreGive(s_recMutex);

  vTaskDelay(pdMS_TO_TICKS(50));
  return initSdCard();
}

bool isSdMounted() { return s_sdMounted; }

std::string readSdTextFile(const std::string& path) {
  if (!s_sdMounted) return "";
  FILE* f = std::fopen(path.c_str(), "rb");
  if (!f) return "";

  std::fseek(f, 0, SEEK_END);
  long sz = std::ftell(f);
  std::fseek(f, 0, SEEK_SET);
  if (sz <= 0 || sz > 16384) {
    std::fclose(f);
    return "";
  }

  std::string content(static_cast<size_t>(sz), '\0');
  const size_t readBytes = std::fread(content.data(), 1, static_cast<size_t>(sz), f);
  std::fclose(f);
  content.resize(readBytes);
  return content;
}

bool saveSnapshotToSd(const uint8_t* jpegData, size_t jpegLen, std::string& outFileName) {
  if (jpegData == nullptr || jpegLen == 0) return false;
  if (!s_sdMounted && !remountSdCard()) return false;
  ensureRecordingsDir();

  const std::string stem = nextUnusedStem("snap", ".jpg", nullptr, s_nextSnapIndex);
  if (stem.empty()) return false;
  outFileName = stem + ".jpg";

  std::string fullPath = std::string(RECORDINGS_DIR) + "/" + outFileName;
  FILE* f = std::fopen(fullPath.c_str(), "wb");
  if (!f) return false;

  const size_t written = std::fwrite(jpegData, 1, jpegLen, f);
  std::fclose(f);
  return written == jpegLen;
}

bool startRecording() {
  if (!s_sdMounted && !remountSdCard()) return false;
  if (s_recMutex == nullptr) return false;

  xSemaphoreTake(s_recMutex, portMAX_DELAY);
  if (s_uploadActive) {
    xSemaphoreGive(s_recMutex);
    ESP_LOGW(TAG, "SD yukleme aktif, kayit baslatilamadi");
    return false;
  }
  if (s_recording) {
    xSemaphoreGive(s_recMutex);
    return true;
  }

  ensureRecordingsDir();
  const std::string stem = nextUnusedStem("rec", ".mjpeg", ".wav", s_nextRecIndex);
  if (stem.empty()) {
    xSemaphoreGive(s_recMutex);
    ESP_LOGE(TAG, "Yeni kayit dosya adi olusturulamadi");
    return false;
  }

  const std::string videoPath = std::string(RECORDINGS_DIR) + "/" + stem + ".mjpeg";
  const std::string audioPath = std::string(RECORDINGS_DIR) + "/" + stem + ".wav";

  s_videoFile = std::fopen(videoPath.c_str(), "wb");
  s_audioFile = std::fopen(audioPath.c_str(), "wb");
  if (!s_videoFile || !s_audioFile) {
    if (s_videoFile) std::fclose(s_videoFile);
    if (s_audioFile) std::fclose(s_audioFile);
    s_videoFile = nullptr;
    s_audioFile = nullptr;
    xSemaphoreGive(s_recMutex);
    ESP_LOGE(TAG, "Kayit dosyalari acilamadi");
    return false;
  }

  // DMA-capable internal stdio buffers batch SDMMC writes without PSRAM bounce copies
  std::setvbuf(s_videoFile, nullptr, _IOFBF, 8192);
  std::setvbuf(s_audioFile, nullptr, _IOFBF, 4096);

  WavHeader hdr = {};
  hdr.sampleRate = static_cast<uint32_t>(getAudioSampleRate());
  hdr.byteRate = hdr.sampleRate * hdr.numChannels * (hdr.bitsPerSample / 8);
  std::fwrite(&hdr, sizeof(WavHeader), 1, s_audioFile);

  s_audioDataBytes = 0;
  s_recording = true;
  xSemaphoreGive(s_recMutex);
  ESP_LOGI(TAG, "SD kayit basladi: %s & %s", videoPath.c_str(), audioPath.c_str());
  return true;
}

bool stopRecording() {
  if (s_recMutex == nullptr) return false;

  xSemaphoreTake(s_recMutex, portMAX_DELAY);
  if (!s_recording) {
    xSemaphoreGive(s_recMutex);
    return false;
  }

  s_recording = false;

  if (s_videoFile) {
    std::fflush(s_videoFile);
    std::fclose(s_videoFile);
    s_videoFile = nullptr;
  }

  if (s_audioFile) {
    WavHeader hdr = {};
    hdr.sampleRate = static_cast<uint32_t>(getAudioSampleRate());
    hdr.byteRate = hdr.sampleRate * hdr.numChannels * (hdr.bitsPerSample / 8);
    hdr.subchunk2Size = s_audioDataBytes;
    hdr.chunkSize = 36 + s_audioDataBytes;
    std::fseek(s_audioFile, 0, SEEK_SET);
    std::fwrite(&hdr, sizeof(WavHeader), 1, s_audioFile);
    std::fflush(s_audioFile);
    std::fclose(s_audioFile);
    s_audioFile = nullptr;
  }

  xSemaphoreGive(s_recMutex);
  ESP_LOGI(TAG, "SD kayit durduruldu (audio=%lu bytes)",
           static_cast<unsigned long>(s_audioDataBytes));
  return true;
}

bool isRecording() { return s_recording; }

void feedVideoFrameToRecorder(const uint8_t* jpegData, size_t jpegLen) {
  if (!s_recording || !s_recMutex || !jpegData || jpegLen == 0) return;
  if (xSemaphoreTake(s_recMutex, pdMS_TO_TICKS(10)) == pdTRUE) {
    if (s_recording && s_videoFile) {
      std::fwrite(jpegData, 1, jpegLen, s_videoFile);
    }
    xSemaphoreGive(s_recMutex);
  }
}

void feedAudioPcmToRecorder(const int16_t* samples, size_t count) {
  if (!s_recording || !s_recMutex || !samples || count == 0) return;
  if (xSemaphoreTake(s_recMutex, pdMS_TO_TICKS(5)) == pdTRUE) {
    if (s_recording && s_audioFile) {
      const size_t bytes = count * sizeof(int16_t);
      const size_t written = std::fwrite(samples, 1, bytes, s_audioFile);
      s_audioDataBytes += static_cast<uint32_t>(written);
    }
    xSemaphoreGive(s_recMutex);
  }
}

std::string listRecordingsJson(bool allowRemount) {
  if (!s_sdMounted) {
    if (!allowRemount || !remountSdCard()) {
      return "[]";
    }
  }

  DIR* dir = opendir(RECORDINGS_DIR);
  if (!dir) {
    ESP_LOGW(TAG, "MicroSD okuma hatasi, otomatik yeniden baglanma deneniyor...");
    if (!remountSdCard()) {
      return "[]";
    }
    dir = opendir(RECORDINGS_DIR);
    if (!dir) {
      s_sdMounted = false;
      return "[]";
    }
  }

  std::string out = "[";
  bool first = true;
  struct dirent* ent = nullptr;
  while ((ent = readdir(dir)) != nullptr) {
    if (ent->d_name[0] == '.') continue;
    std::string fullPath = std::string(RECORDINGS_DIR) + "/" + ent->d_name;
    struct stat st = {};
    if (stat(fullPath.c_str(), &st) != 0 || !S_ISREG(st.st_mode)) continue;

    if (!first) out += ",";
    first = false;
    char item[320];
    std::snprintf(item, sizeof(item), "{\"name\":\"%s\",\"size\":%ld}", ent->d_name,
                  static_cast<long>(st.st_size));
    out += item;
  }
  closedir(dir);
  out += "]";
  return out;
}

SdUploadStatus beginSdUpload(const std::string& filename, SdUploadHandle& outHandle) {
  outHandle = {};
  if (!isValidUploadFilename(filename)) {
    return SdUploadStatus::InvalidName;
  }
  if (s_recMutex == nullptr) {
    s_recMutex = xSemaphoreCreateMutex();
  }
  if (!s_sdMounted && !remountSdCard()) {
    return SdUploadStatus::SdNotReady;
  }

  xSemaphoreTake(s_recMutex, portMAX_DELAY);
  if (s_recording || s_uploadActive) {
    xSemaphoreGive(s_recMutex);
    return SdUploadStatus::Busy;
  }
  s_uploadActive = true;
  xSemaphoreGive(s_recMutex);

  ensureRecordingsDir();
  std::string uniqueName = resolveUniqueSdUploadName(filename);
  if (uniqueName.empty()) {
    xSemaphoreTake(s_recMutex, portMAX_DELAY);
    s_uploadActive = false;
    xSemaphoreGive(s_recMutex);
    return SdUploadStatus::IoError;
  }
  outHandle.finalName = uniqueName;
  outHandle.tempPath = std::string(RECORDINGS_DIR) + "/.tmp_" + uniqueName;
  outHandle.finalPath = std::string(RECORDINGS_DIR) + "/" + uniqueName;

  outHandle.file = std::fopen(outHandle.tempPath.c_str(), "wb");
  if (!outHandle.file) {
    const int openErr = errno;
    ESP_LOGW(TAG, "Gecici upload dosyasi acilamadi (%s, errno=%d)", outHandle.tempPath.c_str(),
             openErr);
    xSemaphoreTake(s_recMutex, portMAX_DELAY);
    s_uploadActive = false;
    xSemaphoreGive(s_recMutex);

    if (openErr != ENOSPC) {
      if (!remountSdCard()) {
        outHandle = {};
        return SdUploadStatus::SdNotReady;
      }
      xSemaphoreTake(s_recMutex, portMAX_DELAY);
      if (s_recording || s_uploadActive) {
        xSemaphoreGive(s_recMutex);
        outHandle = {};
        return SdUploadStatus::Busy;
      }
      s_uploadActive = true;
      xSemaphoreGive(s_recMutex);

      ensureRecordingsDir();
      uniqueName = resolveUniqueSdUploadName(filename);
      if (uniqueName.empty()) {
        xSemaphoreTake(s_recMutex, portMAX_DELAY);
        s_uploadActive = false;
        xSemaphoreGive(s_recMutex);
        outHandle = {};
        return SdUploadStatus::IoError;
      }
      outHandle.finalName = uniqueName;
      outHandle.tempPath = std::string(RECORDINGS_DIR) + "/.tmp_" + uniqueName;
      outHandle.finalPath = std::string(RECORDINGS_DIR) + "/" + uniqueName;
      outHandle.file = std::fopen(outHandle.tempPath.c_str(), "wb");
      if (!outHandle.file) {
        ESP_LOGE(TAG, "Remount sonrasi gecici upload dosyasi acilamadi: %s",
                 outHandle.tempPath.c_str());
        xSemaphoreTake(s_recMutex, portMAX_DELAY);
        s_uploadActive = false;
        xSemaphoreGive(s_recMutex);
        outHandle = {};
        return SdUploadStatus::IoError;
      }
    } else {
      outHandle = {};
      return SdUploadStatus::IoError;
    }
  }

  std::setvbuf(outHandle.file, nullptr, _IOFBF, 8192);
  return SdUploadStatus::Ok;
}

bool finishSdUpload(SdUploadHandle& handle, bool commit, std::string* outSavedName) {
  bool ok = false;
  std::string savedName = handle.finalName;
  if (handle.file != nullptr) {
    const bool flushOk = commit ? (std::fflush(handle.file) == 0) : true;
    const bool closeOk = (std::fclose(handle.file) == 0);
    handle.file = nullptr;

    if (commit && flushOk && closeOk) {
      // Never overwrite an existing recording: if target appeared, pick next unique name.
      if (pathExists(handle.finalPath)) {
        const std::string nextName = resolveUniqueSdUploadName(handle.finalName);
        if (!nextName.empty()) {
          savedName = nextName;
          handle.finalName = nextName;
          handle.finalPath = std::string(RECORDINGS_DIR) + "/" + nextName;
        }
      }
      if (!pathExists(handle.finalPath) &&
          std::rename(handle.tempPath.c_str(), handle.finalPath.c_str()) == 0) {
        ok = true;
      } else {
        ESP_LOGE(TAG, "Upload dosyasi yeniden adlandirilamadi: %s -> %s",
                 handle.tempPath.c_str(), handle.finalPath.c_str());
        std::remove(handle.tempPath.c_str());
      }
    } else {
      std::remove(handle.tempPath.c_str());
    }
  } else if (!handle.tempPath.empty()) {
    std::remove(handle.tempPath.c_str());
  }

  if (s_recMutex != nullptr) {
    xSemaphoreTake(s_recMutex, portMAX_DELAY);
    s_uploadActive = false;
    xSemaphoreGive(s_recMutex);
  }
  if (ok && outSavedName != nullptr) {
    *outSavedName = savedName;
  }
  handle = {};
  return ok;
}

}  // namespace esp32cam
