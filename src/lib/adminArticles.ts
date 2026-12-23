export type ArticlesFilter = "all" | "featured" | "hidden" | "noimage";

export const DEFAULT_PAGE_SIZE = 50;
export const MAX_PAGE_SIZE = 200;

export interface ListQuery {
  page: number;
  pageSize: number;
  filter: ArticlesFilter;
  q: string;
}

/**
 * Parse and clamp the /api/admin/articles GET query params.
 * Pure (unit-tested): page ≥ 1, pageSize in [1, MAX_PAGE_SIZE],
 * filter in all|featured|hidden, q trimmed.
 */
export function parseListQuery(sp: URLSearchParams): ListQuery {
  const page = Math.max(1, Math.floor(Number(sp.get("page")) || 1) || 1);
  const rawSize = Math.floor(Number(sp.get("pageSize")) || DEFAULT_PAGE_SIZE) || DEFAULT_PAGE_SIZE;
  const pageSize = Math.min(MAX_PAGE_SIZE, Math.max(1, rawSize));
  const f = sp.get("filter") ?? "all";
  const filter: ArticlesFilter =
    f === "featured" || f === "hidden" || f === "noimage" ? f : "all";
  const q = (sp.get("q") ?? "").trim();
  return { page, pageSize, filter, q };
}

/** Supabase .range(from, to) for a 1-based page. Pure (unit-tested). */
export function pageRange(page: number, pageSize: number): { from: number; to: number } {
  const p = Math.max(1, page);
  const from = (p - 1) * pageSize;
  return { from, to: from + pageSize - 1 };
}

/** "Showing X–Y of Z" label parts. Pure (unit-tested). */
export function showingRange(page: number, pageSize: number, total: number): { from: number; to: number; total: number } {
  const from = total === 0 ? 0 : (Math.max(1, page) - 1) * pageSize + 1;
  const to = Math.min(total, Math.max(1, page) * pageSize);
  return { from, to, total };
}

/** Build the Supabase ilike search clause for q across title/source/state/url. */
export function searchClause(q: string): string | null {
  if (!q) return null;
  const esc = q.replace(/[%_]/g, (m) => "\\" + m);
  return `title.ilike.%${esc}%,source_name.ilike.%${esc}%,state.ilike.%${esc}%,url.ilike.%${esc}%`;
}
