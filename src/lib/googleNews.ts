import type { SupabaseClient } from "@supabase/supabase-js";

import type { Lang } from "./types";
import { parseFeed, type RawFeedItem } from "./scraper/fetch";
import { normalizeTitle, normalizeUrl } from "./scraper/normalize";
import { decodeGoogleNewsTokens } from "./googleNewsDecoder";

/**
 * Targeted Google News RSS discovery (Mexico edition, es-419) for high-signal
 * press-freedom and column searches. Wrapper URLs are decoded to canonical
 * publisher URLs via the residential proxy BEFORE classification/insert —
 * unresolved news.google.com links are dropped (the blocklist in
 * normalize.ts is the final guard).
 *
 * Decoding is capped at MAX_DECODES_PER_RUN per scrape so the serverless
 * function stays well within Vercel's timeout; the backlog is picked up on
 * subsequent runs.
 */

const PER_FEED_TIMEOUT_MS = 6000;
const MAX_DECODES_PER_RUN = 12;
const DAY = 86400000;

export const GOOGLE_NEWS_QUERIES: Array<{ q: string; language: Lang }> = [
  { q: "periodista agresion OR amenaza OR asesinato Mexico", language: "es" },
  { q: '"libertad de prensa" OR "libertad de expresion" Mexico', language: "es" },
  { q: 'censura OR "acoso judicial" OR espionaje periodistas Mexico', language: "es" },
  { q: '"Articulo 19" OR CPJ periodistas Mexico', language: "es" },
];

export function googleNewsRssUrl(q: string): string {
  return `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=es-419&gl=MX&ceid=MX:es-419`;
}

export interface GoogleNewsItem {
  item: RawFeedItem;
  language: Lang;
}

/**
 * Fetch Google News RSS results, dedupe by normalized title against Supabase
 * and the current batch BEFORE any proxy decoding, then decode at most
 * MAX_DECODES_PER_RUN wrapper URLs through the residential proxy. Returns
 * items whose `link` is the resolved canonical publisher URL.
 */
export async function discoverGoogleNews(
  supabase: SupabaseClient,
  opts: { deadlineMs: number; alreadySeen: Set<string> }
): Promise<GoogleNewsItem[]> {
  const { data: recent } = await supabase
    .from("articles")
    .select("title,url")
    .gte("published_at", new Date(Date.now() - 14 * DAY).toISOString());
  const knownTitles = new Set((recent ?? []).map((r) => normalizeTitle(r.title)));
  const knownUrls = new Set((recent ?? []).map((r) => r.url));

  // 1. collect fresh candidates (title-deduped, no decoding yet)
  const candidates: Array<{ raw: RawFeedItem; title: string; language: Lang; wrapper: string | null }> = [];
  const seen = new Set<string>();
  for (const query of GOOGLE_NEWS_QUERIES) {
    if (Date.now() > opts.deadlineMs) break;
    let feed;
    try {
      feed = await parseFeed(googleNewsRssUrl(query.q), PER_FEED_TIMEOUT_MS);
    } catch {
      continue; // one broken query never fails the pass
    }
    for (const raw of feed.items) {
      const title = raw.title?.replace(/\s[-–—]\s[^-–—]{2,60}$/, "").trim();
      if (!title || !raw.link) continue;
      const key = normalizeTitle(title);
      if (!key || knownTitles.has(key) || opts.alreadySeen.has(key) || seen.has(key)) continue;
      seen.add(key);
      const direct = normalizeUrl(raw.link);
      if (direct && !/news\.google\.com/.test(direct) && !knownUrls.has(direct)) {
        seen.add(direct);
        candidates.push({ raw, title, language: query.language, wrapper: null });
      } else if (/news\.google\.com/.test(raw.link)) {
        candidates.push({ raw, title, language: query.language, wrapper: raw.link });
      }
    }
  }

  // 2. decode at most MAX_DECODES_PER_RUN wrapper URLs via the proxy (batched)
  const toDecode = candidates.filter((c) => c.wrapper).slice(0, MAX_DECODES_PER_RUN);
  const decoded = await decodeGoogleNewsTokens(
    toDecode.map((c) => c.wrapper!),
    { deadlineMs: opts.deadlineMs }
  );

  // 3. build final items with resolved canonical URLs
  const out: GoogleNewsItem[] = [];
  for (const c of candidates) {
    let link: string | null;
    if (!c.wrapper) {
      link = normalizeUrl(c.raw.link);
    } else {
      const resolved = decoded.get(c.wrapper);
      link = resolved ? normalizeUrl(resolved) : null;
    }
    if (!link || /news\.google\.com/.test(link)) continue; // never save a wrapper
    if (knownUrls.has(link) || seen.has(link)) continue;
    seen.add(link);
    out.push({ item: { ...c.raw, title: c.title, link }, language: c.language });
  }
  return out;
}
