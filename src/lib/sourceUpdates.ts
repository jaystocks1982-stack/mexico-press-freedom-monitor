import type { Lang, SourceType } from "./types";

export const SOURCE_TYPES: SourceType[] = ["watchdog", "national", "regional", "international"];

/**
 * Pure builder for PATCH /api/admin/sources updates (unit-tested).
 * Returns a JSON error string when a provided field is invalid/blank.
 */
export function buildSourceUpdates(body: Record<string, unknown>): {
  updates?: Record<string, unknown>;
  error?: string;
} {
  const updates: Record<string, unknown> = {};
  if (typeof body.active === "boolean") updates.active = body.active;
  if (typeof body.name === "string") {
    const name = body.name.trim();
    if (!name) return { error: "name must not be blank" };
    updates.name = name;
  }
  if (typeof body.url === "string" || typeof body.feed_url === "string") {
    const url = String(body.url ?? body.feed_url ?? "").trim();
    if (!url) return { error: "url must not be blank" };
    if (!/^https?:\/\/.+\..+/.test(url)) return { error: "url must be a valid http(s) URL" };
    updates.url = url;
  }
  const type = body.type ?? body.category;
  if (typeof type === "string") {
    if (!SOURCE_TYPES.includes(type as SourceType)) {
      return { error: `type/category must be one of: ${SOURCE_TYPES.join(", ")}` };
    }
    updates.type = type as SourceType;
  }
  if (body.language === "en" || body.language === "es") updates.language = body.language as Lang;
  if (Object.keys(updates).length === 0) return { error: "no fields to update" };
  return { updates };
}
