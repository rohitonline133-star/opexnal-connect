module MediaPolicy
const IMAGE_TYPES = Set(["image/jpeg", "image/png", "image/webp", "image/gif"])
const VIDEO_TYPES = Set(["video/mp4", "video/webm", "video/quicktime"])

function valid_media(mime::AbstractString, bytes::Integer, duration::Union{Nothing,Integer}=nothing)::Bool
    (bytes > 0 && bytes <= 100 * 1024 * 1024) || return false
    mime in IMAGE_TYPES && return true
    return mime in VIDEO_TYPES && duration !== nothing && 1 <= duration <= 600
end

export valid_media
end