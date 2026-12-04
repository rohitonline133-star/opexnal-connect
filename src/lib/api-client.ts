/**
 * Resolve a first-party API path.
 *
 * Keep browser requests same-origin where the deployed server proxy is available.
 * Google AI Studio-hosted Opexnal pages call the first-party API directly.
 */
export function apiUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const configuredOrigin = (
    import.meta.env as ImportMetaEnv & { VITE_OPEXNAL_API_URL?: string }
  )?.VITE_OPEXNAL_API_URL?.trim();

  if (!configuredOrigin) {
    const hostname = typeof window !== "undefined" ? window.location.hostname : "";
    if (hostname === "aistudio.google.com" || hostname === "opexnal.ai.studio") {
      return `https://opexnal-api-rik9.onrender.com${normalizedPath}`;
    }
    return normalizedPath;
  }

  const origin = configuredOrigin.replace(/\/+$/, "");
  if (
    !import.meta.env?.DEV &&
    !origin.startsWith("https://") &&
    !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)
  ) {
    throw new Error("VITE_OPEXNAL_API_URL must use HTTPS in production.");
  }
  return `${origin}${normalizedPath}`;
}
