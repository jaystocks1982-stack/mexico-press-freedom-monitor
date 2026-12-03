import type { SupabaseClient } from "@supabase/supabase-js";
import type { Article, Lang, ScrapeResult, SourceType } from "../types";
import { BUILTIN_FEEDS, LEGACY_BLOCKED_URLS, googleNewsTargets, type FeedTarget } from "./feeds";
import {
  cleanGoogleTitle,
  mapPool,
  parseFeed,
  publisherFromGoogleTitle,
  publisherFromUrl,
  type RawFeedItem,
} from "./fetch";
import { resolveArticleUrl } from "../decodeGoogleNewsUrl";
import {
  isGoogleNewsUrl,
  normalizeTitle,
  normalizeUrl,
  stripHtml,
  titleSimilarity,
  truncateWords,
} from "./normalize";
import { assessRelevance } from "./relevance";
import { detectIncidentType, detectLanguage, detectState } from "./tags";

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
  state: string;
  incident_type: import("../types").IncidentType;
}

/**
 * Keep the sources table in sync with the code: upsert builtin feeds (by url)
 * and deactivate legacy direct feeds that bot-block scrapers (403/404), so an
 * existing database migrates cleanly on the first scrape after deploy.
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
    // deactivate superseded site-scoped Google News queries (any active GN
    // search URL that is no longer in the builtin list)
    const builtinUrls = new Set(BUILTIN_FEEDS.map((f) => f.url));
    const { data: existing } = await supabase
      .from("sources")
      .select("id,url,active")
      .eq("active", true);
    const staleIds = (existing ?? [])
      .filter((s) => isGoogleNewsUrl(s.url) && !builtinUrls.has(s.url))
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
  // DB sources replace the builtin list (they are synced from it), Google News
  // generic queries are always added separately.
  const byUrl = new Map(BUILTIN_FEEDS.map((f) => [f.url, f]));
  const targets = data.map((s) => {
    const builtin = byUrl.get(s.url);
    return {
      name: s.name,
      url: s.url,
      type: s.type as SourceType,
      language: s.language as Lang,
      aggregator: isGoogleNewsUrl(s.url),
      publisher: builtin?.publisher,
    };
  });
  // Direct publisher/press-freedom RSS feeds first: they yield canonical URLs
  // with zero Google News wrappers, so they get the earliest (and, under the
  // 45s soft budget, the guaranteed) fetch batches. Google News site-scoped
  // queries run as fallback afterwards.
  targets.sort((a, b) => Number(a.aggregator) - Number(b.aggregator));
  return targets;
}

async function candidateFromItem(
  item: RawFeedItem,
  target: FeedTarget
): Promise<Candidate | null> {
  const url = item.link;
  // Publisher attribution: for site-scoped Google News feeds the configured
  // outlet name wins; otherwise use the RSS <source> tag, the title suffix,
  // or the publisher derived from the URL — never a bare "Google News" label.
  const sourceName =
    target.aggregator === true
      ? target.publisher ??
        item.sourceTitle ??
        publisherFromGoogleTitle(item.title) ??
        (isGoogleNewsUrl(url) ? null : publisherFromUrl(url)) ??
        target.name
      : target.name;

  const normalized = normalizeUrl(url);
  if (!normalized) return null;

  const title = target.aggregator === true ? cleanGoogleTitle(item.title) : item.title;
  const rawSummary = stripHtml(item.contentSnippet ?? item.content ?? "");
  const summary = rawSummary ? truncateWords(rawSummary, 60) : null;
  const haystack = `${title} ${rawSummary} ${normalized}`;

  // Strict classifier: title + summary only, never the URL.
  const verdict = assessRelevance(title, rawSummary);
  if (!verdict.relevant) return null;

  const published = item.isoDate ?? item.pubDate;
  if (!published) return null;
  const publishedAt = new Date(published);
  if (Number.isNaN(publishedAt.getTime())) return null;
  const ageDays = (Date.now() - publishedAt.getTime()) / 86400000;
  if (ageDays > MAX_AGE_DAYS) return null;

  const language: Lang =
    target.aggregator === true ? detectLanguage(haystack) : target.language;

  return {
    title: truncateWords(title, 60),
    url: normalized,
    source_name: sourceName,
    source_type: target.type,
    language,
    published_at: publishedAt.toISOString(),
    summary,
    image_url: item.imageUrl ?? null,
    state: detectState(haystack),
    incident_type: detectIncidentType(haystack),
  };
}

/**
 * Run a full scrape pass: every active source (DB + builtin fallback) plus the
 * Google News aggregator queries. Fault-tolerant: a failing source is logged
 * and skipped, never crashes the batch.
 */
