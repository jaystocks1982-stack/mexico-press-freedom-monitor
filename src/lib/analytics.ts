import { MEXICAN_STATES } from "./scraper/tags";
import type { Article, IncidentType } from "./types";

/**
 * Analytics aggregation layer — pure functions over Article[] so they are
 * unit-testable; /analytics, /api/analytics/export and the per-chart
 * cross-filters all share them.
 */

export type RangeKey = "7d" | "30d" | "90d" | "all";
export type LangKey = "all" | "en" | "es";
export type Granularity = "daily" | "weekly" | "monthly";

export const NATIONAL_LABEL = "National / Federal";

export const ALL_CATEGORIES = "all" as const;
export type CategoryFilter = IncidentType | typeof ALL_CATEGORIES;

export interface FilterOpts {
  range: RangeKey;
  lang: LangKey;
  year?: string; // "2026"
  month?: string; // "2026-02"
  category?: CategoryFilter;
  state?: string;
}

/**
 * Map a vector-map location label (@svg-maps/mexico) to our canonical state
 * name. "Mexico City" → CDMX, "México" → Estado de México, others by name.
 */
export function mapVectorNameToState(vectorName: string): string {
  const t = vectorName.trim();
  if (t === "Mexico City" || t === "Ciudad de México") return "CDMX";
  if (t === "México" || t === "Mexico") return "Estado de México";
  const canonical = MEXICAN_STATES.find((s) => s.name === t);
  if (canonical) return canonical.name;
  return normalizeStateName(t);
}

/** Canonical state name from any stored variant (CDMX/Ciudad de México, Edomex/…, null…). */
export function normalizeStateName(raw: string | null | undefined): string {
  if (!raw) return NATIONAL_LABEL;
  const t = raw.trim().toLowerCase();
  if (!t || t === "nacional" || t === "national" || t === "federal") return NATIONAL_LABEL;
  for (const s of MEXICAN_STATES) {
    if (s.aliases.some((a) => a === t)) return s.name;
  }
  const canonical = MEXICAN_STATES.find((s) => s.name.toLowerCase() === t);
  return canonical ? canonical.name : raw.trim();
}

const DAY = 86400000;

/** Filter articles by range/year/month/language/category/state. */
export function filterArticles(articles: Article[], opts: FilterOpts): Article[] {
  const days = opts.range === "7d" ? 7 : opts.range === "30d" ? 30 : opts.range === "90d" ? 90 : null;
  const since = days ? Date.now() - days * DAY : null;
  return articles.filter((a) => {
    const t = new Date(a.published_at).getTime();
    if (Number.isNaN(t)) return false;
    if (since && t < since) return false;
    if (opts.lang !== "all" && a.language !== opts.lang) return false;
    if (opts.year && !a.published_at.startsWith(opts.year)) return false;
    if (opts.month && !a.published_at.startsWith(opts.month)) return false;
    if (opts.category && opts.category !== ALL_CATEGORIES && (a.incident_type ?? "general") !== opts.category) return false;
    if (opts.state && normalizeStateName(a.state) !== opts.state) return false;
    return true;
  });
}

export interface Kpis {
  total: number;
  outlets: number;
  topState: { name: string; count: number } | null;
  nationalCount: number;
  topIncident: { key: IncidentType; count: number } | null;
}

export interface TimelinePoint {
  label: string;
  count: number;
}

export interface CategorySlice {
  key: IncidentType;
  count: number;
  pct: number;
}

export interface RankedItem {
  name: string;
  count: number;
  pct: number;
}

export interface AnalyticsResult {
  kpis: Kpis;
  timeline: TimelinePoint[];
  byCategory: CategorySlice[];
  byState: RankedItem[];
  topOutlets: RankedItem[];
}

function bucketStart(d: Date, granularity: Granularity): Date {
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth();
  const day = d.getUTCDate();
  if (granularity === "monthly") return new Date(Date.UTC(y, m, 1));
  if (granularity === "weekly") {
    const x = new Date(Date.UTC(y, m, day));
    const dow = (x.getUTCDay() + 6) % 7;
    return new Date(x.getTime() - dow * DAY);
  }
  return new Date(Date.UTC(y, m, day));
}

