package com.opexnal.core

object MediaPolicy {
  private val images = Set("image/jpeg", "image/png", "image/webp", "image/gif")
  private val videos = Set("video/mp4", "video/webm", "video/quicktime")

  def valid(mime: String, bytes: Long, durationSeconds: Option[Int] = None): Boolean = {
    if (bytes <= 0 || bytes > 100L * 1024 * 1024) false
    else if (images.contains(mime)) true
    else videos.contains(mime) && durationSeconds.exists(d => d >= 1 && d <= 600)
  }
}