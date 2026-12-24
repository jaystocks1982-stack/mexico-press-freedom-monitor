import type { SupabaseClient } from "@supabase/supabase-js";
import type { Article, Lang, ScrapeResult, SourceType } from "../types";
import { BUILTIN_FEEDS, LEGACY_BLOCKED_URLS, type FeedTarget } from "./feeds";
import { fetchOgImage, mapPool, parseFeed, publisherFromUrl, sanitizeImageUrl, type RawFeedItem } from "./fetch";
import { fetchGdeltArticles } from "../gdelt";
import { fetchBingNews } from "../bingNews";
import {
  isBlockedAggregatorUrl,
  normalizeTitle,
  normalizeUrl,
  stripHtml,
  titleSimilarity,
  truncateWords,
} from "./normalize";
import { assessRelevance } from "./relevance";

import { normalizeLang, translateBatch, translateText } from "../translate";

import { drainUntranslated, type DrainResult } from "../translateDrain";
import { sendNewHeadlineNotifications } from "../push";
import { detectIncidentType, detectState } from "./tags";

// Tuned for Vercel Hobby's 60s hard limit: 5s per-feed abort, batches of 12,
// and a 45s soft time budget after which we upsert what we have and return.
const PER_SOURCE_TIMEOUT_MS = 5000;
const BATCH_SIZE = 12;
const TIME_BUDGET_MS = 45000;
const MAX_AGE_DAYS = 120;
const INSERT_CHUNK = 100;

type ArticleInsert = Omit<Article, "id" | "created_at" | "is_featured" | "is_hidden"> & {
  is_featured: boolean;
  is_hidden: boolean;
};

interface Candidate {
  title: string;
  url: string;
  source_name: string;
  source_type: SourceType;
  language: Lang;
  published_at: string;
  summary: string | null;
  image_url: string | null;
  state: string | null;
  incident_type: import("../types").IncidentType;
  title_en?: string | null;
  summary_en?: string | null;
  title_es?: string | null;
  summary_es?: string | null;
}

/**
 * Keep the sources table in sync with the code: upsert builtin direct feeds
 * (by url) and deactivate legacy direct feeds that bot-block scrapers
 * (403/404) plus any leftover news.google.com search URLs, so an existing
 * database migrates cleanly on the first scrape after deploy.
 */
async function syncSources(supabase: SupabaseClient): Promise<void> {
  try {
    await supabase.from("sources").upsert(
      BUILTIN_FEEDS.map((f) => ({
        name: f.name,
        url: f.url,
        type: f.type,
        language: f.language,
        active: true,
      })),
      { onConflict: "url", ignoreDuplicates: false }
    );
    if (LEGACY_BLOCKED_URLS.length > 0) {
      await supabase
        .from("sources")
        .update({ active: false })
        .in("url", LEGACY_BLOCKED_URLS);
    }
    // deactivate superseded Google News search URLs (the scraper is direct-
    // feed only now; any active news.google.com source is stale)
    const builtinUrls = new Set(BUILTIN_FEEDS.map((f) => f.url));
    const { data: existing } = await supabase
      .from("sources")
      .select("id,url,active")
      .eq("active", true);
    const staleIds = (existing ?? [])
      .filter((s) => s.url.includes("news.google.com") && !builtinUrls.has(s.url))
      .map((s) => s.id);
    if (staleIds.length > 0) {
      await supabase.from("sources").update({ active: false }).in("id", staleIds);
    }
  } catch {
    // non-fatal: fall back to builtin list below
  }
}

async function loadFeedTargets(supabase: SupabaseClient): Promise<FeedTarget[]> {
  await syncSources(supabase);
  const { data, error } = await supabase
    .from("sources")
    .select("name,url,type,language,active")
    .eq("active", true);
  if (error || !data || data.length === 0) return BUILTIN_FEEDS;
  // DB sources replace the builtin list (they are synced from it on every run).
  return data.map((s) => ({
    name: s.name,
    url: s.url,
    type: s.type as SourceType,
    language: s.language as Lang,
  }));
}

/** Hosts of our configured direct feeds that are .mx domains — verifiably
 *  Mexican sources. International watchdogs (cpj.org, rsf.org, …) are NOT in
 *  this set even if configured, so their items must carry an explicit Mexico
 *  anchor in title/summary. */
const MEXICAN_HOSTS = new Set(
  BUILTIN_FEEDS.map((f) => {
    try {
      const host = new URL(f.url).hostname.replace(/^www\./, "");
      return host.endsWith(".mx") ? host : "";
    } catch {
      return "";
    }
  }).filter(Boolean)
);

