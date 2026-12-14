defmodule Opexnal.MediaPolicy do
  @images ~w(image/jpeg image/png image/webp image/gif)
  @videos ~w(video/mp4 video/webm video/quicktime)
  @max_bytes 100 * 1024 * 1024

  def valid?(mime, bytes, duration \\ nil)
  def valid?(mime, bytes, duration)
      when is_binary(mime) and is_integer(bytes) and bytes > 0 and bytes <= @max_bytes do
    cond do
      mime in @images -> true
      mime in @videos -> is_integer(duration) and duration >= 1 and duration <= 600
      true -> false
    end
  end
  def valid?(_, _, _), do: false
end