function fmtBucket(d: Date, granularity: Granularity): string {
  if (granularity === "monthly") return d.toISOString().slice(0, 7); // YYYY-MM
  return d.toISOString().slice(5, 10); // MM-DD
}

/**
 * Build the coverage timeline. Granularity: daily / weekly / monthly.
 * When `stacked` is true (and category is "all"), each point carries one key
 * per incident category for a stacked area chart.
 */
export function buildTimeline(
  articles: Article[],
  granularity: Granularity,
  category: CategoryFilter = ALL_CATEGORIES,
  stacked = false
): Array<TimelinePoint & Record<string, number | string>> {
  const buckets = new Map<number, { total: number; byCat: Map<IncidentType, number> }>();
  for (const a of articles) {
    if (category !== ALL_CATEGORIES && (a.incident_type ?? "general") !== category) continue;
    const d = new Date(a.published_at);
    if (Number.isNaN(d.getTime())) continue;
    const b = bucketStart(d, granularity).getTime();
    const cur = buckets.get(b) ?? { total: 0, byCat: new Map() };
    cur.total += 1;
    const cat = (a.incident_type ?? "general") as IncidentType;
    cur.byCat.set(cat, (cur.byCat.get(cat) ?? 0) + 1);
    buckets.set(b, cur);
  }
  return [...buckets.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([t, v]) => {
      const point: TimelinePoint & Record<string, number | string> = {
        label: fmtBucket(new Date(t), granularity),
        count: v.total,
      };
      if (stacked) {
        for (const [cat, n] of v.byCat) point[cat] = n;
      }
      return point;
    });
}

