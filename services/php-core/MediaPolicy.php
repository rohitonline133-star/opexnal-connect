<?php
declare(strict_types=1);

namespace Opexnal;

final class MediaPolicy
{
    private const IMAGES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
    private const VIDEOS = ['video/mp4', 'video/webm', 'video/quicktime'];

    public static function isValid(string $mimeType, int $sizeBytes, ?int $durationSeconds = null): bool
    {
        if ($sizeBytes <= 0 || $sizeBytes > 100 * 1024 * 1024) return false;
        if (in_array($mimeType, self::IMAGES, true)) return true;
        return in_array($mimeType, self::VIDEOS, true)
            && $durationSeconds !== null && $durationSeconds >= 1 && $durationSeconds <= 600;
    }
}