/** Configured Mexican newsrooms on non-.mx domains (trusted Mexico sources). */
const MEXICAN_NEWSROOM_HOSTS = new Set([
  "reforma.com",
  "elnorte.com",
  "letraslibres.com",
  "alianzademediosmx.org",
  "raichali.com",
  "laverdadjuarez.com",
  "revistaespejo.com",
  "amapolaperiodismo.com",
  "ladobe.com.mx",
  "perimetral.press",
  "letrafria.com",
]);

/** Is this URL verifiably from a Mexican source (.mx, configured Mexican
 *  newsroom, or a Mexico-scoped discovery query)? International watchdogs and
 *  foreign outlets are NOT trusted — they need an explicit Mexico anchor. */
function isMexicanSource(url: string, target: FeedTarget): boolean {
  if (target.mexicoScoped) return true;
  try {
    const host = new URL(url).hostname.replace(/^www\./, "");
    return (
      host.endsWith(".mx") ||
      MEXICAN_HOSTS.has(host) ||
      MEXICAN_NEWSROOM_HOSTS.has(host)
    );
  } catch {
    return false;
  }
}

/** Map classifier reason strings to diagnostic buckets. */
function rejectBucket(reasons: string[]): string {
  for (const r of reasons) {
    if (r === "foreign-anchored") return "foreign";
    if (r === "no-mexico") return "mexico";
    if (r === "no-press-anchor" || r === "no-press-subject") return "press";
    if (r === "no-signal") return "signal";
    if (r === "blocked-url") return "blocked-url";
    if (r.startsWith("noise:") || r === "cultural-noise") return "noise";
  }
  return "other";
}

function bumpRejected(entry: ScrapeResult["perSource"][number], reasons: string[]) {
  const bucket = rejectBucket(reasons);
  entry.rejected = entry.rejected ?? {};
  entry.rejected[bucket] = (entry.rejected[bucket] ?? 0) + 1;
}

async function candidateFromItem(
  item: RawFeedItem,
  target: FeedTarget
): Promise<{ candidate: Candidate | null; reasons: string[] }> {
  const url = item.link;
  // Direct feeds: the configured outlet name is the attribution.
  const sourceName = target.name;

  const normalized = normalizeUrl(url);
  if (!normalized) return { candidate: null, reasons: ["invalid"] };
  // Hard block: aggregator/redirect wrappers are never stored as article URLs.
  if (isBlockedAggregatorUrl(normalized)) return { candidate: null, reasons: ["blocked-url"] };

  const title = item.title;
  const rawSummary = stripHtml(item.contentSnippet ?? item.content ?? "");
  const summary = rawSummary ? truncateWords(rawSummary, 60) : null;
  const haystack = `${title} ${rawSummary} ${normalized}`;

  // Strict classifier: title + summary only, never the URL — except that a
  // verifiably Mexican source (.mx / configured outlet / GDELT sourcecountry:MX)
  // auto-satisfies the Mexico geographic anchor.
  const verdict = assessRelevance(title, rawSummary, {
    mexicoTrusted: isMexicanSource(normalized, target),
  });
  if (!verdict.relevant) return { candidate: null, reasons: verdict.reasons };

  const published = item.isoDate ?? item.pubDate;
  if (!published) return { candidate: null, reasons: ["invalid"] };
  const publishedAt = new Date(published);
  if (Number.isNaN(publishedAt.getTime())) return { candidate: null, reasons: ["invalid"] };
  const ageDays = (Date.now() - publishedAt.getTime()) / 86400000;
  if (ageDays > MAX_AGE_DAYS) return { candidate: null, reasons: ["invalid"] };

  const language: Lang = normalizeLang(target.language);

  // Never tag a non-Mexican-domain article as 'Nacional' unless a Mexico
  // anchor was positively matched in the text (or the source is a trusted
  // Mexican outlet). Otherwise leave state null.
  const trusted = isMexicanSource(normalized, target);
  let state: string | null = detectState(haystack);
  if (state === "Nacional" && !verdict.mexicoAnchor && !trusted) state = null;

  return {
    candidate: {
      title: truncateWords(title, 60),
      url: normalized,
      source_name: sourceName,
      source_type: target.type,
      language,
      published_at: publishedAt.toISOString(),
      summary,
      image_url: sanitizeImageUrl(item.imageUrl) ?? null,
      state,
      incident_type: detectIncidentType(`${title} ${rawSummary}`),
    },
    reasons: [],
  };
}

/**
 * Run a full scrape pass over every active direct RSS source (DB + builtin
 * fallback). Fault-tolerant: a failing source is logged and skipped, never
 * crashes the batch.
 */
