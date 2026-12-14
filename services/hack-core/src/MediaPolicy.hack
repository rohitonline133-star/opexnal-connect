<?hh // strict
/**
 * Shared upload policy for Hack/HHVM workloads.
 *
 * The API remains the source of truth for authorization, moderation and storage.
 */
final class MediaPolicy {
  const int MAX_UPLOAD_BYTES = 104857600; // 100 MiB
  const int MAX_VIDEO_SECONDS = 600;

  const keyset<string> IMAGE_MIME_TYPES = keyset[
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/gif',
  ];

  const keyset<string> VIDEO_MIME_TYPES = keyset[
    'video/mp4',
    'video/webm',
    'video/quicktime',
  ];

  public static function isSupportedMime(string $mime): bool {
    return
      self::IMAGE_MIME_TYPES->contains($mime) ||
      self::VIDEO_MIME_TYPES->contains($mime);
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

    if (self::IMAGE_MIME_TYPES->contains($mime)) {
      return $durationSeconds is null;
    }

    if (self::VIDEO_MIME_TYPES->contains($mime)) {
      return
        $durationSeconds is nonnull &&
        $durationSeconds >= 1 &&
        $durationSeconds <= self::MAX_VIDEO_SECONDS;
    }

    return false;
  }
}
