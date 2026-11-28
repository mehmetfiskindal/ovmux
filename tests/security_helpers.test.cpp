#include <cassert>
#include <iostream>
#include <string>

#include "../native/esp32cam_security.h"

int main() {
  using esp32cam::clampUploadLimitBytes;
  using esp32cam::constantTimeEquals;
  using esp32cam::DEFAULT_MAX_UPLOAD_BYTES;
  using esp32cam::extractBearerToken;
  using esp32cam::isAuthorizedRequest;
  using esp32cam::isUploadSizeAllowed;

  // constantTimeEquals
  assert(constantTimeEquals("", ""));
  assert(constantTimeEquals("secret123", "secret123"));
  assert(!constantTimeEquals("secret123", "secret124"));
  assert(!constantTimeEquals("secret123", "secret12"));
  assert(!constantTimeEquals("secret123", ""));

  // extractBearerToken
  assert(extractBearerToken("Bearer my-token-123") == "my-token-123");
  assert(extractBearerToken("bearer   padded-token  \r\n") == "padded-token");
  assert(extractBearerToken("Basic abcdef") == "");
  assert(extractBearerToken("Bearer ") == "");
  assert(extractBearerToken("") == "");

  // isAuthorizedRequest: open mode when expectedToken is empty
  assert(isAuthorizedRequest("", "", "", ""));

  // isAuthorizedRequest: token required
  const std::string secret = "ovmux-s3cr3t-token";
  assert(!isAuthorizedRequest(secret, "", "", ""));
  assert(!isAuthorizedRequest(secret, "Bearer wrong", "", ""));
  assert(!isAuthorizedRequest(secret, "", "wrong", ""));
  assert(!isAuthorizedRequest(secret, "", "", "wrong"));
  assert(isAuthorizedRequest(secret, "Bearer ovmux-s3cr3t-token", "", ""));
  assert(isAuthorizedRequest(secret, "", "ovmux-s3cr3t-token", ""));
  assert(isAuthorizedRequest(secret, "", "", "ovmux-s3cr3t-token"));

  // Upload size limits
  assert(clampUploadLimitBytes(0) == DEFAULT_MAX_UPLOAD_BYTES);
  assert(clampUploadLimitBytes(-5) == DEFAULT_MAX_UPLOAD_BYTES);
  assert(clampUploadLimitBytes(64) == 64U * 1024U * 1024U);
  assert(clampUploadLimitBytes(4096) == 1024U * 1024U * 1024U);

  assert(!isUploadSizeAllowed(0, 1024));
  assert(isUploadSizeAllowed(1, 1024));
  assert(isUploadSizeAllowed(1024, 1024));
  assert(!isUploadSizeAllowed(1025, 1024));

  std::cout << "security_helpers tests passed\n";
  return 0;
}
