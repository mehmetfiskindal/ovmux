// Minimal headless ESP-IDF shims for GeaStack host APIs used by generated index.cpp.

#include "host/backends.h"
#include "host/timers.h"

#include <atomic>
#include <cmath>
#include <cstdint>
#include <mutex>
#include <unordered_map>
#include <utility>

#include "driver/gpio.h"
#include "esp_timer.h"

namespace gea::framework::gpio {

bool GpioBackend::configureOutput(double pin) {
  const int p = static_cast<int>(pin);
  if (p < 0 || p >= GPIO_NUM_MAX) return false;
  gpio_config_t cfg = {};
  cfg.pin_bit_mask = (1ULL << p);
  cfg.mode = GPIO_MODE_OUTPUT;
  cfg.pull_up_en = GPIO_PULLUP_DISABLE;
  cfg.pull_down_en = GPIO_PULLDOWN_DISABLE;
  cfg.intr_type = GPIO_INTR_DISABLE;
  return gpio_config(&cfg) == ESP_OK;
}

bool GpioBackend::configureInput(double pin, bool pull_up) {
  const int p = static_cast<int>(pin);
  if (p < 0 || p >= GPIO_NUM_MAX) return false;
  gpio_config_t cfg = {};
  cfg.pin_bit_mask = (1ULL << p);
  cfg.mode = GPIO_MODE_INPUT;
  cfg.pull_up_en = pull_up ? GPIO_PULLUP_ENABLE : GPIO_PULLUP_DISABLE;
  cfg.pull_down_en = GPIO_PULLDOWN_DISABLE;
  cfg.intr_type = GPIO_INTR_DISABLE;
  return gpio_config(&cfg) == ESP_OK;
}

bool GpioBackend::write(double pin, bool level) {
  const int p = static_cast<int>(pin);
  if (p < 0 || p >= GPIO_NUM_MAX) return false;
  return gpio_set_level(static_cast<gpio_num_t>(p), level ? 1 : 0) == ESP_OK;
}

bool GpioBackend::read(double pin) {
  const int p = static_cast<int>(pin);
  if (p < 0 || p >= GPIO_NUM_MAX) return false;
  return gpio_get_level(static_cast<gpio_num_t>(p)) != 0;
}

double GpioBackend::open(double pin, double mode, double /*edges*/, double /*pollMs*/,
                         std::function<void()> /*onEdge*/) {
  const int p = static_cast<int>(pin);
  const int m = static_cast<int>(mode);
  if (p < 0 || p >= GPIO_NUM_MAX) return -1.0;
  if (m == 8 || m == 9) {
    return configureOutput(pin) ? pin : -1.0;
  }
  return configureInput(pin, m == 1 || m == 3) ? pin : -1.0;
}

double GpioBackend::get(double handle) {
  return read(handle) ? 1.0 : 0.0;
}

bool GpioBackend::set(double handle, double level) {
  return write(handle, level != 0.0);
}

void GpioBackend::close(double /*handle*/) {}

bool AddressableLedBackend::set(double, double, double, double) { return false; }
bool AddressableLedBackend::off(double) { return false; }
bool AddressableLedBackend::attach(double, double) { return false; }
bool AddressableLedBackend::setPixel(double, double, double, double) { return false; }
bool AddressableLedBackend::show() { return false; }
void AddressableLedBackend::detach() {}

}  // namespace gea::framework::gpio

namespace gea::host {

namespace {
struct TimerEntry {
  esp_timer_handle_t handle = nullptr;
  TimerCallback callback;
  bool periodic = false;
  uint32_t id = 0;
};

std::mutex s_timerMutex;
std::unordered_map<uint32_t, TimerEntry*> s_timers;
std::atomic<uint32_t> s_nextTimerId{1};

void timerTrampoline(void* arg) {
  auto* entry = static_cast<TimerEntry*>(arg);
  if (!entry) return;
  TimerCallback cb;
  bool periodic = false;
  uint32_t id = 0;
  {
    std::lock_guard<std::mutex> lock(s_timerMutex);
    cb = entry->callback;
    periodic = entry->periodic;
    id = entry->id;
  }
  if (cb) cb();
  if (!periodic) {
    clearTimeout(static_cast<double>(id));
  }
}

double scheduleTimer(TimerCallback callback, double delayMs, bool periodic) {
  if (!callback) return 0.0;
  const uint32_t id = s_nextTimerId.fetch_add(1);
  auto* entry = new TimerEntry();
  entry->callback = std::move(callback);
  entry->periodic = periodic;
  entry->id = id;

  esp_timer_create_args_t args = {};
  args.callback = &timerTrampoline;
  args.arg = entry;
  args.dispatch_method = ESP_TIMER_TASK;
  args.name = periodic ? "gea_interval" : "gea_timeout";

  if (esp_timer_create(&args, &entry->handle) != ESP_OK) {
    delete entry;
    return 0.0;
  }

  const uint64_t periodUs =
      delayMs > 1.0 ? static_cast<uint64_t>(std::llround(delayMs * 1000.0)) : 1000ULL;

  {
    std::lock_guard<std::mutex> lock(s_timerMutex);
    s_timers[id] = entry;
  }

  const esp_err_t err = periodic ? esp_timer_start_periodic(entry->handle, periodUs)
                                 : esp_timer_start_once(entry->handle, periodUs);
  if (err != ESP_OK) {
    clearTimeout(static_cast<double>(id));
    return 0.0;
  }
  return static_cast<double>(id);
}
}  // namespace

double setTimeout(TimerCallback callback, double delayMs) {
  return scheduleTimer(std::move(callback), delayMs, false);
}

double setInterval(TimerCallback callback, double delayMs) {
  return scheduleTimer(std::move(callback), delayMs, true);
}

void clearTimeout(double id) {
  const uint32_t key = static_cast<uint32_t>(id);
  TimerEntry* entry = nullptr;
  {
    std::lock_guard<std::mutex> lock(s_timerMutex);
    auto it = s_timers.find(key);
    if (it == s_timers.end()) return;
    entry = it->second;
    s_timers.erase(it);
  }
  if (entry) {
    if (entry->handle) {
      esp_timer_stop(entry->handle);
      esp_timer_delete(entry->handle);
    }
    delete entry;
  }
}

void clearInterval(double id) {
  clearTimeout(id);
}

void resetScheduledTimers() {
  std::unordered_map<uint32_t, TimerEntry*> copy;
  {
    std::lock_guard<std::mutex> lock(s_timerMutex);
    copy.swap(s_timers);
  }
  for (auto& kv : copy) {
    TimerEntry* entry = kv.second;
    if (entry) {
      if (entry->handle) {
        esp_timer_stop(entry->handle);
        esp_timer_delete(entry->handle);
      }
      delete entry;
    }
  }
}

}  // namespace gea::host

namespace gea::jsx::detail {
void drainMicrotasks() {}
void clearMicrotasks() {}
}  // namespace gea::jsx::detail
