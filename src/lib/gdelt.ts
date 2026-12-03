import type { Lang } from "./types";
import { mapPool } from "./scraper/fetch";
import { normalizeUrl, stripHtml } from "./scraper/normalize";

/**
 * GDELT DOC 2.0 API discovery — wide-net coverage of Mexican national/regional
 * outlets and columns. GDELT returns the DIRECT canonical publisher `url`
 * (zero redirect wrappers), so results are stored as-is.
 *
 * Pacing: GDELT allows 1 request per 5 seconds between queries, so queries run
 * sequentially with a 5s delay and an absolute deadline guard.
 */

const GDELT_ENDPOINT = "https://api.gdeltproject.org/api/v2/doc/doc";
const PER_QUERY_TIMEOUT_MS = 8000;
const PACING_MS = 5000; // GDELT 1-req-per-5s rule
const MAX_RECORDS = 100;
const TIMESPAN = "14d";

export interface GdeltQuery {
  q: string;
  language: Lang;
}

export const GDELT_QUERIES: GdeltQuery[] = [
  {
    q: '("periodista" OR "periodistas" OR "libertad de prensa" OR "libertad de expresion") sourcecountry:MX',
    language: "es",
  },
  {
    q: '("agresion a periodista" OR "asesinan a periodista" OR "amenazan a periodista" OR "desaparece periodista" OR "acoso judicial") Mexico',
    language: "es",
  },
  {
    q: '("columna" OR "columnista" OR "editorial") ("periodismo" OR "prensa" OR "censura") sourcecountry:MX',
    language: "es",
  },
  {
    q: '("journalist" OR "press freedom" OR "media freedom" OR "censorship") "Mexico"',
    language: "en",
  },
];

export interface GdeltArticle {
  title: string;
  url: string;
  domain: string;
  language: Lang;
  seendate: string;
  summary: string | null;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function gdeltLangToLang(raw: unknown, fallback: Lang): Lang {
  const s = String(raw ?? "").toLowerCase();
  if (s.includes("spanish")) return "es";
  if (s.includes("english")) return "en";
  return fallback;
}

/** GDELT seendate looks like "20260214T153000Z" — convert to ISO 8601. */
export function gdeltDateToIso(seendate: string): string | null {
  const m = seendate.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z?$/);
  if (!m) return null;
  const iso = `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}Z`;
  return Number.isNaN(new Date(iso).getTime()) ? null : iso;
}

/** Build the DOC API request URL for one query (exported for tests). */
export function gdeltRequestUrl(q: string): string {
  const p = new URLSearchParams({
    query: q,
    mode: "artlist",
    format: "json",
    maxrecords: String(MAX_RECORDS),
    timespan: TIMESPAN,
    sort: "datedesc",
  });
  return `${GDELT_ENDPOINT}?${p.toString()}`;
}

/**
 * Fetch GDELT artlist results for all queries. Stops early when `deadlineMs`
 * (epoch ms) passes. GDELT carries no snippets, so summaries are enriched
 * afterwards via meta description (4s timeout, small pool) for items that
 * already pass a title-only relevance pre-check — done by the caller.
 */
export async function fetchGdeltArticles(opts: {
  deadlineMs: number;
}): Promise<GdeltArticle[]> {
  const out: GdeltArticle[] = [];
  const seen = new Set<string>();
  for (const query of GDELT_QUERIES) {
    if (Date.now() > opts.deadlineMs) break;
    try {
      const ac = new AbortController();
      const timer = setTimeout(() => ac.abort(), PER_QUERY_TIMEOUT_MS);
      const res = await fetch(gdeltRequestUrl(query.q), {
        signal: ac.signal,
        headers: {
          "User-Agent": "Mozilla/5.0 (compatible; MexicoPressFreedomMonitor/1.0)",
          Accept: "application/json",
        },
      });
      clearTimeout(timer);
      if (!res.ok) continue;
      const data = (await res.json()) as {
        articles?: Array<Record<string, unknown>>;
      };
      for (const a of data.articles ?? []) {
        const url = normalizeUrl(String(a.url ?? ""));
        const title = String(a.title ?? "").trim();
        if (!url || !title) continue;
        if (seen.has(url)) continue;
        seen.add(url);
        out.push({
          title,
          url,
          domain: String(a.domain ?? ""),
          language: gdeltLangToLang(a.language, query.language),
          seendate: gdeltDateToIso(String(a.seendate ?? "")) ?? "",
          summary: null,
        });
      }
    } catch {
      // per-query failure tolerated
    }
    // GDELT pacing rule: 1 request per 5 seconds
    if (Date.now() + PACING_MS < opts.deadlineMs) await sleep(PACING_MS);
  }
  return out;
}

/**
 * Enrich GDELT items (which have no snippets) with the publisher's
 * meta description / og:description. 4s timeout per page, concurrency 6,
 * deadline-guarded; falls back to null (headline-only classification).
 */
export async function enrichGdeltSummaries(
  articles: GdeltArticle[],
  opts: { deadlineMs: number }
): Promise<void> {
  await mapPool(articles, 6, async (a) => {
    if (Date.now() > opts.deadlineMs) return;
    try {
      const ac = new AbortController();
      const timer = setTimeout(() => ac.abort(), 4000);
      const res = await fetch(a.url, {
        signal: ac.signal,
        headers: {
          "User-Agent": "Mozilla/5.0 (compatible; MexicoPressFreedomMonitor/1.0)",
          Accept: "text/html",
        },
      });
      clearTimeout(timer);
      if (!res.ok) return;
      const html = await res.text();
      const pick = (re: RegExp) => html.match(re)?.[1]?.trim() ?? null;
      const desc =
        pick(/<meta[^>]+(?:name|property)="(?:description|og:description|twitter:description)"[^>]+content="([^"]*)"/i) ??
        pick(/<meta[^>]+content="([^"]*)"[^>]+(?:name|property)="(?:description|og:description|twitter:description)"/i);
      const clean = desc ? stripHtml(desc) : null;
      if (clean && clean.length > 30) a.summary = clean.slice(0, 400);
    } catch {
      /* keep null summary */
    }
  });
}
