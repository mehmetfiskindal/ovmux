#include "esp32cam_hal.h"

#include "driver/gpio.h"
#include "esp_camera.h"
#include "esp_log.h"
#include "esp_psram.h"

namespace esp32cam {

namespace {
constexpr const char* TAG = "esp32cam_cam";
bool s_cameraReady = false;
bool s_flashOn = false;

framesize_t parseFrameSize(const std::string& name) {
  if (name == "QVGA") return FRAMESIZE_QVGA;
  if (name == "SVGA") return FRAMESIZE_SVGA;
  return FRAMESIZE_VGA;
}
}  // namespace

bool initCamera(const std::string& frameSize, int jpegQuality) {
  gpio_config_t io_conf = {};
  io_conf.pin_bit_mask = (1ULL << PIN_FLASH_LED);
  io_conf.mode = GPIO_MODE_OUTPUT;
  io_conf.pull_down_en = GPIO_PULLDOWN_DISABLE;
  io_conf.pull_up_en = GPIO_PULLUP_DISABLE;
  io_conf.intr_type = GPIO_INTR_DISABLE;
  gpio_config(&io_conf);
  gpio_set_level(static_cast<gpio_num_t>(PIN_FLASH_LED), 0);
  s_flashOn = false;

  camera_config_t config = {};
  config.ledc_channel = LEDC_CHANNEL_0;
  config.ledc_timer = LEDC_TIMER_0;
  config.pin_d0 = PIN_CAM_Y2;
  config.pin_d1 = PIN_CAM_Y3;
  config.pin_d2 = PIN_CAM_Y4;
  config.pin_d3 = PIN_CAM_Y5;
  config.pin_d4 = PIN_CAM_Y6;
  config.pin_d5 = PIN_CAM_Y7;
  config.pin_d6 = PIN_CAM_Y8;
  config.pin_d7 = PIN_CAM_Y9;
  config.pin_xclk = PIN_CAM_XCLK;
  config.pin_pclk = PIN_CAM_PCLK;
  config.pin_vsync = PIN_CAM_VSYNC;
  config.pin_href = PIN_CAM_HREF;
  config.pin_sccb_sda = PIN_CAM_SIOD;
  config.pin_sccb_scl = PIN_CAM_SIOC;
  config.pin_pwdn = PIN_CAM_PWDN;
  config.pin_reset = PIN_CAM_RESET;
  // 16 MHz XCLK pairs with 80 MHz PSRAM + triple framebuffers for higher FPS without NO-SOI
  config.xclk_freq_hz = 16000000;
  config.pixel_format = PIXFORMAT_JPEG;
  config.grab_mode = CAMERA_GRAB_LATEST;

  const bool hasPsram = esp_psram_is_initialized();
  if (hasPsram) {
    config.frame_size = parseFrameSize(frameSize);
    config.jpeg_quality = jpegQuality;
    config.fb_count = 3;
    config.fb_location = CAMERA_FB_IN_PSRAM;
  } else {
    ESP_LOGW(TAG, "PSRAM bulunamadi, QVGA ve tek framebuffer kullaniliyor");
    config.frame_size = FRAMESIZE_QVGA;
    config.jpeg_quality = 16;
    config.fb_count = 1;
    config.fb_location = CAMERA_FB_IN_DRAM;
  }

  esp_err_t err = esp_camera_init(&config);
  if (err != ESP_OK) {
    ESP_LOGE(TAG, "esp_camera_init basarisiz: 0x%x", err);
    s_cameraReady = false;
    return false;
  }

  sensor_t* sensor = esp_camera_sensor_get();
  if (sensor != nullptr) {
    sensor->set_vflip(sensor, 0);
    sensor->set_hmirror(sensor, 0);
    sensor->set_brightness(sensor, 0);
    sensor->set_saturation(sensor, 0);
  }

  s_cameraReady = true;
  ESP_LOGI(TAG, "OV2640 kamera hazir (frame=%s, quality=%d, psram=%d)",
           frameSize.c_str(), jpegQuality, hasPsram ? 1 : 0);
  return true;
}

bool isCameraReady() { return s_cameraReady; }

bool setCameraSettings(const std::string& frameSize, int jpegQuality) {
  if (!s_cameraReady) return false;
  sensor_t* sensor = esp_camera_sensor_get();
  if (sensor == nullptr) return false;

  if (!frameSize.empty()) {
    sensor->set_framesize(sensor, parseFrameSize(frameSize));
  }
  if (jpegQuality >= 6 && jpegQuality <= 40) {
    sensor->set_quality(sensor, jpegQuality);
  }
  return true;
}

void setFlashLed(bool on) {
  s_flashOn = on;
  gpio_set_level(static_cast<gpio_num_t>(PIN_FLASH_LED), on ? 1 : 0);
}

bool isFlashLedOn() { return s_flashOn; }

}  // namespace esp32cam
