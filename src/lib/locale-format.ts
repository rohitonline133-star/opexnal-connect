import { normalizeLocale, type SupportedLocale } from "@/lib/supported-locales";

/**
 * Locale-aware formatting helpers. These use the browser's built-in Intl data,
 * so dates and numbers follow the selected locale without adding a dependency.
 */
export function getIntlLocale(locale: string): string {
  return normalizeLocale(locale);
}

export function formatLocaleNumber(
  value: number,
  locale: string,
  options?: Intl.NumberFormatOptions,
): string {
  return new Intl.NumberFormat(getIntlLocale(locale), options).format(value);
}

export function formatLocaleDate(
  value: Date | number | string,
  locale: string,
  options?: Intl.DateTimeFormatOptions,
): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat(getIntlLocale(locale), options).format(date);
}

export function formatLocaleTime(
  value: Date | number | string,
  locale: string,
  options?: Intl.DateTimeFormatOptions,
): string {
  return formatLocaleDate(value, locale, {
    hour: "numeric",
    minute: "2-digit",
    ...options,
  });
}

export function getLocaleDirection(locale: string): "ltr" | "rtl" {
  return (["ar", "fa", "he", "ur"] as SupportedLocale[]).includes(
    normalizeLocale(locale),
  )
    ? "rtl"
    : "ltr";
}
