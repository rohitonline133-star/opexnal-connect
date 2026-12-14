namespace Opexnal.Core;

public static class MediaPolicy
{
    private static readonly HashSet<string> Images = new(StringComparer.Ordinal) { "image/jpeg", "image/png", "image/webp", "image/gif" };
    private static readonly HashSet<string> Videos = new(StringComparer.Ordinal) { "video/mp4", "video/webm", "video/quicktime" };

    public static bool IsValid(string mimeType, long sizeBytes, int? durationSeconds = null)
    {
        if (sizeBytes <= 0 || sizeBytes > 100L * 1024 * 1024) return false;
        if (Images.Contains(mimeType)) return true;
        return Videos.Contains(mimeType) && durationSeconds is > 0 and <= 600;
    }
}