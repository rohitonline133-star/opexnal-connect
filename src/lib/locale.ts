import { normalizeLocale, isRtlLocale } from "@/lib/supported-locales";

export const DEFAULT_LOCALE = "en";
export const LOCALE_STORAGE_KEY = "opexnal-locale";

export function getStoredLocale(): string {
  if (typeof window === "undefined") return DEFAULT_LOCALE;
  try {
    return normalizeLocale(window.localStorage.getItem(LOCALE_STORAGE_KEY));
  } catch {
    return DEFAULT_LOCALE;
  }
}

export function setStoredLocale(locale: string): void {
  const safeLocale = normalizeLocale(locale);
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, safeLocale);
    document.documentElement.lang = safeLocale;
    document.documentElement.dir = isRtlLocale(safeLocale) ? "rtl" : "ltr";
    window.dispatchEvent(
      new CustomEvent("opexnal:locale-change", { detail: { locale: safeLocale } }),
    );
  } catch {
    // Locale persistence is optional when browser storage is unavailable.
  }
}