/** Category breakdown (optionally for one state). */
export function categoryBreakdown(articles: Article[], state?: string): CategorySlice[] {
  const counts = new Map<IncidentType, number>();
  let total = 0;
  for (const a of articles) {
    if (state && normalizeStateName(a.state) !== state) continue;
    total += 1;
    const cat = (a.incident_type ?? "general") as IncidentType;
    counts.set(cat, (counts.get(cat) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([key, count]) => ({ key, count, pct: total ? Math.round((count / total) * 1000) / 10 : 0 }))
    .sort((a, b) => b.count - a.count);
}

/** State distribution (optionally category-filtered) — all 32 states + National. */
export function stateDistribution(articles: Article[], category: CategoryFilter = ALL_CATEGORIES): RankedItem[] {
  const counts = new Map<string, number>();
  let total = 0;
  for (const a of articles) {
    if (category !== ALL_CATEGORIES && (a.incident_type ?? "general") !== category) continue;
    total += 1;
    const st = normalizeStateName(a.state);
    counts.set(st, (counts.get(st) ?? 0) + 1);
  }
  const allStates = [...MEXICAN_STATES.map((s) => s.name), NATIONAL_LABEL];
  return allStates
    .map((name) => {
      const count = counts.get(name) ?? 0;
      return { name, count, pct: total ? Math.round((count / total) * 1000) / 10 : 0 };
    })
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

/** Top-N ranked list (outlets or states) with optional category filter. */
export function topRanked(
  articles: Article[],
  key: "source_name" | "state",
  n: number,
  category: CategoryFilter = ALL_CATEGORIES
): RankedItem[] {
  const counts = new Map<string, number>();
  let total = 0;
  for (const a of articles) {
    if (category !== ALL_CATEGORIES && (a.incident_type ?? "general") !== category) continue;
    total += 1;
    const name = key === "state" ? normalizeStateName(a.state) : a.source_name;
    if (!name) continue;
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([name, count]) => ({ name, count, pct: total ? Math.round((count / total) * 1000) / 10 : 0 }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
    .slice(0, n);
}

/** Full aggregate for the global KPI cards + default charts. */
export function aggregateAnalytics(articles: Article[], range: RangeKey, granularity: Granularity = "daily"): AnalyticsResult {
  const total = articles.length;
  const weekly = range === "90d" || range === "all";
  const outletSet = new Set<string>();
  for (const a of articles) if (a.source_name) outletSet.add(a.source_name);

  const byState = stateDistribution(articles);
  const nationalCount = byState.find((s) => s.name === NATIONAL_LABEL)?.count ?? 0;
  const specific = byState.filter((s) => s.name !== NATIONAL_LABEL && s.count > 0);
  const topState = specific.length > 0 ? specific[0] : null;

  const byCategory = categoryBreakdown(articles);
  const topIncident = byCategory.length > 0 ? { key: byCategory[0].key, count: byCategory[0].count } : null;

  return {
    kpis: {
      total,
      outlets: outletSet.size,
      topState: topState ? { name: topState.name, count: topState.count } : null,
      nationalCount,
      topIncident,
    },
    timeline: buildTimeline(articles, weekly ? "weekly" : granularity),
    byCategory,
    byState,
    topOutlets: topRanked(articles, "source_name", 10),
  };
}

export interface BubblePoint {
  label: string;
  x: number; // total articles in the group
  y: number; // distinct outlets (byState) or distinct states (byOutlet)
  z: number; // bubble size: severe violence (killing + violence_attack)
  dominantCategory: IncidentType;
  total: number;
}

const SEVERE: IncidentType[] = ["killing", "violence_attack"];

/**
 * Multi-dimensional bubble chart data.
 *  - mode "state":  x = total articles per state, y = distinct outlets covering
 *    it, z = severe-violence count, fill = dominant category.
 *  - mode "outlet": x = total articles per outlet (top 25), y = distinct states
 *    covered, z = severe-violence count, fill = dominant category.
 * When a single non-severe category filter is active, z falls back to the
 * total (so the bubble still reflects volume under that lens).
 */
export function computeBubbleData(
  articles: Article[],
  mode: "state" | "outlet",
  includeNational = false,
  category: CategoryFilter = ALL_CATEGORIES
): BubblePoint[] {
  const groups = new Map<string, { total: number; severe: number; cats: Map<IncidentType, number>; others: Set<string> }>();
  for (const a of articles) {
    if (category !== ALL_CATEGORIES && (a.incident_type ?? "general") !== category) continue;
    const label =
      mode === "state" ? normalizeStateName(a.state) : a.source_name ?? "—";
    if (mode === "state" && label === NATIONAL_LABEL && !includeNational) continue;
    const g = groups.get(label) ?? { total: 0, severe: 0, cats: new Map(), others: new Set() };
    g.total += 1;
    const cat = (a.incident_type ?? "general") as IncidentType;
    if (SEVERE.includes(cat)) g.severe += 1;
    g.cats.set(cat, (g.cats.get(cat) ?? 0) + 1);
    const other = mode === "state" ? a.source_name : normalizeStateName(a.state);
    if (other) g.others.add(other);
    groups.set(label, g);
  }
  const fallbackZ = category !== ALL_CATEGORIES && !SEVERE.includes(category as IncidentType);
  const points: BubblePoint[] = [...groups.entries()].map(([label, g]) => {
    let dominant: IncidentType = "general";
    let best = -1;
    for (const [cat, n] of g.cats) {
      if (n > best || (n === best && cat < dominant)) {
        best = n;
        dominant = cat;
      }
    }
    return {
      label,
      x: g.total,
      y: g.others.size,
      z: fallbackZ ? g.total : g.severe,
      dominantCategory: dominant,
      total: g.total,
    };
  });
  points.sort((a, b) => b.x - a.x || b.z - b.z);
  return mode === "outlet" ? points.slice(0, 25) : points;
}

/** Distinct years / months present in the dataset, for the toolbar selectors. */
export function yearMonthOptions(articles: Article[]): { years: string[]; months: string[] } {
  const years = new Set<string>();
  const months = new Set<string>();
  for (const a of articles) {
    const d = new Date(a.published_at);
    if (Number.isNaN(d.getTime())) continue;
    years.add(String(d.getUTCFullYear()));
    months.add(d.toISOString().slice(0, 7));
  }
  return {
    years: [...years].sort((a, b) => b.localeCompare(a)),
    months: [...months].sort((a, b) => b.localeCompare(a)),
  };
}
