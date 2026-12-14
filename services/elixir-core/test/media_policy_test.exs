defmodule Opexnal.MediaPolicyTest do
  use ExUnit.Case
  test "accepts image" do
    assert Opexnal.MediaPolicy.valid?("image/png", 1024)
  end
  test "rejects unknown type" do
    refute Opexnal.MediaPolicy.valid?("application/x-exe", 1024)
  end
end