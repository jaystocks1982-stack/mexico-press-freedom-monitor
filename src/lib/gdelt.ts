import type { Lang } from "./types";
import { normalizeUrl } from "./scraper/normalize";

/**
 * GDELT DOC 2.0 API discovery — wide-net coverage of Mexican national/regional
 * outlets and columns. GDELT returns the DIRECT canonical publisher `url`
 * (zero redirect wrappers), so results are stored as-is.
 *
 * Pacing: GDELT allows 1 request per 5 seconds between queries, so queries run
 * sequentially with a 5s delay and an absolute deadline guard.
 *
 * GDELT carries no article snippets and we deliberately do NOT fetch publisher
 * pages during a scrape (serverless timeout) — items are classified on their
 * title (+ empty summary) and saved immediately with the canonical URL.
 */

const GDELT_ENDPOINT = "https://api.gdeltproject.org/api/v2/doc/doc";
const PER_QUERY_TIMEOUT_MS = 8000;
const PACING_MS = 5000; // GDELT 1-req-per-5s rule
const MAX_RECORDS = 100;
const TIMESPAN = "7d";

export interface GdeltQuery {
  q: string;
  language: Lang;
  /** true when the query itself scopes to Mexico (sourcecountry:MX / domainis:<.mx outlets>) */
  mexicoScoped: boolean;
  maxRecords?: number;
}

// Keep queries ASCII-safe and simply quoted: GDELT rejects unquoted accented
// UTF-8 and answers plain-text errors with HTTP 200 (handled in fetch below).
export const GDELT_QUERIES: GdeltQuery[] = [
  {
    q: '(periodista OR periodistas OR "libertad de prensa" OR "libertad de expresion") Mexico',
    language: "es",
    mexicoScoped: false,
  },
  {
    q: '(journalist OR "press freedom" OR "media freedom" OR censorship) Mexico',
    language: "en",
    mexicoScoped: false,
  },
  {
    q: '("periodista" OR "periodistas" OR "prensa" OR "censura" OR "acoso judicial") sourcecountry:MX',
    language: "es",
    mexicoScoped: true,
  },
  {
    // Priority Mexican outlets incl. all 42 OEM regional papers (oem.com.mx),
    // Reforma, El Norte, Noroeste, Debate, Nexos, Letras Libres — all Mexican
    // domains, so results auto-pass the Mexico geographic check.
    q: '(periodista OR periodistas OR periodismo OR "libertad de prensa" OR "libertad de expresion" OR agresion OR amenaza OR censura) (domainis:oem.com.mx OR domainis:reforma.com OR domainis:elnorte.com OR domainis:noroeste.com.mx OR domainis:debate.com.mx OR domainis:nexos.com.mx OR domainis:letraslibres.com OR domainis:proyectopuente.com.mx OR domainis:alianzademediosmx.org OR domainis:raichali.com OR domainis:laverdadjuarez.com OR domainis:revistaespejo.com OR domainis:amapolaperiodismo.com OR domainis:pagina3.mx OR domainis:istmopress.com.mx OR domainis:ladobe.com.mx OR domainis:chiapasparalelo.com OR domainis:poplab.mx OR domainis:perimetral.press OR domainis:letrafria.com OR domainis:elefanteblanco.mx)',
    language: "es",
    mexicoScoped: true,
    maxRecords: 100,
  },
];

export interface GdeltArticle {
  title: string;
  url: string;
  domain: string;
  language: Lang;
  seendate: string;
  summary: string | null;
  /** GDELT artlist socialimage (direct publisher CDN image, when present) */
  imageUrl?: string;
  mexicoScoped: boolean;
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
export function gdeltRequestUrl(q: string, maxRecords = MAX_RECORDS): string {
  const p = new URLSearchParams({
    query: q,
    mode: "artlist",
    format: "json",
    maxrecords: String(maxRecords),
    timespan: TIMESPAN,
    sort: "datedesc",
  });
  return `${GDELT_ENDPOINT}?${p.toString()}`;
}

/**
 * Fetch GDELT artlist results for all queries. Stops early when `deadlineMs`
 * (epoch ms) passes. Items keep `summary: null` — no per-article page fetches.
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
      const res = await fetch(gdeltRequestUrl(query.q, query.maxRecords ?? MAX_RECORDS), {
        signal: ac.signal,
        headers: {
          "User-Agent": "Mozilla/5.0 (compatible; MexicoPressFreedomMonitor/1.0)",
          Accept: "application/json",
        },
      });
      clearTimeout(timer);
      if (!res.ok) continue;
      // GDELT sometimes answers HTTP 200 with a plain-text error instead of
      // JSON — never crash on that; log the snippet and move on.
      const text = await res.text();
      let data: { articles?: Array<Record<string, unknown>> };
      try {
        data = JSON.parse(text);
      } catch {
        console.warn(
          `GDELT non-JSON response for query "${query.q.slice(0, 60)}…": ${text.slice(0, 120)}`
        );
        continue;
      }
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
          imageUrl:
            typeof (a as { socialimage?: unknown }).socialimage === "string" &&
            (a as { socialimage: string }).socialimage
              ? (a as { socialimage: string }).socialimage
              : undefined,
          mexicoScoped: query.mexicoScoped,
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
