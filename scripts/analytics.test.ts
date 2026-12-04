/**
 * Analytics aggregation tests — run with `npm test`.
 * Covers state-name normalization and the aggregation math.
 */

import {
  aggregateAnalytics,
  filterArticles,
  mapVectorNameToState,
  NATIONAL_LABEL,
  normalizeStateName,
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
  const r7 = aggregateAnalytics(filterArticles(sample, "7d" as RangeKey, "all" as LangKey), "7d");
  check("7d timeline uses daily buckets (3 recent days)", r7.timeline.length === 3);
  const filtered = filterArticles(sample, "7d" as RangeKey, "all" as LangKey);
  check("filterArticles 7d keeps 3", filtered.length === 3);
  const enOnly = filterArticles(sample, "all", "en");
  check("lang=es/en filter works", enOnly.length === 1 && enOnly[0].language === "en");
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
