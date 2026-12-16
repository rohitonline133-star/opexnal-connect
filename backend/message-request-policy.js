/** Normalize and validate the first message attached to a new-contact request. */
export function normalizeMessageRequestText(value) {
  if (typeof value !== "string") return null;
  const normalized = value.trim();
  return normalized.length >= 1 && normalized.length <= 500 ? normalized : null;
}
