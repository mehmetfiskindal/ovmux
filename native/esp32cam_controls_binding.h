#pragma once

#include "esp32cam_hal.h"

#include <functional>

namespace esp32cam {

using CameraControl = std::function<bool(std::string, double)>;
using RecordingControl = std::function<std::string(bool)>;
using StatusControl = std::function<std::string(bool, bool, bool, bool, bool, bool,
                                                std::string, double, double, double, double)>;

void registerOvMuxControls(std::function<void()> startApp, CameraControl camera,
                           RecordingControl recording, StatusControl status);

inline bool applyCameraSettings(const std::string& frameSize, double jpegQuality) {
  return setCameraSettings(frameSize, static_cast<int>(jpegQuality));
}

inline bool openRecording() {
  return startRecording();
}

inline void closeRecording() {
  stopRecording();
}

}  // namespace esp32cam
