#include "opexnal/media_policy.hpp"
#include <cassert>
int main() {
  assert(opexnal::valid_media("image/webp", 2048));
  assert(!opexnal::valid_media("application/x-exe", 2048));
  assert(!opexnal::valid_media("video/mp4", 2048, 0));
  assert(opexnal::valid_media("video/mp4", 2048, 30));
}