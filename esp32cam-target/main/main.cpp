#include "esp32cam_hal.h"

#include "esp_log.h"
#include "nvs_flash.h"

void gea_app_main();

namespace {
constexpr const char* TAG = "ovmux_main";

void initNvs() {
  esp_err_t ret = nvs_flash_init();
  if (ret == ESP_ERR_NVS_NO_FREE_PAGES || ret == ESP_ERR_NVS_NEW_VERSION_FOUND) {
    ESP_ERROR_CHECK(nvs_flash_erase());
    ret = nvs_flash_init();
  }
  ESP_ERROR_CHECK(ret);
}
}  // namespace

extern "C" void app_main(void) {
  initNvs();

  esp32cam::initControls();

  const bool sdReady = esp32cam::initSdCard();
  const esp32cam::RuntimeConfig cfg = esp32cam::loadConfigFromSd();

  ESP_LOGI(TAG, "OvMux baslatiliyor (sd=%d, frame=%s, quality=%d, port=%d)",
           sdReady ? 1 : 0, cfg.frameSize.c_str(), cfg.jpegQuality, cfg.httpPort);

  esp32cam::initCamera(cfg.frameSize, cfg.jpegQuality);

#ifdef ESP32CAM_ENABLE_ANALOG_AUDIO
  esp32cam::initAudio(cfg.audioSampleRate, cfg.audioGain);
#endif

  esp32cam::connectWifi(cfg.wifiSsid, cfg.wifiPassword, cfg.apSsid, cfg.apPassword);
  esp32cam::startHttpServer(cfg.httpPort, cfg.apiToken, cfg.maxUploadMb);

  if (cfg.autoRecord && esp32cam::isSdMounted()) {
    esp32cam::startRecording();
  }

  gea_app_main();
}
