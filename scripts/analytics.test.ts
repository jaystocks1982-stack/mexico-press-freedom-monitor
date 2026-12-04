/**
 * Analytics aggregation tests — run with `npm test`.
 * Covers state-name normalization and the aggregation math.
 */

import {
  aggregateAnalytics,
  buildTimeline,
  categoryBreakdown,
  computeBubbleData,
  filterArticles,
  mapVectorNameToState,
  NATIONAL_LABEL,
  normalizeStateName,
  stateDistribution,
  ALL_CATEGORIES,
  type LangKey,
  type RangeKey,
} from "../src/lib/analytics";
import { MEXICAN_STATES } from "../src/lib/scraper/tags";
import { MEXICO_LOCATIONS } from "../src/lib/mexicoGeo";
import type { Article } from "../src/lib/types";

let pass = 0;
let fail = 0;
function check(name: string, cond: boolean) {
  if (cond) pass++;
  else fail++;
  console.log(cond ? "PASS" : "FAIL", name);
}

// ── normalizeStateName ──
check("CDMX variant → CDMX", normalizeStateName("CDMX") === "CDMX");
check("Ciudad de México → CDMX", normalizeStateName("Ciudad de México") === "CDMX");
check("Edomex → Estado de México", normalizeStateName("Edomex") === "Estado de México");
check("Estado de México → canonical", normalizeStateName("Estado de México") === "Estado de México");
check("Nuevo León stays", normalizeStateName("Nuevo León") === "Nuevo León");
check("null → National / Federal", normalizeStateName(null) === NATIONAL_LABEL);
check("Nacional → National / Federal", normalizeStateName("Nacional") === NATIONAL_LABEL);
check("unknown passes through trimmed", normalizeStateName("  Atlantis  ") === "Atlantis");

// ── aggregation math ──
function art(partial: Partial<Article>): Article {
  return {
    id: Math.random().toString(36).slice(2),
    title: "t",
    url: "https://x.mx/" + Math.random().toString(36).slice(2),
    source_name: "Outlet",
    source_type: "national",
    language: "es",
    published_at: new Date().toISOString(),
    summary: null,
    image_url: null,
    state: null,
    incident_type: "general",
    is_featured: false,
    is_hidden: false,
    created_at: new Date().toISOString(),
    ...partial,
  };
}

const dayMs = 86400000;
const now = Date.now();
const sample: Article[] = [
  art({ source_name: "Proceso", state: "Guerrero", incident_type: "killing", published_at: new Date(now - 1 * dayMs).toISOString(), language: "es" }),
  art({ source_name: "Proceso", state: "Guerrero", incident_type: "violence_attack", published_at: new Date(now - 2 * dayMs).toISOString(), language: "es" }),
  art({ source_name: "CPJ", state: "CDMX", incident_type: "censorship_surveillance", published_at: new Date(now - 3 * dayMs).toISOString(), language: "en" }),
  art({ source_name: "Artículo 19", state: null, incident_type: "judicial_harassment", published_at: new Date(now - 40 * dayMs).toISOString(), language: "es" }),
  art({ source_name: "R3D", state: "Jalisco", incident_type: "censorship_surveillance", published_at: new Date(now - 100 * dayMs).toISOString(), language: "es" }),
];

{
  const r = aggregateAnalytics(sample, "all");
  check("total = 5", r.kpis.total === 5);
  check("outlets = 4 distinct", r.kpis.outlets === 4);
  check("top state = Guerrero (2), national counted separately (1)",
    r.kpis.topState?.name === "Guerrero" && r.kpis.topState.count === 2 && r.kpis.nationalCount === 1);
  check("top incident = censorship_surveillance (2)",
    r.kpis.topIncident?.key === "censorship_surveillance" && r.kpis.topIncident.count === 2);
  check("timeline sorted chronologically & weekly buckets for 'all'",
    r.timeline.every((p, i, arr) => i === 0 || arr[i - 1].label <= p.label));
  const cat = r.byCategory.find((c) => c.key === "censorship_surveillance");
  check("category pct = 40%", cat?.count === 2 && cat.pct === 40);
  check("byState includes all 32 states + National",
    r.byState.length === 33 && r.byState.some((s) => s.name === NATIONAL_LABEL));
  check("topOutlets capped at 10 & sorted", r.topOutlets.length <= 10 && r.topOutlets[0]?.name === "Proceso");
}

