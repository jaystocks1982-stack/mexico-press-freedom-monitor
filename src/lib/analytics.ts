import { MEXICAN_STATES } from "./scraper/tags";
import type { Article, IncidentType } from "./types";

/**
 * Analytics aggregation layer — pure functions over Article[] so they are
 * unit-testable; the /analytics page and /api/analytics/export feed them
 * with filtered rows from Supabase.
 */

export type RangeKey = "7d" | "30d" | "90d" | "all";
export type LangKey = "all" | "en" | "es";

export const NATIONAL_LABEL = "National / Federal";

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
  // already canonical?
  const canonical = MEXICAN_STATES.find((s) => s.name.toLowerCase() === t);
  return canonical ? canonical.name : raw.trim();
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

const DAY = 86400000;

function bucketStart(d: Date, weekly: boolean): Date {
  const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  if (weekly) {
    // Monday of the week
    const dow = (x.getUTCDay() + 6) % 7;
    return new Date(x.getTime() - dow * DAY);
  }
  return x;
}

function fmtDay(d: Date): string {
  return d.toISOString().slice(5, 10); // MM-DD
}

/**
 * Aggregate articles into KPIs, timeline, category/state/outlet rankings.
 * `range` controls the timeline granularity (daily for 7d/30d, weekly for 90d/all).
 */
export function aggregateAnalytics(articles: Article[], range: RangeKey): AnalyticsResult {
  const total = articles.length;
  const weekly = range === "90d" || range === "all";

  // KPIs
  const outletSet = new Set<string>();
  const stateCounts = new Map<string, number>();
  const incidentCounts = new Map<IncidentType, number>();
  for (const a of articles) {
    if (a.source_name) outletSet.add(a.source_name);
    const st = normalizeStateName(a.state);
    stateCounts.set(st, (stateCounts.get(st) ?? 0) + 1);
    const inc = (a.incident_type ?? "general") as IncidentType;
    incidentCounts.set(inc, (incidentCounts.get(inc) ?? 0) + 1);
  }
  let nationalCount = stateCounts.get(NATIONAL_LABEL) ?? 0;
  const specificStates = [...stateCounts.entries()].filter(([n]) => n !== NATIONAL_LABEL);
  const topState =
    specificStates.length > 0
      ? specificStates.reduce((a, b) => (b[1] > a[1] ? b : a))
      : null;
  const topIncident =
    incidentCounts.size > 0
      ? [...incidentCounts.entries()].reduce((a, b) => (b[1] > a[1] ? b : a))
      : null;
  const kpis: Kpis = {
    total,
    outlets: outletSet.size,
    topState: topState ? { name: topState[0], count: topState[1] } : null,
    nationalCount,
    topIncident: topIncident ? { key: topIncident[0], count: topIncident[1] } : null,
  };

  // Timeline (chronological buckets)
  const bucketCounts = new Map<number, number>();
  for (const a of articles) {
    const d = new Date(a.published_at);
    if (Number.isNaN(d.getTime())) continue;
    const b = bucketStart(d, weekly).getTime();
    bucketCounts.set(b, (bucketCounts.get(b) ?? 0) + 1);
  }
  const timeline: TimelinePoint[] = [...bucketCounts.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([t, count]) => ({ label: fmtDay(new Date(t)), count }));

  // Category breakdown with pct
  const byCategory: CategorySlice[] = [...incidentCounts.entries()]
    .map(([key, count]) => ({ key, count, pct: total ? Math.round((count / total) * 1000) / 10 : 0 }))
    .sort((a, b) => b.count - a.count);

  // State distribution (all 32 states + National, zero-filled, ranked)
  const allStates = [...MEXICAN_STATES.map((s) => s.name), NATIONAL_LABEL];
  const byState: RankedItem[] = allStates
    .map((name) => {
      const count = stateCounts.get(name) ?? 0;
      return { name, count, pct: total ? Math.round((count / total) * 1000) / 10 : 0 };
    })
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));

  // Top 10 outlets
  const outletCounts = new Map<string, number>();
  for (const a of articles) {
    if (!a.source_name) continue;
    outletCounts.set(a.source_name, (outletCounts.get(a.source_name) ?? 0) + 1);
  }
  const topOutlets: RankedItem[] = [...outletCounts.entries()]
    .map(([name, count]) => ({ name, count, pct: total ? Math.round((count / total) * 1000) / 10 : 0 }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
    .slice(0, 10);

  return { kpis, timeline, byCategory, byState, topOutlets };
}

/** Filter articles by range + language (shared by page and CSV export). */
export function filterArticles(
  articles: Article[],
  range: RangeKey,
  lang: LangKey
): Article[] {
  const days = range === "7d" ? 7 : range === "30d" ? 30 : range === "90d" ? 90 : null;
  const since = days ? Date.now() - days * DAY : null;
  return articles.filter((a) => {
    if (since && new Date(a.published_at).getTime() < since) return false;
    if (lang !== "all" && a.language !== lang) return false;
    return true;
  });
}
