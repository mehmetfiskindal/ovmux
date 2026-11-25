#include "esp32cam_hal.h"

#include <algorithm>
#include <cstring>

#include "esp_adc/adc_continuous.h"
#include "esp_log.h"
#include "freertos/FreeRTOS.h"
#include "freertos/ringbuf.h"
#include "freertos/task.h"

namespace esp32cam {

namespace {
constexpr const char* TAG = "esp32cam_audio";
constexpr size_t ADC_READ_FRAME_BYTES = 512;
constexpr size_t AUDIO_RINGBUF_BYTES = 32 * 1024;

adc_continuous_handle_t s_adcHandle = nullptr;
RingbufHandle_t s_pcmRing = nullptr;
TaskHandle_t s_audioTask = nullptr;
bool s_audioReady = false;
int s_sampleRate = ESP32CAM_AUDIO_SAMPLE_RATE;
int s_gain = 2;

void audioCaptureTask(void*) {
  uint8_t rawBuf[ADC_READ_FRAME_BYTES];
  int16_t pcmBuf[ADC_READ_FRAME_BYTES / sizeof(adc_digi_output_data_t)];

  // Running DC offset estimator (centers ~1.65V analog bias around 0)
  float dcEstimate = 2048.0f;

  while (true) {
    uint32_t outLen = 0;
    esp_err_t ret = adc_continuous_read(s_adcHandle, rawBuf, sizeof(rawBuf), &outLen, 100);
    if (ret != ESP_OK || outLen == 0) {
      vTaskDelay(pdMS_TO_TICKS(2));
      continue;
    }

    size_t sampleCount = 0;
    for (uint32_t i = 0; i + sizeof(adc_digi_output_data_t) <= outLen;
         i += sizeof(adc_digi_output_data_t)) {
      const auto* p = reinterpret_cast<const adc_digi_output_data_t*>(&rawBuf[i]);
      const float rawVal = static_cast<float>(p->type1.data & 0x0FFF);

      // Slow high-pass DC removal
      dcEstimate = dcEstimate * 0.995f + rawVal * 0.005f;
      float centered = (rawVal - dcEstimate) * static_cast<float>(s_gain * 8);
      if (centered > 32767.0f) centered = 32767.0f;
      if (centered < -32768.0f) centered = -32768.0f;
      pcmBuf[sampleCount++] = static_cast<int16_t>(centered);
    }

    if (sampleCount > 0) {
      // Feed SD card WAV recorder if active
      if (isRecording()) {
        feedAudioPcmToRecorder(pcmBuf, sampleCount);
      }

      // Push into live HTTP /audio ring buffer (drop oldest if no client reads fast enough)
      const size_t bytes = sampleCount * sizeof(int16_t);
      if (xRingbufferSend(s_pcmRing, pcmBuf, bytes, 0) != pdTRUE) {
        size_t discardSize = 0;
        void* old = xRingbufferReceiveUpTo(s_pcmRing, &discardSize, 0, bytes);
        if (old != nullptr) {
          vRingbufferReturnItem(s_pcmRing, old);
        }
        xRingbufferSend(s_pcmRing, pcmBuf, bytes, 0);
      }
    }
  }
}
}  // namespace

bool initAudio(int sampleRate, int gain) {
  s_sampleRate = std::clamp(sampleRate, 8000, 22050);
  s_gain = std::clamp(gain, 1, 8);

  s_pcmRing = xRingbufferCreate(AUDIO_RINGBUF_BYTES, RINGBUF_TYPE_BYTEBUF);
  if (s_pcmRing == nullptr) {
    ESP_LOGE(TAG, "Audio ring buffer olusturulamadi");
    return false;
  }

  adc_continuous_handle_cfg_t adcConfig = {};
  adcConfig.max_store_buf_size = 4096;
  adcConfig.conv_frame_size = ADC_READ_FRAME_BYTES;

  esp_err_t err = adc_continuous_new_handle(&adcConfig, &s_adcHandle);
  if (err != ESP_OK) {
    ESP_LOGE(TAG, "adc_continuous_new_handle basarisiz: 0x%x", err);
    return false;
  }

  adc_digi_pattern_config_t pattern = {};
  pattern.atten = ADC_ATTEN_DB_12;
  pattern.channel = static_cast<uint8_t>(ESP32CAM_AUDIO_ADC_CHANNEL);
  pattern.unit = ADC_UNIT_1;
  pattern.bit_width = ADC_BITWIDTH_12;

  adc_continuous_config_t digConfig = {};
  digConfig.sample_freq_hz = static_cast<uint32_t>(s_sampleRate);
  digConfig.conv_mode = ADC_CONV_SINGLE_UNIT_1;
  digConfig.format = ADC_DIGI_OUTPUT_FORMAT_TYPE1;
  digConfig.pattern_num = 1;
  digConfig.adc_pattern = &pattern;

  err = adc_continuous_config(s_adcHandle, &digConfig);
  if (err != ESP_OK) {
    ESP_LOGE(TAG, "adc_continuous_config basarisiz: 0x%x", err);
    return false;
  }

  err = adc_continuous_start(s_adcHandle);
  if (err != ESP_OK) {
    ESP_LOGE(TAG, "adc_continuous_start basarisiz: 0x%x", err);
    return false;
  }

  BaseType_t ok = xTaskCreatePinnedToCore(audioCaptureTask, "esp32cam_audio", 4096, nullptr, 5,
                                          &s_audioTask, 0);
  if (ok != pdPASS) {
    ESP_LOGE(TAG, "Audio task baslatilamadi");
    return false;
  }

  s_audioReady = true;
  ESP_LOGI(TAG, "Analog 3.5mm ses yakalama hazir (ADC1_CH%d, %d Hz, gain=%d)",
           ESP32CAM_AUDIO_ADC_CHANNEL, s_sampleRate, s_gain);
  return true;
}

bool isAudioReady() { return s_audioReady; }

int getAudioSampleRate() { return s_sampleRate; }

size_t readAudioPcm(int16_t* outSamples, size_t maxSamples, uint32_t timeoutMs) {
  if (!s_audioReady || s_pcmRing == nullptr || outSamples == nullptr || maxSamples == 0) {
    return 0;
  }
  size_t itemSize = 0;
  void* item = xRingbufferReceiveUpTo(s_pcmRing, &itemSize, pdMS_TO_TICKS(timeoutMs),
                                      maxSamples * sizeof(int16_t));
  if (item == nullptr || itemSize == 0) {
    return 0;
  }
  const size_t usableBytes = (itemSize / sizeof(int16_t)) * sizeof(int16_t);
  std::memcpy(outSamples, item, usableBytes);
  vRingbufferReturnItem(s_pcmRing, item);
  return usableBytes / sizeof(int16_t);
}

}  // namespace esp32cam
