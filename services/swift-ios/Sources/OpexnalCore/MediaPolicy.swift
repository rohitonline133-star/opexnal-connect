import Foundation

public enum MediaPolicy {
    private static let imageTypes: Set<String> = ["image/jpeg", "image/png", "image/webp", "image/gif"]
    private static let videoTypes: Set<String> = ["video/mp4", "video/webm", "video/quicktime"]

    public static func validate(mimeType: String, sizeBytes: Int64, durationSeconds: Int? = nil) -> String? {
        guard sizeBytes > 0 && sizeBytes <= 100 * 1024 * 1024 else { return "media size is outside the allowed range" }
        guard imageTypes.contains(mimeType) || videoTypes.contains(mimeType) else { return "unsupported media type" }
        if videoTypes.contains(mimeType) {
            guard let durationSeconds, durationSeconds > 0 && durationSeconds <= 600 else {
                return "video duration is outside the allowed range"
            }
        }
        return nil
    }
}