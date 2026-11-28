#include "esp32cam_hal.h"

#include <cstdio>

#include "cJSON.h"
#include "esp_heap_caps.h"
#include "esp_log.h"

namespace esp32cam {

namespace {
constexpr const char* TAG = "esp32cam_bridge";
}

RuntimeConfig loadConfigFromSd() {
  RuntimeConfig cfg;
  std::string raw = readSdTextFile("/sdcard/config.json");
  if (raw.empty()) {
    ESP_LOGW(TAG, "/sdcard/config.json bulunamadi, varsayilan ayarlar kullaniliyor");
    return cfg;
  }

  cJSON* root = cJSON_Parse(raw.c_str());
  if (!root) {
    ESP_LOGE(TAG, "config.json ayristirilamadi");
    return cfg;
  }

  auto readStr = [&](const char* key, std::string& target) {
    cJSON* item = cJSON_GetObjectItemCaseSensitive(root, key);
    if (cJSON_IsString(item) && item->valuestring) target = item->valuestring;
  };
  auto readInt = [&](const char* key, int& target) {
    cJSON* item = cJSON_GetObjectItemCaseSensitive(root, key);
    if (cJSON_IsNumber(item)) target = item->valueint;
  };
  auto readBool = [&](const char* key, bool& target) {
    cJSON* item = cJSON_GetObjectItemCaseSensitive(root, key);
    if (cJSON_IsBool(item)) target = cJSON_IsTrue(item);
  };

  readStr("wifiSsid", cfg.wifiSsid);
  readStr("wifiPassword", cfg.wifiPassword);
  readStr("apSsid", cfg.apSsid);
  readStr("apPassword", cfg.apPassword);
  readStr("hostname", cfg.hostname);
  readStr("frameSize", cfg.frameSize);
  readInt("jpegQuality", cfg.jpegQuality);
  readInt("audioSampleRate", cfg.audioSampleRate);
  readInt("audioGain", cfg.audioGain);
  readBool("autoRecord", cfg.autoRecord);
  readInt("httpPort", cfg.httpPort);
  readStr("apiToken", cfg.apiToken);
  readInt("maxUploadMb", cfg.maxUploadMb);

  cJSON_Delete(root);
  return cfg;
}

DeviceStatus getStatus() {
  DeviceStatus st;
  st.sdMounted = isSdMounted();
  st.cameraReady = isCameraReady();
  st.audioReady = isAudioReady();
  st.wifiConnected = isWifiConnected();
  st.recording = isRecording();
  st.flashOn = isFlashLedOn();
  st.ip = getDeviceIp();
  st.freeHeap = static_cast<uint32_t>(heap_caps_get_free_size(MALLOC_CAP_INTERNAL));
  st.freePsram = static_cast<uint32_t>(heap_caps_get_free_size(MALLOC_CAP_SPIRAM));
  st.streamClients = getActiveStreamClients();
  st.streamFps = getStreamFps();
  return st;
}

std::string getStatusJson() {
  const DeviceStatus st = getStatus();
  char buf[416];
  std::snprintf(
      buf, sizeof(buf),
      "{\"sdMounted\":%s,\"cameraReady\":%s,\"audioReady\":%s,\"wifiConnected\":%s,"
      "\"recording\":%s,\"flashOn\":%s,\"ip\":\"%s\",\"freeHeap\":%lu,\"freePsram\":%lu,"
      "\"streamClients\":%d,\"fps\":%.1f}",
      st.sdMounted ? "true" : "false", st.cameraReady ? "true" : "false",
      st.audioReady ? "true" : "false", st.wifiConnected ? "true" : "false",
      st.recording ? "true" : "false", st.flashOn ? "true" : "false", st.ip.c_str(),
      static_cast<unsigned long>(st.freeHeap), static_cast<unsigned long>(st.freePsram),
      st.streamClients, static_cast<double>(st.streamFps));
  return buf;
}

}  // namespace esp32cam
