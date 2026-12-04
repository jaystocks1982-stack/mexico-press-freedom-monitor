import type { Lang } from "./types";
import { parseFeed, type RawFeedItem } from "./scraper/fetch";
import { normalizeUrl } from "./scraper/normalize";

/**
 * Bing News Search RSS discovery — wide-net discovery across Mexican outlets.
 * Bing's RSS item links are bing.com redirect wrappers carrying the canonical
 * publisher URL in the `url=` query parameter; we extract that and NEVER save
 * a bing.com link.
 */

const BING_ENDPOINT = "https://www.bing.com/news/search";
const PER_QUERY_TIMEOUT_MS = 6000;

export interface BingQuery {
  q: string;
  mkt: string;
  language: Lang;
}

export const BING_QUERIES: BingQuery[] = [
  { q: "periodista agredido México", mkt: "es-MX", language: "es" },
  { q: "periodista asesinado México", mkt: "es-MX", language: "es" },
  { q: "periodista desaparecido México", mkt: "es-MX", language: "es" },
  { q: "libertad de prensa México", mkt: "es-MX", language: "es" },
  { q: "acoso judicial periodista México", mkt: "es-MX", language: "es" },
  { q: "censura prensa México columna", mkt: "es-MX", language: "es" },
  { q: "Artículo 19 México periodistas", mkt: "es-MX", language: "es" },
  { q: "Mecanismo de Protección periodistas México", mkt: "es-MX", language: "es" },
  { q: "journalist attacked Mexico", mkt: "en-US", language: "en" },
  { q: "press freedom Mexico journalists", mkt: "en-US", language: "en" },
];

/**
 * Extract the canonical publisher URL from a Bing News RSS link.
 * Returns the `url=` param for bing.com wrappers, the link itself when it is
 * already a direct publisher URL, and null when it is an unusable wrapper.
 */
export function extractBingCanonical(link: string): string | null {
  try {
    const u = new URL(link);
    if (u.hostname.endsWith("bing.com")) {
      const canonical = u.searchParams.get("url");
      if (!canonical || !/^https?:\/\//.test(canonical)) return null;
      // never let a redirect-wrapper host (google news etc.) slip through
      const host = new URL(canonical).hostname;
      if (host.endsWith("bing.com") || host.includes("news.google.com")) return null;
      return canonical;
    }
    // direct link: still refuse any known wrapper host
    if (u.hostname.includes("news.google.com")) return null;
    return link;
  } catch {
    return null;
  }
}

export interface BingItem {
  item: RawFeedItem;
  language: Lang;
}

/** Fetch Bing News RSS for all queries (batched, fault-tolerant). */
export async function fetchBingNews(opts: { deadlineMs: number }): Promise<BingItem[]> {
  const results = await Promise.allSettled(
    BING_QUERIES.map(async (query) => {
      if (Date.now() > opts.deadlineMs) return [] as BingItem[];
      const p = new URLSearchParams({
        q: query.q,
        mkt: query.mkt,
        setlang: "es",
        cc: "MX",
        format: "rss",
      });
      const feed = await parseFeed(`${BING_ENDPOINT}?${p.toString()}`, PER_QUERY_TIMEOUT_MS);
      const out: BingItem[] = [];
      const seen = new Set<string>();
      for (const it of feed.items) {
        const canonical = extractBingCanonical(it.link);
        const url = canonical ? normalizeUrl(canonical) : null;
        if (!url || seen.has(url)) continue;
        seen.add(url);
        out.push({
          item: { ...it, link: url },
          language: query.language,
        });
      }
      return out;
    })
  );
  const flat: BingItem[] = [];
  for (const r of results) if (r.status === "fulfilled") flat.push(...r.value);
  return flat;
}
