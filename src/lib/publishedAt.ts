/**
 * Publication-date handling for manually added articles.
 *
 * Mexico City has observed UTC-6 year-round since DST was abolished in
 * October 2022, so America/Mexico_City == UTC-6 for every date we care about.
 * A date-only selection (YYYY-MM-DD) is pinned to 12:00 noon Mexico City
 * (18:00 UTC) so the displayed calendar day never shifts backward.
 */

export const MEXICO_CITY_UTC_OFFSET_HOURS = -6;

const NOON_MEXICO_CITY_UTC_HOURS = 12 + 6; // 18:00 UTC

/**
 * Parse a user-supplied published_at value into a validated ISO timestamp.
 * Accepts full ISO datetimes ("2026-03-01T10:00:00Z" or with offset) and
 * date-only "YYYY-MM-DD" (pinned to noon America/Mexico_City).
 * Returns null for empty/invalid input (caller falls back to "now").
 */
export function parsePublishedAt(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const raw = input.trim();
  if (!raw) return null;

  // Date-only: YYYY-MM-DD → noon America/Mexico_City (18:00 UTC).
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  if (dateOnly) {
    const y = Number(dateOnly[1]);
    const m = Number(dateOnly[2]);
    const d = Number(dateOnly[3]);
    if (m < 1 || m > 12 || d < 1 || d > 31) return null;
    const ts = Date.UTC(y, m - 1, d, NOON_MEXICO_CITY_UTC_HOURS, 0, 0, 0);
    const dt = new Date(ts);
    // Reject impossible dates like 2026-02-30 (Date.UTC rolls them over).
    if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
    return dt.toISOString();
  }

  // Full datetime: must parse to a valid date.
  const ts = Date.parse(raw);
  if (Number.isNaN(ts)) return null;
  return new Date(ts).toISOString();
}

/** Today's date (YYYY-MM-DD) in America/Mexico_City — default for the date input. */
export function todayInMexicoCity(now: Date = new Date()): string {
  const shifted = new Date(now.getTime() + MEXICO_CITY_UTC_OFFSET_HOURS * 3600 * 1000);
  return shifted.toISOString().slice(0, 10);
}

/** Convert a stored ISO timestamp back to a YYYY-MM-DD date in Mexico City. */
export function toMexicoCityDateInput(iso: string): string {
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return todayInMexicoCity();
  const shifted = new Date(ts + MEXICO_CITY_UTC_OFFSET_HOURS * 3600 * 1000);
  return shifted.toISOString().slice(0, 10);
}
