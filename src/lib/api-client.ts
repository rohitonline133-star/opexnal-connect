/**
 * Resolve a first-party API path.
 *
 * Keep browser requests same-origin so the Cloudflare/TanStack server proxy can
 * forward them to the first-party API without exposing cross-origin CORS details.
 * Set VITE_OPEXNAL_API_URL only for an intentional direct browser-to-API setup.
 */
export function apiUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const configuredOrigin = (
    import.meta.env as ImportMetaEnv & { VITE_OPEXNAL_API_URL?: string }
  )?.VITE_OPEXNAL_API_URL?.trim();

  if (!configuredOrigin) return normalizedPath;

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
