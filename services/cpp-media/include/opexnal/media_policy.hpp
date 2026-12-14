#pragma once
#include <cstdint>
#include <string>
#include <unordered_set>

namespace opexnal {
inline bool valid_media(const std::string& mime, std::int64_t bytes, int duration_seconds = 0) {
  static const std::unordered_set<std::string> images{"image/jpeg","image/png","image/webp","image/gif"};
  static const std::unordered_set<std::string> videos{"video/mp4","video/webm","video/quicktime"};
  if (bytes <= 0 || bytes > 100LL * 1024 * 1024) return false;
  if (images.count(mime)) return true;
  return videos.count(mime) && duration_seconds > 0 && duration_seconds <= 600;
}
}