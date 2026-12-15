const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Classifies age from a date-only signup value without storing the birth date.
 * Returns null for malformed/future dates and "underage" for users below 13.
 */
export function classifyAgeBand(value, today = new Date()) {
  if (typeof value !== "string" || !DATE_ONLY.test(value)) return null;
  const [year, month, day] = value.split("-").map(Number);
  const birth = new Date(Date.UTC(year, month - 1, day));
  if (
    birth.getUTCFullYear() !== year ||
    birth.getUTCMonth() !== month - 1 ||
    birth.getUTCDate() !== day
  ) {
    return null;
  }

  const current = new Date(today);
  if (!Number.isFinite(current.getTime()) || birth.getTime() > current.getTime()) return null;

  let age = current.getUTCFullYear() - year;
  const beforeBirthday =
    current.getUTCMonth() < month - 1 ||
    (current.getUTCMonth() === month - 1 && current.getUTCDate() < day);
  if (beforeBirthday) age -= 1;

  if (age < 13) return "underage";
  return age < 18 ? "teen" : "adult";
}
