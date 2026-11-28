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

inline std::string makeIndexedFilename(const std::string& baseName, unsigned int index) {
  if (index == 0) {
    return baseName;
  }
  const size_t dot = baseName.rfind('.');
  const bool hasExt = (dot != std::string::npos && dot > 0);
  std::string stem = hasExt ? baseName.substr(0, dot) : baseName;
  const std::string ext = hasExt ? baseName.substr(dot) : "";
  const std::string suffix = "_" + std::to_string(index);

  constexpr size_t MAX_LEN = 64;
  if (stem.size() + suffix.size() + ext.size() > MAX_LEN) {
    const size_t reserved = suffix.size() + ext.size();
    const size_t maxStem = reserved < MAX_LEN ? (MAX_LEN - reserved) : 1;
    stem.resize(maxStem);
  }
  return stem + suffix + ext;
}

template <typename ExistsFn>
inline std::string resolveUniqueFilename(const std::string& requestedName,
                                         ExistsFn&& existsFn,
                                         unsigned int maxAttempts = 9999) {
  for (unsigned int i = 0; i <= maxAttempts; ++i) {
    const std::string candidate = makeIndexedFilename(requestedName, i);
    if (isValidUploadFilename(candidate) && !existsFn(candidate)) {
      return candidate;
    }
  }
  return "";
}

}  // namespace esp32cam
