require "minitest/autorun"
require_relative "media_policy"

class MediaPolicyTest < Minitest::Test
  def test_accepts_image
    assert Opexnal::MediaPolicy.valid?(mime_type: "image/png", size_bytes: 10)
  end
  def test_rejects_unknown_type
    refute Opexnal::MediaPolicy.valid?(mime_type: "application/x-exe", size_bytes: 10)
  end
end