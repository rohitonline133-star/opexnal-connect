/**
 * Shared upload policy for Hack/HHVM workloads.
 *
 * The API remains the source of truth for authorization, moderation and storage.
 */
final class MediaPolicy {
  const int MAX_UPLOAD_BYTES = 104857600; // 100 MiB
  const int MAX_VIDEO_SECONDS = 600;

  private static function isImageMime(string $mime): bool {
    switch ($mime) {
      case 'image/jpeg':
      case 'image/png':
      case 'image/webp':
      case 'image/gif':
        return true;
      default:
        return false;
    }
  }

  private static function isVideoMime(string $mime): bool {
    switch ($mime) {
      case 'video/mp4':
      case 'video/webm':
      case 'video/quicktime':
        return true;
      default:
        return false;
    }
  }

  public static function isSupportedMime(string $mime): bool {
    return self::isImageMime($mime) || self::isVideoMime($mime);
  }

  /**
   * Validate upload metadata only; this does not inspect file bytes.
   * Images must omit duration. Videos require a duration from 1 to 600 seconds.
   */
  public static function isAllowedUpload(
    string $mime,
    int $sizeBytes,
    ?int $durationSeconds,
  ): bool {
    if ($sizeBytes < 1 || $sizeBytes > self::MAX_UPLOAD_BYTES) {
      return false;
    }

    if (self::isImageMime($mime)) {
      return $durationSeconds is null;
    }

    if (self::isVideoMime($mime)) {
      return
        $durationSeconds is nonnull &&
        $durationSeconds >= 1 &&
        $durationSeconds <= self::MAX_VIDEO_SECONDS;
    }

    return false;
  }
}
