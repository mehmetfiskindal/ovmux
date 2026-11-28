#pragma once

#include <cctype>
#include <string>

namespace esp32cam {

inline bool isValidUploadFilename(const std::string& name) {
  if (name.empty() || name.size() > 64) {
    return false;
  }
  if (name[0] == '.') {
    return false;
  }
  if (name.find("..") != std::string::npos) {
    return false;
  }
  for (unsigned char c : name) {
    const bool isAlnum = (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || (c >= '0' && c <= '9');
    const bool isSafePunct = (c == '.' || c == '_' || c == '-');
    if (!isAlnum && !isSafePunct) {
      return false;
    }
  }
  return true;
}

inline const char* mimeTypeForRecording(const std::string& name) {
  const size_t dot = name.rfind('.');
  if (dot == std::string::npos) {
    return "application/octet-stream";
  }
  std::string ext;
  ext.reserve(name.size() - dot);
  for (size_t i = dot; i < name.size(); ++i) {
    ext.push_back(static_cast<char>(std::tolower(static_cast<unsigned char>(name[i]))));
  }
  if (ext == ".mp4") return "video/mp4";
  if (ext == ".jpg" || ext == ".jpeg") return "image/jpeg";
  if (ext == ".wav") return "audio/wav";
  return "application/octet-stream";
}

}  // namespace esp32cam
