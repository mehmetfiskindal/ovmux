#include "esp32cam_hal.h"
#include "esp32cam_sd_upload.h"
#include "esp32cam_security.h"
#include "esp32cam_web_ui.h"

#include <atomic>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <memory>

#include "esp_camera.h"
#include "esp_event.h"
#include "esp_http_server.h"
#include "esp_log.h"
#include "esp_netif.h"
#include "esp_timer.h"
#include "esp_wifi.h"
#include "freertos/FreeRTOS.h"
#include "freertos/event_groups.h"
#include "freertos/semphr.h"
#include "lwip/sockets.h"
#include "nvs_flash.h"

namespace esp32cam {

namespace {
constexpr const char* TAG = "esp32cam_http";
constexpr EventBits_t WIFI_CONNECTED_BIT = BIT0;
constexpr EventBits_t WIFI_FAIL_BIT = BIT1;

EventGroupHandle_t s_wifiEvents = nullptr;
bool s_wifiConnected = false;
bool s_isSoftAp = false;
int s_retryCount = 0;
std::string s_ipAddr = "0.0.0.0";
httpd_handle_t s_server = nullptr;
httpd_handle_t s_streamServer = nullptr;
int s_streamPort = 81;
std::string s_apiToken;
size_t s_maxUploadBytes = DEFAULT_MAX_UPLOAD_BYTES;
std::atomic<int> s_streamClients{0};
std::atomic<int> s_streamFpsX10{0};
SemaphoreHandle_t s_wifiPsMutex = nullptr;
int s_wifiBoostRefCount = 0;

void setSecurityHeaders(httpd_req_t* req) {
  httpd_resp_set_hdr(req, "X-Content-Type-Options", "nosniff");
  httpd_resp_set_hdr(req, "X-Frame-Options", "DENY");
  httpd_resp_set_hdr(req, "Referrer-Policy", "no-referrer");
}

std::string getRequestHeader(httpd_req_t* req, const char* name) {
  const size_t len = httpd_req_get_hdr_value_len(req, name);
  if (len == 0 || len > 256) {
    return "";
  }
  std::string out(len + 1, '\0');
  if (httpd_req_get_hdr_value_str(req, name, out.data(), out.size()) != ESP_OK) {
    return "";
  }
  out.resize(std::strlen(out.c_str()));
  return out;
}

std::string getQueryParam(httpd_req_t* req, const char* key) {
  char query[256] = {};
  if (httpd_req_get_url_query_str(req, query, sizeof(query)) != ESP_OK) {
    return "";
  }
  char val[160] = {};
  if (httpd_query_key_value(query, key, val, sizeof(val)) != ESP_OK) {
    return "";
  }
  return std::string(val);
}

bool checkRequestAuthorized(httpd_req_t* req) {
  if (s_apiToken.empty()) {
    return true;
  }
  const std::string authHdr = getRequestHeader(req, "Authorization");
  const std::string apiKeyHdr = getRequestHeader(req, "X-API-Key");
  const std::string queryTok = getQueryParam(req, "token");
  return isAuthorizedRequest(s_apiToken, authHdr, apiKeyHdr, queryTok);
}

bool requireAuth(httpd_req_t* req) {
  if (checkRequestAuthorized(req)) {
    return true;
  }
  setSecurityHeaders(req);
  httpd_resp_set_status(req, "401 Unauthorized");
  httpd_resp_set_type(req, "application/json");
  httpd_resp_set_hdr(req, "WWW-Authenticate", "Bearer realm=\"OvMux\"");
  httpd_resp_send(req, "{\"ok\":false,\"error\":\"Yetkisiz erisim\"}", HTTPD_RESP_USE_STRLEN);
  return false;
}

void acquireWifiPerfBoost() {
  if (s_wifiPsMutex == nullptr) return;
  xSemaphoreTake(s_wifiPsMutex, portMAX_DELAY);
  s_wifiBoostRefCount++;
  if (!s_isSoftAp && s_wifiBoostRefCount == 1) {
    esp_wifi_set_ps(WIFI_PS_NONE);
  }
  xSemaphoreGive(s_wifiPsMutex);
}

void releaseWifiPerfBoost() {
  if (s_wifiPsMutex == nullptr) return;
  xSemaphoreTake(s_wifiPsMutex, portMAX_DELAY);
  if (s_wifiBoostRefCount > 0) {
    s_wifiBoostRefCount--;
    if (!s_isSoftAp && s_wifiBoostRefCount == 0) {
      esp_wifi_set_ps(WIFI_PS_MIN_MODEM);
    }
  }
  xSemaphoreGive(s_wifiPsMutex);
}

void wifiEventHandler(void*, esp_event_base_t base, int32_t eventId, void* eventData) {
  if (base == WIFI_EVENT && eventId == WIFI_EVENT_STA_START) {
    esp_wifi_connect();
  } else if (base == WIFI_EVENT && eventId == WIFI_EVENT_STA_DISCONNECTED) {
    s_wifiConnected = false;
    if (s_retryCount < 6) {
      s_retryCount++;
      esp_wifi_connect();
    } else if (s_wifiEvents) {
      xEventGroupSetBits(s_wifiEvents, WIFI_FAIL_BIT);
    }
  } else if (base == IP_EVENT && eventId == IP_EVENT_STA_GOT_IP) {
    const auto* evt = static_cast<ip_event_got_ip_t*>(eventData);
    char ipBuf[32];
    std::snprintf(ipBuf, sizeof(ipBuf), IPSTR, IP2STR(&evt->ip_info.ip));
    s_ipAddr = ipBuf;
    s_wifiConnected = true;
    s_retryCount = 0;
    ESP_LOGI(TAG, "WiFi baglandi! IP: %s", s_ipAddr.c_str());
    if (s_wifiEvents) {
      xEventGroupSetBits(s_wifiEvents, WIFI_CONNECTED_BIT);
    }
  }
}

esp_err_t handleIndex(httpd_req_t* req) {
  setSecurityHeaders(req);
  httpd_resp_set_type(req, "text/html; charset=utf-8");
  return httpd_resp_send(req, INDEX_HTML, HTTPD_RESP_USE_STRLEN);
}

esp_err_t handleStreamRedirect(httpd_req_t* req) {
  if (!requireAuth(req)) return ESP_OK;
  setSecurityHeaders(req);
  char loc[96];
  std::snprintf(loc, sizeof(loc), "http://%s:%d/stream", s_ipAddr.c_str(), s_streamPort);
  httpd_resp_set_status(req, "302 Found");
  httpd_resp_set_hdr(req, "Location", loc);
  return httpd_resp_send(req, nullptr, 0);
}

esp_err_t handleStream(httpd_req_t* req) {
  if (!requireAuth(req)) return ESP_OK;
  setSecurityHeaders(req);
  if (!isCameraReady()) {
    httpd_resp_send_err(req, HTTPD_500_INTERNAL_SERVER_ERROR, "Kamera hazir degil");
    return ESP_FAIL;
  }

  // Disable Nagle algorithm for lower frame-to-frame latency
  const int sockfd = httpd_req_to_sockfd(req);
  if (sockfd >= 0) {
    int nodelay = 1;
    setsockopt(sockfd, IPPROTO_TCP, TCP_NODELAY, &nodelay, sizeof(nodelay));
  }

  static constexpr const char* STREAM_CONTENT_TYPE =
      "multipart/x-mixed-replace;boundary=geastackframe";
  static constexpr const char* STREAM_PART =
      "\r\n--geastackframe\r\nContent-Type: image/jpeg\r\nContent-Length: %u\r\n\r\n";

  httpd_resp_set_type(req, STREAM_CONTENT_TYPE);
  httpd_resp_set_hdr(req, "Cache-Control", "no-cache");

  s_streamClients.fetch_add(1);
  acquireWifiPerfBoost();

  esp_err_t res = ESP_OK;
  char partBuf[128];
  int64_t fpsWindowStart = esp_timer_get_time();
  int framesInWindow = 0;

  while (true) {
    camera_fb_t* fb = esp_camera_fb_get();
    if (!fb) {
      res = ESP_FAIL;
      break;
    }

    if (isRecording()) {
      feedVideoFrameToRecorder(fb->buf, fb->len);
    }

    const int hlen =
        std::snprintf(partBuf, sizeof(partBuf), STREAM_PART, static_cast<unsigned>(fb->len));
    res = httpd_resp_send_chunk(req, partBuf, static_cast<size_t>(hlen));
    if (res == ESP_OK) {
      res = httpd_resp_send_chunk(req, reinterpret_cast<const char*>(fb->buf), fb->len);
    }

    esp_camera_fb_return(fb);
    if (res != ESP_OK) break;

    framesInWindow++;
    const int64_t nowUs = esp_timer_get_time();
    const int64_t elapsedUs = nowUs - fpsWindowStart;
    if (elapsedUs >= 1000000) {
      const int fpsX10 =
          static_cast<int>((static_cast<int64_t>(framesInWindow) * 10000000LL) / elapsedUs);
      s_streamFpsX10.store(fpsX10);
      framesInWindow = 0;
      fpsWindowStart = nowUs;
    }
  }

  if (s_streamClients.fetch_sub(1) == 1) {
    s_streamFpsX10.store(0);
  }
  releaseWifiPerfBoost();
  return res;
}

esp_err_t handleAudio(httpd_req_t* req) {
  if (!requireAuth(req)) return ESP_OK;
  setSecurityHeaders(req);
  if (!isAudioReady()) {
    httpd_resp_send_err(req, HTTPD_500_INTERNAL_SERVER_ERROR, "Ses yakalama hazir degil");
    return ESP_FAIL;
  }

  httpd_resp_set_type(req, "audio/wav");
  httpd_resp_set_hdr(req, "Cache-Control", "no-cache");

  // Streaming WAV header (0xFFFFFFFF unknown length for live HTTP streaming)
  const uint32_t sampleRate = static_cast<uint32_t>(getAudioSampleRate());
  const uint32_t byteRate = sampleRate * 2;
  uint8_t wavHdr[44] = {
      'R', 'I', 'F', 'F', 0xFF, 0xFF, 0xFF, 0xFF, 'W', 'A', 'V', 'E', 'f', 'm', 't', ' ',
      16,  0,   0,   0,   1,    0,    1,    0,    0,   0,   0,   0,   0,   0,   0,   0,
      2,   0,   16,  0,   'd',  'a',  't',  'a',  0xFF, 0xFF, 0xFF, 0xFF};
  std::memcpy(&wavHdr[24], &sampleRate, 4);
  std::memcpy(&wavHdr[28], &byteRate, 4);

  if (httpd_resp_send_chunk(req, reinterpret_cast<const char*>(wavHdr), sizeof(wavHdr)) != ESP_OK) {
    return ESP_FAIL;
  }

  int16_t pcmChunk[512];
  while (true) {
    const size_t got = readAudioPcm(pcmChunk, 512, 200);
    if (got == 0) continue;
    esp_err_t res = httpd_resp_send_chunk(req, reinterpret_cast<const char*>(pcmChunk),
                                          got * sizeof(int16_t));
    if (res != ESP_OK) break;
  }

  return ESP_OK;
}

esp_err_t handleCapture(httpd_req_t* req) {
  if (!requireAuth(req)) return ESP_OK;
  setSecurityHeaders(req);
  if (!isCameraReady()) {
    httpd_resp_send_err(req, HTTPD_500_INTERNAL_SERVER_ERROR, "Kamera hazir degil");
    return ESP_FAIL;
  }
  camera_fb_t* fb = esp_camera_fb_get();
  if (!fb) {
    httpd_resp_send_err(req, HTTPD_500_INTERNAL_SERVER_ERROR, "Kare alinamadi");
    return ESP_FAIL;
  }

  char query[64] = {};
  if (httpd_req_get_url_query_str(req, query, sizeof(query)) == ESP_OK &&
      std::strstr(query, "save=1") != nullptr) {
    std::string savedName;
    saveSnapshotToSd(fb->buf, fb->len, savedName);
  }

  httpd_resp_set_type(req, "image/jpeg");
  httpd_resp_set_hdr(req, "Content-Disposition", "inline; filename=capture.jpg");
  esp_err_t res = httpd_resp_send(req, reinterpret_cast<const char*>(fb->buf), fb->len);
  esp_camera_fb_return(fb);
  return res;
}

esp_err_t handleStatus(httpd_req_t* req) {
  if (!requireAuth(req)) return ESP_OK;
  setSecurityHeaders(req);
  std::string json = getStatusJson();
  httpd_resp_set_type(req, "application/json");
  return httpd_resp_send(req, json.c_str(), json.size());
}

esp_err_t handleRecordStart(httpd_req_t* req) {
  if (!requireAuth(req)) return ESP_OK;
  setSecurityHeaders(req);
  const bool ok = startRecording();
  httpd_resp_set_type(req, "application/json");
  return httpd_resp_send(req, ok ? "{\"recording\":true}" : "{\"recording\":false}",
                         HTTPD_RESP_USE_STRLEN);
}

esp_err_t handleRecordStop(httpd_req_t* req) {
  if (!requireAuth(req)) return ESP_OK;
  setSecurityHeaders(req);
  stopRecording();
  httpd_resp_set_type(req, "application/json");
  return httpd_resp_send(req, "{\"recording\":false}", HTTPD_RESP_USE_STRLEN);
}

esp_err_t handleFlash(httpd_req_t* req) {
  if (!requireAuth(req)) return ESP_OK;
  setSecurityHeaders(req);
  char query[32] = {};
  bool on = !isFlashLedOn();
  if (httpd_req_get_url_query_str(req, query, sizeof(query)) == ESP_OK) {
    if (std::strstr(query, "on=1") != nullptr) on = true;
    if (std::strstr(query, "on=0") != nullptr) on = false;
  }
  setFlashLed(on);
  httpd_resp_set_type(req, "application/json");
  return httpd_resp_send(req, on ? "{\"flashOn\":true}" : "{\"flashOn\":false}",
                         HTTPD_RESP_USE_STRLEN);
}

esp_err_t handleCamera(httpd_req_t* req) {
  if (!requireAuth(req)) return ESP_OK;
  setSecurityHeaders(req);
  char query[96] = {};
  std::string frameSize;
  int quality = -1;
  if (httpd_req_get_url_query_str(req, query, sizeof(query)) == ESP_OK) {
    char val[32] = {};
    if (httpd_query_key_value(query, "framesize", val, sizeof(val)) == ESP_OK) {
      frameSize = val;
    }
    if (httpd_query_key_value(query, "quality", val, sizeof(val)) == ESP_OK) {
      quality = std::atoi(val);
    }
  }
  const bool ok = setCameraSettings(frameSize, quality);
  httpd_resp_set_type(req, "application/json");
  return httpd_resp_send(req, ok ? "{\"ok\":true}" : "{\"ok\":false}", HTTPD_RESP_USE_STRLEN);
}

esp_err_t handleFiles(httpd_req_t* req) {
  if (!requireAuth(req)) return ESP_OK;
  setSecurityHeaders(req);
  char query[64] = {};
  bool allowRemount = false;
  if (httpd_req_get_url_query_str(req, query, sizeof(query)) == ESP_OK &&
      std::strstr(query, "remount=1") != nullptr) {
    allowRemount = true;
  }
  std::string json = listRecordingsJson(allowRemount);
  httpd_resp_set_type(req, "application/json");
  return httpd_resp_send(req, json.c_str(), json.size());
}

esp_err_t handleSdDownload(httpd_req_t* req) {
  if (!requireAuth(req)) return ESP_OK;
  setSecurityHeaders(req);
  if (!isSdMounted()) {
    httpd_resp_send_err(req, HTTPD_404_NOT_FOUND, "SD kart yok");
    return ESP_FAIL;
  }
  const char* rawName = req->uri + 4;  // strip "/sd/"
  const char* qmark = rawName ? std::strchr(rawName, '?') : nullptr;
  const std::string name =
      rawName ? (qmark ? std::string(rawName, static_cast<size_t>(qmark - rawName))
                       : std::string(rawName))
              : std::string();
  if (!isValidUploadFilename(name)) {
    httpd_resp_send_err(req, HTTPD_400_BAD_REQUEST, "Gecersiz dosya adi");
    return ESP_FAIL;
  }

  std::string path = std::string("/sdcard/recordings/") + name;
  FILE* f = std::fopen(path.c_str(), "rb");
  if (!f) {
    httpd_resp_send_err(req, HTTPD_404_NOT_FOUND, "Dosya bulunamadi");
    return ESP_FAIL;
  }

  httpd_resp_set_type(req, mimeTypeForRecording(name));
  char buf[2048];
  size_t n = 0;
  while ((n = std::fread(buf, 1, sizeof(buf), f)) > 0) {
    if (httpd_resp_send_chunk(req, buf, n) != ESP_OK) {
      std::fclose(f);
      return ESP_FAIL;
    }
  }
  std::fclose(f);
  return httpd_resp_send_chunk(req, nullptr, 0);
}

esp_err_t sendJsonStatus(httpd_req_t* req, const char* status, const char* body) {
  setSecurityHeaders(req);
  httpd_resp_set_status(req, status);
  httpd_resp_set_type(req, "application/json");
  return httpd_resp_send(req, body, HTTPD_RESP_USE_STRLEN);
}

// Closes the HTTP session immediately after sending error JSON when unread body bytes remain,
// preventing ESP-IDF's httpd_req_delete() from stalling Core 0 in 32-byte purge reads.
esp_err_t sendUploadErrorAndClose(httpd_req_t* req, const char* status, const char* body) {
  const int sockfd = httpd_req_to_sockfd(req);
  if (sockfd >= 0) {
    int nodelay = 1;
    setsockopt(sockfd, IPPROTO_TCP, TCP_NODELAY, &nodelay, sizeof(nodelay));
  }
  httpd_resp_set_hdr(req, "Connection", "close");
  sendJsonStatus(req, status, body);
  return ESP_FAIL;
}

esp_err_t handleSdUpload(httpd_req_t* req) {
  if (!checkRequestAuthorized(req)) {
    httpd_resp_set_hdr(req, "WWW-Authenticate", "Bearer realm=\"OvMux\"");
    return sendUploadErrorAndClose(req, "401 Unauthorized",
                                   "{\"ok\":false,\"error\":\"Yetkisiz erisim\"}");
  }

  char query[256] = {};
  char nameVal[96] = {};
  if (httpd_req_get_url_query_str(req, query, sizeof(query)) != ESP_OK ||
      httpd_query_key_value(query, "name", nameVal, sizeof(nameVal)) != ESP_OK) {
    return sendUploadErrorAndClose(req, "400 Bad Request",
                                   "{\"ok\":false,\"error\":\"name parametresi eksik\"}");
  }

  const std::string name(nameVal);
  if (!isValidUploadFilename(name)) {
    return sendUploadErrorAndClose(req, "400 Bad Request",
                                   "{\"ok\":false,\"error\":\"Gecersiz dosya adi\"}");
  }
  if (req->content_len == 0) {
    return sendJsonStatus(req, "400 Bad Request",
                          "{\"ok\":false,\"error\":\"Bos dosya veya Content-Length eksik\"}");
  }
  if (!isUploadSizeAllowed(req->content_len, s_maxUploadBytes)) {
    return sendUploadErrorAndClose(req, "413 Payload Too Large",
                                   "{\"ok\":false,\"error\":\"Dosya boyutu maksimum limiti asiyor\"}");
  }

  SdUploadHandle handle;
  const SdUploadStatus st = beginSdUpload(name, handle);
  if (st != SdUploadStatus::Ok) {
    switch (st) {
      case SdUploadStatus::InvalidName:
        return sendUploadErrorAndClose(req, "400 Bad Request",
                                       "{\"ok\":false,\"error\":\"Gecersiz dosya adi\"}");
      case SdUploadStatus::Busy:
        return sendUploadErrorAndClose(
            req, "409 Conflict",
            "{\"ok\":false,\"error\":\"SD kart mesgul (kayit veya yukleme aktif)\"}");
      case SdUploadStatus::SdNotReady:
        return sendUploadErrorAndClose(req, "503 Service Unavailable",
                                       "{\"ok\":false,\"error\":\"MicroSD kart hazir degil\"}");
      default:
        return sendUploadErrorAndClose(req, "500 Internal Server Error",
                                       "{\"ok\":false,\"error\":\"Gecici dosya acilamadi\"}");
    }
  }

  constexpr size_t CHUNK_SIZE = 4096;
  std::unique_ptr<char[]> buf(new (std::nothrow) char[CHUNK_SIZE]);
  if (!buf) {
    finishSdUpload(handle, false);
    return sendUploadErrorAndClose(req, "500 Internal Server Error",
                                   "{\"ok\":false,\"error\":\"Yetersiz bellek\"}");
  }

  acquireWifiPerfBoost();

  size_t remaining = req->content_len;
  size_t totalWritten = 0;
  int timeouts = 0;
  bool ok = true;

  while (remaining > 0) {
    const size_t toRead = remaining < CHUNK_SIZE ? remaining : CHUNK_SIZE;
    const int received = httpd_req_recv(req, buf.get(), toRead);
    if (received == HTTPD_SOCK_ERR_TIMEOUT) {
      if (++timeouts <= 2) {
        continue;
      }
      ESP_LOGE(TAG, "SD yukleme zaman asimi: %s", name.c_str());
      ok = false;
      break;
    }
    if (received <= 0) {
      ESP_LOGW(TAG, "SD yukleme baglantisi kesildi: %s (kalan=%u)", name.c_str(),
               static_cast<unsigned>(remaining));
      ok = false;
      break;
    }
    timeouts = 0;
    const size_t written = std::fwrite(buf.get(), 1, static_cast<size_t>(received), handle.file);
    if (written != static_cast<size_t>(received)) {
      ESP_LOGE(TAG, "SD yazma hatasi: %s", name.c_str());
      ok = false;
      break;
    }
    remaining -= static_cast<size_t>(received);
    totalWritten += static_cast<size_t>(received);
  }

  releaseWifiPerfBoost();

  std::string savedName;
  const bool committed = finishSdUpload(handle, ok && remaining == 0, &savedName);
  if (!committed) {
    return sendUploadErrorAndClose(
        req, "500 Internal Server Error",
        "{\"ok\":false,\"error\":\"SD yazma veya aktarim tamamlanamadi\"}");
  }

  ESP_LOGI(TAG, "SD yukleme tamamlandi: %s (%u bytes)", savedName.c_str(),
           static_cast<unsigned>(totalWritten));
  char resp[192];
  std::snprintf(resp, sizeof(resp), "{\"ok\":true,\"name\":\"%s\",\"size\":%u}", savedName.c_str(),
                static_cast<unsigned>(totalWritten));
  return sendJsonStatus(req, "200 OK", resp);
}
}  // namespace

bool connectWifi(const std::string& ssid,
                 const std::string& password,
                 const std::string& apSsid,
                 const std::string& apPassword) {
  esp_err_t nvsRet = nvs_flash_init();
  if (nvsRet == ESP_ERR_NVS_NO_FREE_PAGES || nvsRet == ESP_ERR_NVS_NEW_VERSION_FOUND) {
    nvs_flash_erase();
    nvs_flash_init();
  }

  ESP_ERROR_CHECK(esp_netif_init());
  ESP_ERROR_CHECK(esp_event_loop_create_default());

  s_wifiEvents = xEventGroupCreate();
  wifi_init_config_t cfg = WIFI_INIT_CONFIG_DEFAULT();
  ESP_ERROR_CHECK(esp_wifi_init(&cfg));

  ESP_ERROR_CHECK(
      esp_event_handler_register(WIFI_EVENT, ESP_EVENT_ANY_ID, &wifiEventHandler, nullptr));
  ESP_ERROR_CHECK(
      esp_event_handler_register(IP_EVENT, IP_EVENT_STA_GOT_IP, &wifiEventHandler, nullptr));

  if (!ssid.empty() && ssid != "WIFI_AG_ADINIZ") {
    esp_netif_create_default_wifi_sta();
    wifi_config_t staCfg = {};
    std::strncpy(reinterpret_cast<char*>(staCfg.sta.ssid), ssid.c_str(),
                 sizeof(staCfg.sta.ssid) - 1);
    std::strncpy(reinterpret_cast<char*>(staCfg.sta.password), password.c_str(),
                 sizeof(staCfg.sta.password) - 1);
    staCfg.sta.threshold.authmode =
        password.empty() ? WIFI_AUTH_OPEN : WIFI_AUTH_WPA2_PSK;

    ESP_ERROR_CHECK(esp_wifi_set_mode(WIFI_MODE_STA));
    ESP_ERROR_CHECK(esp_wifi_set_config(WIFI_IF_STA, &staCfg));
    ESP_ERROR_CHECK(esp_wifi_start());
    esp_wifi_set_max_tx_power(52);  // 13 dBm: reduces peak current on USB-UART power
    esp_wifi_set_ps(WIFI_PS_MIN_MODEM);  // switches to WIFI_PS_NONE automatically during streaming

    EventBits_t bits = xEventGroupWaitBits(s_wifiEvents, WIFI_CONNECTED_BIT | WIFI_FAIL_BIT,
                                           pdFALSE, pdFALSE, pdMS_TO_TICKS(15000));
    if (bits & WIFI_CONNECTED_BIT) {
      s_isSoftAp = false;
      return true;
    }
    ESP_LOGW(TAG, "STA WiFi baglanamadi, SoftAP moduna geciliyor...");
    esp_wifi_stop();
  }

  // Fallback SoftAP mode
  esp_netif_create_default_wifi_ap();
  wifi_config_t apCfg = {};
  std::strncpy(reinterpret_cast<char*>(apCfg.ap.ssid), apSsid.c_str(), sizeof(apCfg.ap.ssid) - 1);
  apCfg.ap.ssid_len = static_cast<uint8_t>(apSsid.size());
  std::strncpy(reinterpret_cast<char*>(apCfg.ap.password), apPassword.c_str(),
               sizeof(apCfg.ap.password) - 1);
  apCfg.ap.max_connection = 4;
  apCfg.ap.authmode = apPassword.size() >= 8 ? WIFI_AUTH_WPA2_PSK : WIFI_AUTH_OPEN;
  if (apCfg.ap.authmode == WIFI_AUTH_OPEN) {
    ESP_LOGW(TAG, "UYARI: SoftAP sifresiz (OPEN) aciliyor! config.json icinde en az 8 karakterlik apPassword belirleyin.");
  } else if (apPassword == "geastack123" || apPassword == "DEGISTIRIN_GUCLU_SIFRE") {
    ESP_LOGW(TAG, "UYARI: SoftAP varsayilan sifre ile calisiyor! config.json icinde apPassword degerini degistirin.");
  }

  ESP_ERROR_CHECK(esp_wifi_set_mode(WIFI_MODE_AP));
  ESP_ERROR_CHECK(esp_wifi_set_config(WIFI_IF_AP, &apCfg));
  ESP_ERROR_CHECK(esp_wifi_start());
  esp_wifi_set_max_tx_power(52);

  s_ipAddr = "192.168.4.1";
  s_isSoftAp = true;
  s_wifiConnected = true;
  ESP_LOGI(TAG, "SoftAP aktif: SSID=%s IP=%s", apSsid.c_str(), s_ipAddr.c_str());
  return true;
}

bool isWifiConnected() { return s_wifiConnected; }
std::string getDeviceIp() { return s_ipAddr; }
int getActiveStreamClients() { return s_streamClients.load(); }
float getStreamFps() { return static_cast<float>(s_streamFpsX10.load()) / 10.0f; }

bool startHttpServer(int port, const std::string& apiToken, int maxUploadMb) {
  s_streamPort = port + 1;
  s_apiToken = apiToken;
  s_maxUploadBytes = clampUploadLimitBytes(maxUploadMb);
  if (s_apiToken.empty()) {
    ESP_LOGW(TAG, "UYARI: apiToken bos — HTTP API kimlik dogrulamasiz calisiyor (yalnizca guvenilir LAN icin kullanin)");
  } else {
    ESP_LOGI(TAG, "HTTP API token korumasi aktif (maks. SD yukleme: %u MB)",
             static_cast<unsigned>(s_maxUploadBytes / (1024U * 1024U)));
  }
  if (s_wifiPsMutex == nullptr) {
    s_wifiPsMutex = xSemaphoreCreateMutex();
  }

  // 1. Control & API server (Core 0, port 80) — never blocked by MJPEG stream loop
  httpd_config_t config = HTTPD_DEFAULT_CONFIG();
  config.server_port = static_cast<uint16_t>(port);
  config.ctrl_port = 32768;
  config.core_id = 0;
  config.stack_size = 6144;
  config.max_uri_handlers = 14;
  config.max_open_sockets = 5;
  config.lru_purge_enable = true;
  config.recv_wait_timeout = 10;
  config.send_wait_timeout = 5;
  config.uri_match_fn = httpd_uri_match_wildcard;

  if (httpd_start(&s_server, &config) != ESP_OK) {
    ESP_LOGE(TAG, "HTTP kontrol sunucusu baslatilamadi");
    return false;
  }

  const httpd_uri_t routes[] = {
      {"/", HTTP_GET, handleIndex, nullptr},
      {"/stream", HTTP_GET, handleStreamRedirect, nullptr},
      {"/audio", HTTP_GET, handleAudio, nullptr},
      {"/capture", HTTP_GET, handleCapture, nullptr},
      {"/api/status", HTTP_GET, handleStatus, nullptr},
      {"/api/camera", HTTP_POST, handleCamera, nullptr},
      {"/api/record/start", HTTP_POST, handleRecordStart, nullptr},
      {"/api/record/stop", HTTP_POST, handleRecordStop, nullptr},
      {"/api/flash", HTTP_POST, handleFlash, nullptr},
      {"/api/files", HTTP_GET, handleFiles, nullptr},
      {"/api/sd/upload", HTTP_POST, handleSdUpload, nullptr},
      {"/sd/*", HTTP_GET, handleSdDownload, nullptr},
  };

  for (const auto& route : routes) {
    httpd_register_uri_handler(s_server, &route);
  }

  // 2. Dedicated MJPEG stream server (Core 1, port 81) — isolated from WiFi/LWIP on Core 0
  httpd_config_t streamCfg = HTTPD_DEFAULT_CONFIG();
  streamCfg.server_port = static_cast<uint16_t>(s_streamPort);
  streamCfg.ctrl_port = 32769;
  streamCfg.core_id = 1;
  streamCfg.task_priority = tskIDLE_PRIORITY + 5;
  streamCfg.stack_size = 6144;
  streamCfg.max_uri_handlers = 4;
  streamCfg.max_open_sockets = 3;
  streamCfg.lru_purge_enable = true;
  streamCfg.send_wait_timeout = 5;

  if (httpd_start(&s_streamServer, &streamCfg) != ESP_OK) {
    ESP_LOGE(TAG, "HTTP stream sunucusu baslatilamadi (port %d)", s_streamPort);
  } else {
    const httpd_uri_t streamRoute = {"/stream", HTTP_GET, handleStream, nullptr};
    httpd_register_uri_handler(s_streamServer, &streamRoute);
  }

  ESP_LOGI(TAG, "HTTP sunuculari hazir: kontrol=http://%s:%d/ stream=http://%s:%d/stream",
           s_ipAddr.c_str(), port, s_ipAddr.c_str(), s_streamPort);
  return true;
}

}  // namespace esp32cam
