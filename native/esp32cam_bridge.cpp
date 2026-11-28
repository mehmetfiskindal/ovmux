#include "esp32cam_controls_binding.h"

#include <mutex>
#include <utility>

#include "cJSON.h"
#include "esp_heap_caps.h"
#include "esp_log.h"

// Entry generated from src/index.ts by geatsc.
void ovmux_register_controls();

namespace esp32cam {

namespace {
constexpr const char* TAG = "esp32cam_bridge";
std::function<void()> s_startApp;
CameraControl s_cameraControl;
RecordingControl s_recordingControl;
StatusControl s_statusControl;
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

void registerOvMuxControls(std::function<void()> startApp, CameraControl camera,
                           RecordingControl recording, StatusControl status) {
  s_startApp = std::move(startApp);
  s_cameraControl = std::move(camera);
  s_recordingControl = std::move(recording);
  s_statusControl = std::move(status);
}

void initControls() {
  // The HTTP server and the app entry point can initialize controls in either order.
  static std::once_flag initialized;
  std::call_once(initialized, ovmux_register_controls);
}

bool updateCamera(const std::string& frameSize, int jpegQuality) {
  return s_cameraControl(frameSize, jpegQuality);
}

std::string updateRecording(bool start) {
  return s_recordingControl(start);
}

std::string getStatusJson() {
  const DeviceStatus st = getStatus();
  return s_statusControl(st.sdMounted, st.cameraReady, st.audioReady, st.wifiConnected,
                         st.recording, st.flashOn, st.ip, st.freeHeap, st.freePsram,
                         st.streamClients, st.streamFps);
}

}  // namespace esp32cam

// Preserve the native firmware's app entry point.
void gea_app_main() {
  esp32cam::initControls();
  esp32cam::s_startApp();
}
