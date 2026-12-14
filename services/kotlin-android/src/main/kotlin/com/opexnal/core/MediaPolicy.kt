package com.opexnal.core

/** Android-side media upload policy shared by native screens. */
data class MediaCandidate(val mimeType: String, val sizeBytes: Long, val durationSeconds: Int? = null)

object MediaPolicy {
    private val imageTypes = setOf("image/jpeg", "image/png", "image/webp", "image/gif")
    private val videoTypes = setOf("video/mp4", "video/webm", "video/quicktime")

    fun validate(candidate: MediaCandidate): String? {
        if (candidate.sizeBytes <= 0 || candidate.sizeBytes > 100L * 1024 * 1024) return "media size is outside the allowed range"
        if (candidate.mimeType !in imageTypes && candidate.mimeType !in videoTypes) return "unsupported media type"
        if (candidate.mimeType in videoTypes && (candidate.durationSeconds == null || candidate.durationSeconds <= 0 || candidate.durationSeconds > 600)) return "video duration is outside the allowed range"
        return null
    }
}