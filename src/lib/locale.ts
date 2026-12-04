export const DEFAULT_LOCALE = "en";
export const LOCALE_STORAGE_KEY = "opexnal-locale";

export function getStoredLocale(): string {
  if (typeof window === "undefined") return DEFAULT_LOCALE;
  try {
    return window.localStorage.getItem(LOCALE_STORAGE_KEY) || DEFAULT_LOCALE;
  } catch {
    return DEFAULT_LOCALE;
  }
}

export function setStoredLocale(locale: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, locale);
    document.documentElement.lang = locale;
    window.dispatchEvent(new CustomEvent("opexnal:locale-change", { detail: { locale } }));
  } catch {
    // Locale persistence is optional when browser storage is unavailable.
  }
}
