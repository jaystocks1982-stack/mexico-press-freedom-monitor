/**
 * Pure helpers for the /api/admin/backfill-images endpoint — unit-tested.
 */

/** Max articles processed per backfill run (newest first). */
export const BACKFILL_LIMIT = 25;

/** Per-page fetch timeout for the og:image fallback (ms). */
export const BACKFILL_FETCH_TIMEOUT_MS = 4000;

export interface BackfillSummary {
  checked: number;
  updated: number;
  remaining: number;
  sampleErrors: string[];
}

/**
 * Normalize the raw endpoint result into a clean summary. `remaining` falls
 * back to `checked - updated` when the exact count query failed (-1).
 */
export function summarizeBackfill(raw: {
  checked: number;
  updated: number;
  remaining: number;
  sampleErrors?: string[];
}): BackfillSummary {
  const checked = Math.max(0, raw.checked | 0);
  const updated = Math.min(Math.max(0, raw.updated | 0), checked);
  const remaining = raw.remaining >= 0 ? raw.remaining : Math.max(0, checked - updated);
  return {
    checked,
    updated,
    remaining,
    sampleErrors: (raw.sampleErrors ?? []).slice(0, 5),
  };
}

/** True when a Supabase error means the image_url column is missing. */
export function isMissingColumnError(message: string | null | undefined): boolean {
  return /image_url/i.test(message ?? "") && /42703|PGRST204|does not exist|column/i.test(message ?? "");
}