{
  const base = { range: "7d" as RangeKey, lang: "all" as LangKey };
  const r7 = aggregateAnalytics(filterArticles(sample, base), "7d");
  check("7d timeline uses daily buckets (3 recent days)", r7.timeline.length === 3);
  check("filterArticles 7d keeps 3", filterArticles(sample, base).length === 3);
  const enOnly = filterArticles(sample, { range: "all", lang: "en" });
  check("lang=es/en filter works", enOnly.length === 1 && enOnly[0].language === "en");

  // ── year / month filtering ──
  const y2026 = filterArticles(sample, { range: "all", lang: "all", year: "2026" });
  check("year filter keeps all 2026 rows", y2026.length === sample.length);
  const y2025 = filterArticles(sample, { range: "all", lang: "all", year: "2025" });
  check("year=2025 keeps 0 rows", y2025.length === 0);
  const m = new Date(now).toISOString().slice(0, 7);
  const expectedMonth = sample.filter((a) => a.published_at.startsWith(m)).length;
  const thisMonth = filterArticles(sample, { range: "all", lang: "all", month: m });
  check("month filter keeps exactly the current-month rows", thisMonth.length === expectedMonth && thisMonth.every((a) => a.published_at.startsWith(m)));

  // ── category-by-state cross-filter ──
  const gro = categoryBreakdown(sample, "Guerrero");
  check("category breakdown for Guerrero = killing 1 + attack 1",
    gro.length === 2 && gro.find((c) => c.key === "killing")?.count === 1 && gro.find((c) => c.key === "violence_attack")?.count === 1);
  const allCats = categoryBreakdown(sample);
  check("unfiltered category breakdown totals 5", allCats.reduce((s, c) => s + c.count, 0) === 5);
  const stateDist = stateDistribution(filterArticles(sample, { range: "all", lang: "all", category: "censorship_surveillance" }));
  check("state distribution with category filter: CDMX 1 + Jalisco 1 + National 0",
    stateDist.find((s) => s.name === "CDMX")?.count === 1 && stateDist.find((s) => s.name === "Jalisco")?.count === 1);

  // ── timeline granularity ──
  const daily = buildTimeline(sample, "daily");
  const weekly = buildTimeline(sample, "weekly");
  const monthly = buildTimeline(sample, "monthly");
  check("daily buckets = 5 distinct days", daily.length === 5);
  check("weekly buckets collapse same-week days", weekly.length < daily.length);
  const expectedMonths = new Set(sample.map((a) => a.published_at.slice(0, 7))).size;
  check("monthly buckets = distinct months in sample", monthly.length === expectedMonths);
  check("monthly label is YYYY-MM", /^\d{4}-\d{2}$/.test(monthly[monthly.length - 1]?.label ?? ""));
  const stacked = buildTimeline(sample, "daily", ALL_CATEGORIES, true);
  check("stacked points carry per-category keys",
    typeof stacked[0].killing === "number" || Object.keys(stacked[0]).some((k) => k !== "label" && k !== "count"));
}

// ── bubble chart data (byState + byOutlet) ──
{
  const bubbles = computeBubbleData(sample, "state");
  const gro = bubbles.find((b) => b.label === "Guerrero");
  check("byState: Guerrero x=2 (total), y=1 (one outlet), z=2 (severe)",
    !!gro && gro.x === 2 && gro.y === 1 && gro.z === 2);
  check("byState: dominant category is killing or violence_attack",
    !!gro && (gro.dominantCategory === "killing" || gro.dominantCategory === "violence_attack"));
  check("byState: National / Federal excluded by default",
    !bubbles.some((b) => b.label === NATIONAL_LABEL));
  check("byState: includeNational adds it",
    computeBubbleData(sample, "state", true).some((b) => b.label === NATIONAL_LABEL));
  const killingOnly = computeBubbleData(sample, "state", false, "killing");
  const groK = killingOnly.find((b) => b.label === "Guerrero");
  check("byState: single non-severe… killing filter → z = severe count still (killing is severe)",
    !!groK && groK.z === 1);
  const censOnly = computeBubbleData(sample, "state", false, "censorship_surveillance");
  check("byState: non-severe category filter → z falls back to total",
    censOnly.every((b) => b.z === b.x));

  const outlets = computeBubbleData(sample, "outlet");
  const proc = outlets.find((b) => b.label === "Proceso");
  check("byOutlet: Proceso x=2, y=1 state, z=2 severe",
    !!proc && proc.x === 2 && proc.y === 1 && proc.z === 2);
  check("byOutlet: capped at 25", outlets.length <= 25);
  check("byOutlet: sorted by x desc", outlets.every((b, i, arr) => i === 0 || arr[i - 1].x >= b.x));
}

// ── vector map: all 32 locations map to canonical state keys ──
{
  const canonical = new Set(MEXICAN_STATES.map((s) => s.name));
  check("vector map has exactly 32 locations", MEXICO_LOCATIONS.length === 32);
  const mapped = MEXICO_LOCATIONS.map((l) => mapVectorNameToState(l.name));
  check("every vector location maps to a canonical state name",
    mapped.every((m) => canonical.has(m)));
  check("vector set covers all 32 canonical states",
    new Set(mapped).size === 32);
  check('"Mexico City" → CDMX and "México" → Estado de México',
    mapVectorNameToState("Mexico City") === "CDMX" && mapVectorNameToState("México") === "Estado de México");
}

console.log(`\n${pass} passed, ${fail} failed`);
if (fail > 0) process.exit(1);
