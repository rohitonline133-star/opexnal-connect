# Shared upload policy for Ruby integrations and background jobs.
module Opexnal
  module MediaPolicy
    IMAGE_TYPES = %w[image/jpeg image/png image/webp image/gif].freeze
    VIDEO_TYPES = %w[video/mp4 video/webm video/quicktime].freeze
    MAX_BYTES = 100 * 1024 * 1024

    def self.valid?(mime_type:, size_bytes:, duration_seconds: nil)
      return false unless size_bytes.is_a?(Integer) && size_bytes.positive? && size_bytes <= MAX_BYTES
      return true if IMAGE_TYPES.include?(mime_type)
      VIDEO_TYPES.include?(mime_type) && duration_seconds.is_a?(Integer) && duration_seconds.between?(1, 600)
    end
  end
end