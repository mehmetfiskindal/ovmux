#include <cassert>
#include <iostream>
#include <string>

#include "../native/esp32cam_sd_upload.h"

int main() {
  using esp32cam::isValidUploadFilename;
  using esp32cam::mimeTypeForRecording;

  // Valid names
  assert(isValidUploadFilename("rec_20261128_134000.mp4"));
  assert(isValidUploadFilename("clip-01.MP4"));
  assert(isValidUploadFilename("a.wav"));
  assert(isValidUploadFilename(std::string(64, 'a')));

  // Invalid names (Review Focus: traversal, hidden dotfiles, spaces, length > 64)
  assert(!isValidUploadFilename(""));
  assert(!isValidUploadFilename("."));
  assert(!isValidUploadFilename(".."));
  assert(!isValidUploadFilename(".tmp_hidden.mp4"));
  assert(!isValidUploadFilename("../evil.mp4"));
  assert(!isValidUploadFilename("sub/file.mp4"));
  assert(!isValidUploadFilename("sub\\file.mp4"));
  assert(!isValidUploadFilename("a..b.mp4"));
  assert(!isValidUploadFilename("has space.mp4"));
  assert(!isValidUploadFilename("bad?query.mp4"));
  assert(!isValidUploadFilename(std::string(65, 'a')));

  // MIME types
  assert(std::string(mimeTypeForRecording("rec_01.mp4")) == "video/mp4");
  assert(std::string(mimeTypeForRecording("REC_01.MP4")) == "video/mp4");
  assert(std::string(mimeTypeForRecording("snap_01.jpg")) == "image/jpeg");
  assert(std::string(mimeTypeForRecording("snap_01.JPEG")) == "image/jpeg");
  assert(std::string(mimeTypeForRecording("rec_01.wav")) == "audio/wav");
  assert(std::string(mimeTypeForRecording("rec_01.mjpeg")) == "application/octet-stream");
  assert(std::string(mimeTypeForRecording("noext")) == "application/octet-stream");

  // Unique non-overwriting filename generation
  using esp32cam::makeIndexedFilename;
  using esp32cam::resolveUniqueFilename;

  assert(makeIndexedFilename("clip.mp4", 0) == "clip.mp4");
  assert(makeIndexedFilename("clip.mp4", 1) == "clip_1.mp4");
  assert(makeIndexedFilename("my.clip.mp4", 2) == "my.clip_2.mp4");
  assert(makeIndexedFilename("noext", 3) == "noext_3");

  // Long 64-char name keeps extension and stays <= 64 chars + valid
  const std::string maxName = std::string(60, 'a') + ".mp4";
  assert(maxName.size() == 64);
  const std::string suffixedLong = makeIndexedFilename(maxName, 12);
  assert(suffixedLong.size() <= 64);
  assert(suffixedLong.substr(suffixedLong.size() - 7) == "_12.mp4");
  assert(isValidUploadFilename(suffixedLong));

  // resolveUniqueFilename skips existing files and never overwrites
  const std::string resolved = resolveUniqueFilename("clip.mp4", [](const std::string& cand) {
    return cand == "clip.mp4" || cand == "clip_1.mp4";
  });
  assert(resolved == "clip_2.mp4");

  const std::string resolvedFresh = resolveUniqueFilename("fresh.mp4", [](const std::string&) {
    return false;
  });
  assert(resolvedFresh == "fresh.mp4");

  std::cout << "sd_upload_helpers tests passed\n";
  return 0;
}
