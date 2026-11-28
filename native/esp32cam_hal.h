#pragma once

#include <cstddef>
#include <cstdint>
#include <cstdio>
#include <string>

namespace esp32cam {

// AI-Thinker ESP32-CAM (ESP-32S) pin definitions
constexpr int PIN_CAM_PWDN = 32;
constexpr int PIN_CAM_RESET = -1;
constexpr int PIN_CAM_XCLK = 0;
constexpr int PIN_CAM_SIOD = 26;
constexpr int PIN_CAM_SIOC = 27;
constexpr int PIN_CAM_Y9 = 35;
constexpr int PIN_CAM_Y8 = 34;
constexpr int PIN_CAM_Y7 = 39;
constexpr int PIN_CAM_Y6 = 36;
constexpr int PIN_CAM_Y5 = 21;
constexpr int PIN_CAM_Y4 = 19;
constexpr int PIN_CAM_Y3 = 18;
constexpr int PIN_CAM_Y2 = 5;
constexpr int PIN_CAM_VSYNC = 25;
constexpr int PIN_CAM_HREF = 23;
constexpr int PIN_CAM_PCLK = 22;

constexpr int PIN_FLASH_LED = 4;

// SDMMC 1-bit pins (leaves GPIO 4 free for flash LED & GPIO 12/13 free)
constexpr int PIN_SD_CLK = 14;
constexpr int PIN_SD_CMD = 15;
constexpr int PIN_SD_D0 = 2;

#ifndef ESP32CAM_AUDIO_ADC_CHANNEL
// ADC1_CHANNEL_5 = GPIO 33 (WiFi-safe ADC1 channel on ESP32-CAM)
#define ESP32CAM_AUDIO_ADC_CHANNEL 5
#endif

#ifndef ESP32CAM_AUDIO_SAMPLE_RATE
#define ESP32CAM_AUDIO_SAMPLE_RATE 16000
#endif

#ifndef ESP32CAM_DEFAULT_WIFI_SSID
#define ESP32CAM_DEFAULT_WIFI_SSID ""
#endif

#ifndef ESP32CAM_DEFAULT_WIFI_PASS
#define ESP32CAM_DEFAULT_WIFI_PASS ""
#endif

#ifndef ESP32CAM_DEFAULT_API_TOKEN
#define ESP32CAM_DEFAULT_API_TOKEN ""
#endif

struct RuntimeConfig {
  std::string wifiSsid = ESP32CAM_DEFAULT_WIFI_SSID;
  std::string wifiPassword = ESP32CAM_DEFAULT_WIFI_PASS;
  std::string apSsid = "OvMux-CAM";
  std::string apPassword = "geastack123";
  std::string hostname = "OvMux";
  std::string frameSize = "VGA";
  int jpegQuality = 15;
  int audioSampleRate = ESP32CAM_AUDIO_SAMPLE_RATE;
  int audioGain = 2;
  bool autoRecord = false;
  int httpPort = 80;
  std::string apiToken = ESP32CAM_DEFAULT_API_TOKEN;
  int maxUploadMb = 128;
};

struct DeviceStatus {
  bool sdMounted = false;
  bool cameraReady = false;
  bool audioReady = false;
  bool wifiConnected = false;
  bool recording = false;
  bool flashOn = false;
  std::string ip = "0.0.0.0";
  uint32_t freeHeap = 0;
  uint32_t freePsram = 0;
  int streamClients = 0;
  float streamFps = 0.0f;
};

// Camera
bool initCamera(const std::string& frameSize, int jpegQuality);
bool setCameraSettings(const std::string& frameSize, int jpegQuality);
bool isCameraReady();
void setFlashLed(bool on);
bool isFlashLedOn();

// Audio (3.5mm analog jack -> ADC1 continuous DMA -> 16-bit PCM)
bool initAudio(int sampleRate, int gain);
bool isAudioReady();
int getAudioSampleRate();
size_t readAudioPcm(int16_t* outSamples, size_t maxSamples, uint32_t timeoutMs);

// MicroSD
bool initSdCard();
bool remountSdCard();
bool isSdMounted();
std::string readSdTextFile(const std::string& path);
bool saveSnapshotToSd(const uint8_t* jpegData, size_t jpegLen, std::string& outFileName);
bool startRecording();
bool stopRecording();
bool isRecording();
void feedVideoFrameToRecorder(const uint8_t* jpegData, size_t jpegLen);
void feedAudioPcmToRecorder(const int16_t* samples, size_t count);
std::string listRecordingsJson(bool allowRemount = false);

enum class SdUploadStatus {
  Ok,
  InvalidName,
  Busy,
  SdNotReady,
  IoError,
};

struct SdUploadHandle {
  std::FILE* file = nullptr;
  std::string tempPath;
  std::string finalPath;
  std::string finalName;
};

SdUploadStatus beginSdUpload(const std::string& filename, SdUploadHandle& outHandle);
bool finishSdUpload(SdUploadHandle& handle, bool commit, std::string* outSavedName = nullptr);

// WiFi & HTTP Server
bool connectWifi(const std::string& ssid,
                 const std::string& password,
                 const std::string& apSsid,
                 const std::string& apPassword);
bool isWifiConnected();
std::string getDeviceIp();
bool startHttpServer(int port, const std::string& apiToken = "", int maxUploadMb = 128);
int getActiveStreamClients();
float getStreamFps();

// Status & Config
RuntimeConfig loadConfigFromSd();
DeviceStatus getStatus();
void initControls();
bool updateCamera(const std::string& frameSize, int jpegQuality);
std::string updateRecording(bool start);
std::string getStatusJson();

}  // namespace esp32cam