export async function runScrape(
  supabase: SupabaseClient,
  opts: { triggeredBy?: string } = {}
): Promise<ScrapeResult> {
  const triggeredBy = opts.triggeredBy ?? "cron";
  const startedAt = new Date();
  const t0 = Date.now();

  const dbSources = await loadFeedTargets(supabase);
  // Generic Google News queries first: they are the most productive, so a
  // time-budget cutoff still leaves the richest coverage scraped.
  const targets: FeedTarget[] = [...googleNewsTargets(), ...dbSources];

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
          const c = await candidateFromItem(item, target);
          if (c) {
            candidates.push(c);
            entry.accepted += 1;
          } else {
            filtered += 1;
          }
        } catch {
          filtered += 1;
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

  // Dedupe within the batch by normalized URL (first wins).
  const seen = new Set<string>();
  const unique = candidates.filter((c) => {
    if (seen.has(c.url)) return false;
    seen.add(c.url);
    return true;
  });

  // ── Title-based dedup ──────────────────────────────────────────────────────
  // Google News gives the same story distinct wrapper URLs across queries, so
  // also skip items whose normalized headline matches an existing article from
  // the same source (last 14 days), the current batch, or a >90% similar
  // headline published within 48h.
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
  const titleDeduped = deduped;

  // Resolve Google News wrapper URLs to the direct publisher article URL so
  // visitors never hit Google's "automated queries" block. Paced and
  // budget-guarded; then deduplicate again by the resolved canonical URL.
  const RESOLVE_BUDGET_MS = 40000;
  await mapPool(titleDeduped, 8, async (c) => {
    if (!isGoogleNewsUrl(c.url)) return;
    if (Date.now() - t0 > RESOLVE_BUDGET_MS) return; // leave wrapper URL; backfill later
    try {
      const resolved = await resolveArticleUrl(c.url);
      if (resolved && resolved !== c.url) c.url = normalizeUrl(resolved) ?? resolved;
    } catch {
      /* keep wrapper URL */
    }
  });
  const seenResolved = new Set<string>();
  const finalList = titleDeduped.filter((c) => {
    if (seenResolved.has(c.url)) return false;
    seenResolved.add(c.url);
    return true;
  });

  // Thumbnails come straight from the RSS XML (media:content / media:thumbnail
  // / enclosure / first <img>) — no per-article page fetches during cron runs.

  let added = 0;
  const duplicates =
    Math.max(0, candidates.length - unique.length) +
    titleDupes +
    (titleDeduped.length - finalList.length);
  for (let i = 0; i < finalList.length; i += INSERT_CHUNK) {
    const slice = finalList.slice(i, i + INSERT_CHUNK);
    const withImage = slice.map(
      (c): ArticleInsert => ({ ...c, is_featured: false, is_hidden: false })
    );
    let { data, error } = await supabase
      .from("articles")
      .upsert(withImage, { onConflict: "url", ignoreDuplicates: true })
      .select("id");
    if (
      error &&
      (error.code === "42703" ||
        error.code === "PGRST204" ||
        /image_url/.test(error.message ?? ""))
    ) {
      // image_url column not migrated yet — retry without it (graceful fallback)
      const withoutImage = withImage.map(({ image_url, ...rest }) => rest);
      const retry = await supabase
        .from("articles")
        .upsert(withoutImage, { onConflict: "url", ignoreDuplicates: true })
        .select("id");
      data = retry.data;
      error = retry.error;
    }
    if (error) {
      errors.push(`insert chunk ${i}: ${error.message}`);
    } else {
      added += data?.length ?? 0;
    }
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
