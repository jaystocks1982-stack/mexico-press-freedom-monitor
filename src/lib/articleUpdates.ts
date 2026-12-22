import { normalizeUrl } from "./scraper/normalize";
import { parsePublishedAt } from "./publishedAt";
import type { IncidentType, Lang } from "./types";

/**
 * Pure builder for PATCH /api/admin/articles updates.
 * Extracted from the route so the field-mapping rules are unit-testable.
 *
 * Rules:
 *  - is_featured / is_hidden are passed through (the route unpins all other
 *    featured rows when is_featured === true).
 *  - published_at is validated; invalid → error (HTTP 400).
 *  - title_en / summary_en are only included when explicitly provided
 *    (manual override, empty string clears to null).
 */
export function buildArticleUpdates(body: Record<string, unknown>): {
  updates?: Record<string, unknown>;
  error?: string;
} {
  const updates: Record<string, unknown> = {};
  if (typeof body.title === "string") updates.title = body.title.trim();
  if (typeof body.summary === "string") updates.summary = body.summary;
  if (typeof body.source_name === "string") updates.source_name = body.source_name.trim();
  if (typeof body.is_hidden === "boolean") updates.is_hidden = body.is_hidden;
  if (typeof body.is_featured === "boolean") updates.is_featured = body.is_featured;
  if (typeof body.state === "string") updates.state = body.state;
  if (typeof body.incident_type === "string" && body.incident_type) {
    updates.incident_type = body.incident_type as IncidentType;
  }
  if (body.language === "en" || body.language === "es") updates.language = body.language as Lang;
  if (typeof body.url === "string") {
    const normalized = normalizeUrl(body.url);
    if (normalized) updates.url = normalized;
  }
  if (typeof body.title_en === "string") updates.title_en = body.title_en.trim() || null;
  if (typeof body.summary_en === "string") updates.summary_en = body.summary_en.trim() || null;
  if (typeof body.title_es === "string") updates.title_es = body.title_es.trim() || null;
  if (typeof body.summary_es === "string") updates.summary_es = body.summary_es.trim() || null;
  if (body.published_at !== undefined && body.published_at !== null) {
    const parsed = parsePublishedAt(body.published_at);
    if (!parsed) {
      return { error: "published_at is not a valid date (use YYYY-MM-DD or ISO 8601)" };
    }
    updates.published_at = parsed;
  }
  return { updates };
}

/**
 * Should a PATCH re-run the ES→EN translation? Only when the content or
 * language actually changed AND no manual title_en override was supplied.
 * Feature/hide/date-only toggles must NOT touch translation columns.
 */
export function shouldRetranslate(
  updates: Record<string, unknown>,
  body: Record<string, unknown>
): boolean {
  if (typeof body.title_en === "string" || typeof body.title_es === "string") return false; // manual override wins
  return "title" in updates || "summary" in updates || "language" in updates;
}

/**
 * Resolve the article id for DELETE /api/admin/articles — from the query
 * string (?id=…) or a JSON body ({ id }). Returns null when missing/invalid.
 * Pure (unit-tested).
 */
export function deleteArticleId(searchId: string | null, body: unknown): string | null {
  if (searchId && searchId.trim()) return searchId.trim();
  if (body && typeof body === "object") {
    const id = (body as Record<string, unknown>).id;
    if (typeof id === "string" && id.trim()) return id.trim();
  }
  return null;
}