export async function runScrape(
  supabase: SupabaseClient,
  opts: { triggeredBy?: string } = {}
): Promise<ScrapeResult> {
  const triggeredBy = opts.triggeredBy ?? "cron";
  const startedAt = new Date();
  const t0 = Date.now();

  const targets: FeedTarget[] = await loadFeedTargets(supabase);

  const perSource: ScrapeResult["perSource"] = [];
  const candidates: Candidate[] = [];
  let fetched = 0;
  let filtered = 0;
  const errors: string[] = [];
  let partial = false;

  const processTarget = async (target: FeedTarget) => {
    const entry: ScrapeResult["perSource"][number] = {
      name: target.name,
      fetched: 0,
      accepted: 0,
    };
    perSource.push(entry);
    try {
      const feed = await parseFeed(target.url, PER_SOURCE_TIMEOUT_MS);
      entry.fetched = feed.items.length;
      fetched += feed.items.length;
      for (const item of feed.items) {
        try {
          const { candidate: c, reasons } = await candidateFromItem(item, target);
          if (c) {
            candidates.push(c);
            entry.accepted += 1;
          } else {
            filtered += 1;
            bumpRejected(entry, reasons);
          }
        } catch {
          filtered += 1;
          bumpRejected(entry, ["error"]);
        }
      }
      // update last_scraped_at for DB-backed sources
      await supabase
        .from("sources")
        .update({ last_scraped_at: new Date().toISOString() })
        .eq("url", target.url);
    } catch (err) {
      entry.error = err instanceof Error ? err.message : String(err);
      errors.push(`${target.name}: ${entry.error}`);
    }
  };

  // Batched parallel fetching: 12 feeds at a time via Promise.allSettled, so
  // one slow outlet only costs its own 5s abort. The 45s soft budget stops new
  // batches so the function always finishes well under Vercel's 60s hard cap.
  for (let i = 0; i < targets.length; i += BATCH_SIZE) {
    if (Date.now() - t0 > TIME_BUDGET_MS) {
      partial = true;
      break;
    }
    await Promise.allSettled(
      targets.slice(i, i + BATCH_SIZE).map((t) => processTarget(t))
    );
  }

  // ── GDELT DOC 2.0 + Bing News discovery ──────────────────────────────────
  // Wide-net discovery across all Mexican national/regional outlets and
  // columns. Both return DIRECT canonical publisher URLs (GDELT natively,
  // Bing via the url= param) — zero redirect wrappers. Runs inside the same
  // soft time budget; every item still passes the strict Mexico-only +
  // press-freedom classifier and the same URL/title dedup below.
  if (Date.now() - t0 < TIME_BUDGET_MS - 5000) {
    const discoveryDeadline = t0 + TIME_BUDGET_MS;
    const gdeltEntry: ScrapeResult["perSource"][number] = { name: "GDELT DOC 2.0", fetched: 0, accepted: 0 };
    const bingEntry: ScrapeResult["perSource"][number] = { name: "Bing News", fetched: 0, accepted: 0 };
    perSource.push(gdeltEntry, bingEntry);

    const sourceTypeFor = (url: string): SourceType => {
      try {
        return new URL(url).hostname.endsWith(".mx") ? "national" : "international";
      } catch {
        return "international";
      }
    };

    try {
      const gdeltArticles = await fetchGdeltArticles({ deadlineMs: discoveryDeadline });
      gdeltEntry.fetched = gdeltArticles.length;
      fetched += gdeltArticles.length;
      // No per-article page fetches during the scrape (serverless timeout):
      // GDELT items are classified on title alone and saved immediately.
      await mapPool(gdeltArticles, 8, async (a) => {
        try {
          const { candidate: c, reasons } = await candidateFromItem(
            {
              title: a.title,
              link: a.url,
              isoDate: a.seendate || undefined,
              contentSnippet: a.summary ?? undefined,
              imageUrl: a.imageUrl ?? undefined,
            },
            {
              name: publisherFromUrl(a.url) ?? a.domain ?? "GDELT",
              url: "",
              type: sourceTypeFor(a.url),
              language: a.language,
              mexicoScoped: a.mexicoScoped,
            }
          );
          if (c) {
            candidates.push(c);
            gdeltEntry.accepted += 1;
          } else {
            filtered += 1;
            bumpRejected(gdeltEntry, reasons);
          }
        } catch {
          filtered += 1;
          bumpRejected(gdeltEntry, ["error"]);
        }
      });
    } catch (e) {
      gdeltEntry.error = e instanceof Error ? e.message : String(e);
      errors.push(`GDELT: ${gdeltEntry.error}`);
    }

    try {
      const bingItems = await fetchBingNews({ deadlineMs: discoveryDeadline });
      bingEntry.fetched = bingItems.length;
      fetched += bingItems.length;
      for (const { item, language } of bingItems) {
        try {
          const { candidate: c, reasons } = await candidateFromItem(item, {
            name: publisherFromUrl(item.link) ?? "Bing News",
            url: "",
            type: sourceTypeFor(item.link),
            language,
          });
          if (c) {
            candidates.push(c);
            bingEntry.accepted += 1;
          } else {
            filtered += 1;
            bumpRejected(bingEntry, reasons);
          }
        } catch {
          filtered += 1;
          bumpRejected(bingEntry, ["error"]);
        }
      }
    } catch (e) {
      bingEntry.error = e instanceof Error ? e.message : String(e);
      errors.push(`Bing News: ${bingEntry.error}`);
    }

  }

  // Dedupe within the batch by normalized URL (first wins).
  const seen = new Set<string>();
  // Lightweight og:image fallback for accepted candidates whose RSS item
  // carried no image. Bounded (max 30 pages, 3s timeout each, concurrency 6)
  // and gated on the remaining soft time budget — a slow or failing page
  // just leaves image_url null and never blocks or fails ingestion.
  const noImg = candidates.filter((c) => !c.image_url);
  if (noImg.length > 0 && Date.now() - t0 < TIME_BUDGET_MS - 8000) {
    const ogCap = Math.min(noImg.length, 30);
    await mapPool(noImg.slice(0, ogCap), 6, async (c) => {
      if (Date.now() - t0 > TIME_BUDGET_MS - 5000) return;
      const img = await fetchOgImage(c.url, 3000);
      if (img) c.image_url = img;
    });
  }

  const unique = candidates.filter((c) => {
    if (seen.has(c.url)) return false;
    seen.add(c.url);
    return true;
  });

  // ── Title-based dedup ──────────────────────────────────────────────────────
  // The same story can appear in several outlet feeds, so also skip items
  // whose normalized headline matches an existing article from the same
  // source (last 14 days), the current batch, or a >90% similar headline
  // published within 48h.
  const DAY = 86400000;
  const { data: recentRows } = await supabase
    .from("articles")
    .select("title,source_name,published_at")
    .gte("published_at", new Date(Date.now() - 14 * DAY).toISOString());
  const existingExact = new Set(
    (recentRows ?? []).map(
      (r) => `${normalizeTitle(r.title)}||${r.source_name.toLowerCase()}`
    )
  );
  const recent48h = (recentRows ?? [])
    .filter((r) => Date.now() - new Date(r.published_at).getTime() <= 48 * 3600 * 1000)
    .map((r) => normalizeTitle(r.title));

  const batchExact = new Set<string>();
  const deduped: Candidate[] = [];
  let titleDupes = 0;
  for (const c of unique) {
    const key = `${normalizeTitle(c.title)}||${c.source_name.toLowerCase()}`;
    if (existingExact.has(key) || batchExact.has(key)) {
      titleDupes++;
      continue;
    }
    batchExact.add(key);
    const title = normalizeTitle(c.title);
    const fuzzyHit = recent48h.some((t) => titleSimilarity(title, t) >= 0.9);
    if (fuzzyHit) {
      titleDupes++;
      continue;
    }
    deduped.push(c);
  }
  // Final hard guard right before the upsert: no aggregator/redirect URL is
  // ever written to Supabase, regardless of which source produced it.
  const finalList = deduped.filter((c) => !isBlockedAggregatorUrl(c.url));

  // Scrape-time translation (bidirectional, best-effort, logged). A missing
  // key or API error just leaves nulls and never fails the scrape; the
  // end-of-run drain below heals anything skipped here.
  const translatable = finalList.filter((c) => {
    const l = normalizeLang(c.language);
    return l === "es" || l === "en";
  });
  if (translatable.length > 0 && Date.now() - t0 < TIME_BUDGET_MS - 3000) {
    const batch = await translateBatch(
      translatable.map((c) => ({ c, title: c.title, summary: c.summary, language: c.language })),
      (title, summary, target) => translateText(title, summary, target),
      (item, t) => {
        // Apply results back onto the candidate (only non-null keys, so the
        // upsert never references unmigrated columns with nulls). One
        // failed item never aborts the rest of the batch.
        if (t.error || !t.title) return;
        const lang = normalizeLang(item.c.language);
        if (lang === "es") {
          item.c.title_en = t.title;
          if (t.summary) item.c.summary_en = t.summary;
        } else {
          item.c.title_es = t.title;
          if (t.summary) item.c.summary_es = t.summary;
        }
      }
    );
    console.log(`[translate] scrape batch: ok=${batch.ok} (es→en=${batch.okEn}, en→es=${batch.okEs}) failed=${batch.failed} of ${translatable.length}`);
    if (batch.errors[0]) console.error("[translate] first error:", batch.errors[0]);
  } else if (translatable.length > 0) {
    console.log(`[translate] scrape batch SKIPPED (time budget; ${translatable.length} item(s) left for end-of-run drain)`);
  }

  // Thumbnails come straight from the RSS XML (media:content / media:thumbnail
  // / enclosure / first <img>) — no per-article page fetches during cron runs.

  let added = 0;
  const insertedRows: Array<Record<string, unknown>> = [];
  const duplicates =
    Math.max(0, candidates.length - unique.length) + titleDupes;
  for (let i = 0; i < finalList.length; i += INSERT_CHUNK) {
    const slice = finalList.slice(i, i + INSERT_CHUNK);
    const withImage = slice.map(
      (c): ArticleInsert => ({ ...c, is_featured: false, is_hidden: false })
    );
    let { data, error } = await supabase
      .from("articles")
      .upsert(withImage, { onConflict: "url", ignoreDuplicates: true })
      .select("id,url,title,title_en,title_es,source_name,language,image_url,published_at");
    if (
      error &&
      (error.code === "42703" ||
        error.code === "PGRST204" ||
        /image_url|title_en|summary_en|title_es|summary_es/.test(error.message ?? ""))
    ) {
      // image_url / translation columns not migrated yet — retry without
      // them (graceful fallback so the scrape still saves the article)
      const withoutImage = withImage.map(
        ({ image_url, title_en, summary_en, title_es, summary_es, ...rest }) => rest
      );
      const retry = await supabase
        .from("articles")
        .upsert(withoutImage, { onConflict: "url", ignoreDuplicates: true })
        .select("id,url,title,title_en,title_es,source_name,language,image_url,published_at");
      data = retry.data;
      error = retry.error;
    }
    if (error) {
      errors.push(`insert chunk ${i}: ${error.message}`);
    } else {
      added += data?.length ?? 0;
      if (data) insertedRows.push(...data);
    }
  }

  // Opt-in Web Push alerts for genuinely NEW articles only (never dupes or
  // backfills). Never throws — a push failure must not break ingestion.
  if (insertedRows.length > 0) {
    try {
      const pushResult = await sendNewHeadlineNotifications(supabase, insertedRows as unknown as Article[]);
      if (pushResult.skipped) {
        console.log(`[push] skipped: ${pushResult.skipped}`);
      } else {
        console.log(`[push] sent=${pushResult.sent} failed=${pushResult.failed} removed=${pushResult.removed} of ${pushResult.subscribers} subscriber(s) for ${insertedRows.length} new article(s)`);
      }
    } catch (e) {
      console.error("[push] fatal (ignored):", e);
    }
  }

  // End-of-run safety-net drain: translate up to 20 previously-ungtranslated
  // articles (ES→EN and EN→ES) so a transient Mistral timeout on this run is
  // healed automatically on the next cron run with no manual click. Never
  // throws and never breaks the scrape response.
  let drain: DrainResult | null = null;
  try {
    drain = await drainUntranslated(supabase, {
      limit: 20,
      deadlineMs: t0 + TIME_BUDGET_MS + 15000,
      logPrefix: "[scrape]",
    });
    if (drain.scanned > 0) {
      console.log(
        `[scrape] translation drain: scanned=${drain.scanned} es→en=${drain.translatedEn} en→es=${drain.translatedEs} failed=${drain.failed} remaining=${drain.remaining}` +
          (drain.apiError ? ` apiError=${drain.apiError}` : "")
      );
    }
  } catch (e) {
    console.error("[scrape] translation drain crashed (ignored):", e);
  }

  const finishedAt = new Date();
  const result: ScrapeResult = {
    ok: true,
    partial,
    itemsFetched: fetched,
    itemsFiltered: filtered,
    itemsAdded: added,
    duplicates,
    errors,
    perSource,
    ...(drain ? { translations: drain } : {}),
  };

  await supabase.from("scrape_logs").insert({
    started_at: startedAt.toISOString(),
    finished_at: finishedAt.toISOString(),
    triggered_by: triggeredBy,
    items_fetched: fetched,
    items_filtered: filtered,
    items_added: added,
    details: { duplicates, errors, perSource, partial },
  });

  return result;
}
