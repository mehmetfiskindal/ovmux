#pragma once

#include <cstddef>
#include <cstdint>
#include <string>

#include "esp32cam_sd_upload.h"

namespace esp32cam {

constexpr size_t DEFAULT_MAX_UPLOAD_BYTES = 128U * 1024U * 1024U;  // 128 MB
constexpr int MIN_UPLOAD_LIMIT_MB = 1;
constexpr int MAX_UPLOAD_LIMIT_MB = 1024;

// Constant-time string comparison to avoid timing side-channels on token verification.
inline bool constantTimeEquals(const std::string& a, const std::string& b) {
  const size_t maxLen = a.size() > b.size() ? a.size() : b.size();
  unsigned char diff = static_cast<unsigned char>(a.size() ^ b.size());
  for (size_t i = 0; i < maxLen; ++i) {
    const unsigned char ca = i < a.size() ? static_cast<unsigned char>(a[i]) : 0;
    const unsigned char cb = i < b.size() ? static_cast<unsigned char>(b[i]) : 0;
    diff |= static_cast<unsigned char>(ca ^ cb);
  }
  return diff == 0;
}

// Extracts the token from an "Authorization: Bearer <token>" header (case-insensitive scheme).
inline std::string extractBearerToken(const std::string& authHeader) {
  constexpr size_t prefixLen = 7;  // "Bearer "
  if (authHeader.size() <= prefixLen) {
    return "";
  }
  const char* expected = "bearer ";
  for (size_t i = 0; i < prefixLen; ++i) {
    char c = authHeader[i];
    if (c >= 'A' && c <= 'Z') {
      c = static_cast<char>(c - 'A' + 'a');
    }
    if (c != expected[i]) {
      return "";
    }
  }
  size_t start = prefixLen;
  while (start < authHeader.size() && authHeader[start] == ' ') {
    ++start;
  }
  size_t end = authHeader.size();
  while (end > start && (authHeader[end - 1] == ' ' || authHeader[end - 1] == '\r' ||
                         authHeader[end - 1] == '\n')) {
    --end;
  }
  return authHeader.substr(start, end - start);
}

// Returns true if authentication is disabled (expectedToken empty) or any supplied credential matches.
inline bool isAuthorizedRequest(const std::string& expectedToken,
                                const std::string& authorizationHeader,
                                const std::string& apiKeyHeader,
                                const std::string& queryToken) {
  if (expectedToken.empty()) {
    return true;
  }
  if (!authorizationHeader.empty()) {
    const std::string bearer = extractBearerToken(authorizationHeader);
    if (!bearer.empty() && constantTimeEquals(expectedToken, bearer)) {
      return true;
    }
  }
  if (!apiKeyHeader.empty() && constantTimeEquals(expectedToken, apiKeyHeader)) {
    return true;
  }
  if (!queryToken.empty() && constantTimeEquals(expectedToken, queryToken)) {
    return true;
  }
  return false;
}

inline size_t clampUploadLimitBytes(int maxUploadMb) {
  if (maxUploadMb < MIN_UPLOAD_LIMIT_MB) {
    return DEFAULT_MAX_UPLOAD_BYTES;
  }
  const int clamped = maxUploadMb > MAX_UPLOAD_LIMIT_MB ? MAX_UPLOAD_LIMIT_MB : maxUploadMb;
  return static_cast<size_t>(clamped) * 1024U * 1024U;
}

inline bool isUploadSizeAllowed(size_t contentLength, size_t maxBytes) {
  return contentLength > 0 && contentLength <= maxBytes;
}

}  // namespace esp32cam
