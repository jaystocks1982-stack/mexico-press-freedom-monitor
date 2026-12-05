"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { Download, Loader2 } from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from "recharts";
import { useRouter } from "next/navigation";

import {
  ALL_CATEGORIES,
  buildTimeline,
  computeBubbleData,
  categoryBreakdown,
  filterArticles,
  stateDistribution,
  topRanked,
  type AnalyticsResult,
  type CategoryFilter,
  type Granularity,
  type LangKey,
  type RangeKey,
} from "@/lib/analytics";
import type { Article, IncidentType } from "@/lib/types";
import { useLang } from "./providers";
import { MexicoMap } from "./mexico-map";
import { ChartCard } from "./chart-card";
import { downloadChartsZip } from "@/lib/chart-export";

const CATEGORY_COLORS: Record<IncidentType, string> = {
  killing: "#b91c1c",
  violence_attack: "#d97742",
  judicial_harassment: "#64748b",
  censorship_surveillance: "#8b5cf6",
  policy_protection: "#059669",
  general: "#9ca3af",
};
const CATEGORIES: CategoryFilter[] = [
  ALL_CATEGORIES,
  "killing",
  "violence_attack",
  "judicial_harassment",
  "censorship_surveillance",
  "policy_protection",
  "general",
];

const RANGES: RangeKey[] = ["7d", "30d", "90d", "all"];
const LANGS: LangKey[] = ["all", "en", "es"];

function useDark(): boolean {
  const [dark, setDark] = useState(false);
  useEffect(() => {
    const el = document.documentElement;
    setDark(el.classList.contains("dark"));
    const mo = new MutationObserver(() => setDark(el.classList.contains("dark")));
    mo.observe(el, { attributes: true, attributeFilter: ["class"] });
    return () => mo.disconnect();
  }, []);
  return dark;
}

/** Custom glass tooltip, dark/light aware. */
function ChartTip({ active, payload, label, dark, labelText }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div
      className="rounded-lg border px-3 py-2 text-xs shadow-lg backdrop-blur"
      style={{
        background: dark ? "rgba(22,24,29,0.92)" : "rgba(255,255,255,0.94)",
        borderColor: dark ? "#2c313b" : "#e5e7eb",
      }}
    >
      {label != null && <p className="mb-1 font-semibold tabular-nums">{labelText ?? label}</p>}
      {payload.map((p: any) => (
        <p key={String(p.dataKey ?? p.name)} className="flex items-center gap-1.5 tabular-nums">
          <span
            className="h-2 w-2 rounded-full"
            style={{ background: p.color ?? p.payload?.fill ?? "#b91c1c" }}
          />
          <span className="text-neutral-500 dark:text-neutral-400">{p.name}:</span>
          <span className="font-semibold">{p.value}</span>
          {typeof p.payload?.pct === "number" && (
            <span className="text-neutral-400">({p.payload.pct}%)</span>
          )}
        </p>
      ))}
    </div>
  );
}

const selectCls =
  "input !w-auto !px-2 !py-1 text-[11px]" + " "; // compact header selects
const pillCls = (active: boolean) =>
  `px-2.5 py-1 text-[11px] font-semibold rounded-md border transition-colors tabular-nums ${
    active
      ? "border-ink bg-ink text-paper dark:border-neutral-200 dark:bg-neutral-200 dark:text-charcoal"
      : "border-neutral-300 text-neutral-500 hover:bg-neutral-100 dark:border-neutral-700 dark:text-neutral-400 dark:hover:bg-neutral-800"
  }`;

export function AnalyticsDashboard({
  analytics,
  articles,
  allArticles,
  range,
  lang,
  category,
  year,
  month,
  years,
  months,
}: {
  analytics: AnalyticsResult;
  articles: Article[]; // globally filtered
  allArticles: Article[];
  range: RangeKey;
  lang: LangKey;
  category: CategoryFilter;
  year: string;
  month: string;
  years: string[];
  months: string[];
}) {
  const { lang: uiLang, dict } = useLang();
  const a = dict.analytics;
  const dark = useDark();
  const axisColor = dark ? "#9aa1ad" : "#6b7280";
  const gridColor = dark ? "#262a33" : "#eceef1";
  const cardRefs = useRef(new Map<string, HTMLElement>());

  const params = new URLSearchParams();
  params.set("range", range);
  params.set("lang", lang);
  if (category !== ALL_CATEGORIES) params.set("category", category);
  if (year) params.set("year", year);
  if (month) params.set("month", month);
  const qs = params.toString();
  const filterSummary = `${range}${year ? ` · ${year}` : ""}${month ? ` · ${month}` : ""} · ${lang.toUpperCase()}${category !== ALL_CATEGORIES ? ` · ${dict.incidents[category as IncidentType]}` : ""}`;
  const credit = `Mexico Press Monitor · www.mexicopressmonitor.org · ${filterSummary}`;

  const href = (patch: Record<string, string>) => {
    const p = new URLSearchParams(qs);
    for (const [k, v] of Object.entries(patch)) {
      if (v) p.set(k, v);
      else p.delete(k);
    }
    return `/analytics?${p.toString()}`;
  };

  const downloadAll = async () => {
    const names: Record<string, string> = {
      map: `mpm-mexico-map-${category}-${year || range}.png`,
      bubble: `mpm-bubble-${bubbleMode}-${bubbleCat}-${bubblePeriod}-${range}.png`,
      timeline: `mpm-timeline-${range}.png`,
      category: `mpm-category-${range}.png`,
      states: `mpm-top-states-${range}.png`,
      outlets: `mpm-top-outlets-${range}.png`,
    };
    const captures = Object.entries(names)
      .map(([k, filename]) => ({ filename, el: cardRefs.current.get(k) }))
      .filter((c): c is { filename: string; el: HTMLElement } => !!c.el);
    if (captures.length === 0) return;
    const readme = [
      "Mexico Press Freedom Monitor — chart bundle",
      `Generated: ${new Date().toISOString()}`,
      `Active filters: ${filterSummary}`,
      "Source: aggregated public articles table (Supabase) — www.mexicopressmonitor.org",
      "© 2026 Jan-Albert Hootsen. Aggregated index data is free and open to the public;",
      "linked articles remain the copyright of their respective publishers.",
      "",
    ].join("\n");
    await downloadChartsZip(
      captures,
      readme,
      `mexico-press-monitor-charts-${new Date().toISOString().slice(0, 10)}.zip`
    );
  };

  const register = (key: string) => (el: HTMLElement | null) => {
    if (el) cardRefs.current.set(key, el);
    else cardRefs.current.delete(key);
  };

  // ── per-chart local controls state ──
  const [mapCat, setMapCat] = useState<CategoryFilter>(ALL_CATEGORIES);
  const [mapPeriod, setMapPeriod] = useState<string>("global"); // global | YYYY | YYYY-MM
  const [tlGran, setTlGran] = useState<Granularity>("daily");
  const [tlCat, setTlCat] = useState<CategoryFilter>(ALL_CATEGORIES);
  const [catState, setCatState] = useState<string>("all");
  const [catPeriod, setCatPeriod] = useState<string>("global");
  const [topCat, setTopCat] = useState<CategoryFilter>(ALL_CATEGORIES);
  const [topN, setTopN] = useState<10 | 15>(10);

  const periodOpts = useMemo(
    () => ["global", ...years, ...months],
    [years, months]
  );
  const resolvePeriod = (sel: string) =>
    sel === "global"
      ? { range, year, month }
      : sel.length === 7
        ? { range: "all" as RangeKey, year: sel.slice(0, 4), month: sel }
        : { range: "all" as RangeKey, year: sel, month: "" };

  const mapArticles = useMemo(
    () => filterArticles(allArticles, { ...resolvePeriod(mapPeriod), lang, category: mapCat }),
    [allArticles, mapPeriod, lang, mapCat, range, year, month]
  );
  const mapData = useMemo(() => stateDistribution(mapArticles, mapCat), [mapArticles, mapCat]);

  const timelineData = useMemo(
    () => buildTimeline(articles, tlGran, tlCat, tlCat === ALL_CATEGORIES),
    [articles, tlGran, tlCat]
  );

  const catArticles = useMemo(
    () => filterArticles(allArticles, { ...resolvePeriod(catPeriod), lang, state: catState === "all" ? undefined : catState }),
    [allArticles, catPeriod, lang, catState, range, year, month]
  );
  const catData = useMemo(() => categoryBreakdown(catArticles, catState === "all" ? undefined : catState), [catArticles, catState]);

  const topStatesData = useMemo(() => topRanked(articles, "state", topN, topCat), [articles, topN, topCat]);
  const topOutletsData = useMemo(() => topRanked(articles, "source_name", topN, topCat), [articles, topN, topCat]);

  // ── bubble chart local controls ──
  const [bubbleMode, setBubbleMode] = useState<"state" | "outlet">("state");
  const [bubbleNational, setBubbleNational] = useState(false);
  const [bubbleCat, setBubbleCat] = useState<CategoryFilter | "global">("global");
  const [bubblePeriod, setBubblePeriod] = useState<string>("global");
  const bubbleArticles = useMemo(
    () =>
      filterArticles(allArticles, {
        ...resolvePeriod(bubblePeriod),
        lang,
        category: bubbleCat === "global" ? category : bubbleCat,
      }),
    [allArticles, bubblePeriod, lang, bubbleCat, category, range, year, month]
  );
  const bubbleData = useMemo(
    () => computeBubbleData(bubbleArticles, bubbleMode, bubbleNational, bubbleCat === "global" ? ALL_CATEGORIES : bubbleCat),
    [bubbleArticles, bubbleMode, bubbleNational, bubbleCat]
  );
  const router = useRouter();
  // Track filter-navigation transitions (URL-driven server refetch) so the
  // dashboard can show pending feedback while new data loads.
  const [isPending, startTransition] = useTransition();
  const navigate = (url: string) => startTransition(() => router.push(url));

  const catLabel = (c: CategoryFilter) => (c === ALL_CATEGORIES ? dict.allCategories : dict.incidents[c as IncidentType]);
  const periodLabel = (sel: string) =>
    sel === "global" ? a.followGlobal : sel;

  return (
    <div
      className={`space-y-6 pb-24 transition-opacity duration-150 ${isPending ? "pointer-events-none opacity-60" : ""}`}
      aria-busy={isPending}
    >
      {/* ── header + global toolbar ── */}
      <div className="pt-8">
        <h1 className="font-serif text-2xl font-semibold sm:text-3xl">{a.title}</h1>
        <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">{a.desc}</p>
        <div className="mt-4 flex flex-wrap items-center gap-2" data-export-hide>
          {RANGES.map((r) => (
            <button key={r} type="button" onClick={() => navigate(href({ range: r }))} className={pillCls(range === r)}>
              {r === "all" ? dict.allTime : r}
            </button>
          ))}
          <select className={selectCls} value={year} onChange={(e) => { const v = e.target.value; const p = new URLSearchParams(qs); v ? p.set("year", v) : p.delete("year"); if (month && v && !month.startsWith(v)) p.delete("month"); startTransition(() => { location.href = `/analytics?${p}`; }); }} aria-label={a.year}>
            <option value="">{a.allYears}</option>
            {years.map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
          <select className={selectCls} value={month} onChange={(e) => { const v = e.target.value; const p = new URLSearchParams(qs); v ? p.set("month", v) : p.delete("month"); startTransition(() => { location.href = `/analytics?${p}`; }); }} aria-label={a.month}>
            <option value="">{a.allMonths}</option>
            {months.map((m) => <option key={m} value={m}>{m}</option>)}
          </select>
          <span className="mx-1 hidden text-neutral-300 dark:text-neutral-600 sm:inline">|</span>
          {LANGS.map((l) => (
            <button key={l} type="button" onClick={() => navigate(href({ lang: l }))} className={pillCls(lang === l)}>
              {l === "all" ? a.allLanguages : l.toUpperCase()}
            </button>
          ))}
          <select className={selectCls} value={category} onChange={(e) => { const v = e.target.value; const p = new URLSearchParams(qs); v === "all" ? p.delete("category") : p.set("category", v); startTransition(() => { location.href = `/analytics?${p}`; }); }} aria-label={dict.categoryLabel}>
            {CATEGORIES.map((c) => <option key={c} value={c}>{catLabel(c)}</option>)}
          </select>
          <span className="mx-1 hidden text-neutral-300 dark:text-neutral-600 sm:inline">|</span>
          <a href={`/api/analytics/export?${qs}`} className="btn !px-3 !py-1.5 text-xs">
            {a.exportCsv} ↓
          </a>
          <button type="button" onClick={downloadAll} className="btn btn-primary !px-3 !py-1.5 text-xs">
            <Download size={12} /> {a.downloadAll}
          </button>
        </div>
      </div>

      {isPending && (
        <div
          role="status"
          aria-live="polite"
          className="inline-flex items-center gap-2 rounded-full border border-neutral-300 bg-neutral-50 px-3 py-1 text-xs font-medium text-neutral-600 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-300"
        >
          <Loader2 size={13} className="animate-spin" aria-hidden />
          {dict.updatingResults}
        </div>
      )}

      {analytics.kpis.total === 0 ? (
        <p className="py-16 text-center text-sm text-neutral-500 dark:text-neutral-400">{a.empty}</p>
      ) : (
        <>
          {/* ── KPI cards ── */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Kpi label={a.kpiTotal} value={String(analytics.kpis.total)} />
            <Kpi label={a.kpiOutlets} value={String(analytics.kpis.outlets)} />
            <Kpi
              label={a.kpiTopState}
              value={analytics.kpis.topState ? analytics.kpis.topState.name : "—"}
              sub={analytics.kpis.topState ? `${analytics.kpis.topState.count} · ${a.national}: ${analytics.kpis.nationalCount}` : a.national}
            />
            <Kpi
              label={a.kpiTopIncident}
              value={analytics.kpis.topIncident ? dict.incidents[analytics.kpis.topIncident.key] : "—"}
              sub={analytics.kpis.topIncident ? String(analytics.kpis.topIncident.count) : undefined}
            />
          </div>

          {/* ── single-column chart stack ── */}
          <div className="grid grid-cols-1 gap-6">
            {/* Mexico choropleth */}
            <ChartCard
              cardRef={register("map")}
              title={a.mapTitle}
              label="MAP"
              footer={credit}
              pngName={`mpm-mexico-map-${mapCat}-${mapPeriod}.png`}
              controls={
                <>
                  <select className={selectCls} value={mapCat} onChange={(e) => setMapCat(e.target.value as CategoryFilter)}>
                    {CATEGORIES.map((c) => <option key={c} value={c}>{catLabel(c)}</option>)}
                  </select>
                  <select className={selectCls} value={mapPeriod} onChange={(e) => setMapPeriod(e.target.value)}>
                    {periodOpts.map((p) => <option key={p} value={p}>{periodLabel(p)}</option>)}
                  </select>
                </>
              }
            >
              <div className="min-h-[420px] sm:min-h-[560px]">
                <MexicoMap byState={mapData} />
              </div>
            </ChartCard>

            {/* Bubble chart: state risk matrix / outlet reach */}
            <ChartCard
              cardRef={register("bubble")}
              title={bubbleMode === "state" ? a.bubbleState : a.bubbleOutlet}
              label="BUBBLE"
              footer={credit}
              pngName={`mpm-bubble-${bubbleMode}-${bubbleCat}-${bubblePeriod}-${range}.png`}
              controls={
                <>
                  <div className="flex rounded-md border border-neutral-300 dark:border-neutral-700">
                    {(["state", "outlet"] as const).map((m) => (
                      <button key={m} type="button" onClick={() => setBubbleMode(m)} className={pillCls(bubbleMode === m) + " !rounded-none first:!rounded-l-md last:!rounded-r-md !border-0"}>
                        {m === "state" ? a.byState : a.byOutlet}
                      </button>
                    ))}
                  </div>
                  {bubbleMode === "state" && (
                    <button type="button" onClick={() => setBubbleNational((v) => !v)} className={pillCls(bubbleNational)}>
                      {a.includeNational}
                    </button>
                  )}
                  <select className={selectCls} value={bubbleCat} onChange={(e) => setBubbleCat(e.target.value as CategoryFilter | "global")}>
                    <option value="global">{a.followGlobal} · {catLabel(category)}</option>
                    {CATEGORIES.filter((c) => c !== ALL_CATEGORIES).map((c) => <option key={c} value={c}>{catLabel(c)}</option>)}
                  </select>
                  <select className={selectCls} value={bubblePeriod} onChange={(e) => setBubblePeriod(e.target.value)}>
                    {periodOpts.map((p) => <option key={p} value={p}>{periodLabel(p)}</option>)}
                  </select>
                </>
              }
            >
              <div className="h-96 sm:h-[28rem]">
                <ResponsiveContainer width="100%" height="100%">
                  <ScatterChart margin={{ left: 4, right: 16, top: 8, bottom: 8 }}>
                    <CartesianGrid stroke={gridColor} strokeDasharray="2 4" />
                    <XAxis
                      type="number"
                      dataKey="x"
                      name={a.totalReports}
                      allowDecimals={false}
                      tick={{ fontSize: 10, fill: axisColor, className: "tabular-nums" }}
                      stroke={gridColor}
                      label={{ value: a.totalReports, position: "insideBottomRight", offset: -4, fontSize: 10, fill: axisColor }}
                    />
                    <YAxis
                      type="number"
                      dataKey="y"
                      name={bubbleMode === "state" ? a.distinctOutlets : a.distinctStates}
                      allowDecimals={false}
                      tick={{ fontSize: 10, fill: axisColor, className: "tabular-nums" }}
                      stroke={gridColor}
                      label={{ value: bubbleMode === "state" ? a.distinctOutlets : a.distinctStates, angle: -90, position: "insideLeft", fontSize: 10, fill: axisColor }}
                    />
                    <ZAxis type="number" dataKey="z" range={[80, 1000]} name={a.severe} />
                    <Tooltip
                      content={
                        <BubbleTip
                          dark={dark}
                          mode={bubbleMode}
                          a={a}
                          dict={dict}
                        />
                      }
                    />
                    <Scatter
                      data={bubbleData}
                      onClick={(p: any) => {
                        if (bubbleMode === "state" && p?.label) {
                          startTransition(() => router.push(`/?state=${encodeURIComponent(p.label)}`));
                        }
                      }}
                    >
                      {bubbleData.map((p) => (
                        <Cell
                          key={p.label}
                          fill={CATEGORY_COLORS[p.dominantCategory]}
                          fillOpacity={0.5}
                          stroke={CATEGORY_COLORS[p.dominantCategory]}
                          strokeWidth={1.5}
                        />
                      ))}
                    </Scatter>
                    <Scatter data={bubbleData.slice(0, 6)} isAnimationActive={false}>
                      <LabelList dataKey="label" position="top" style={{ fontSize: 10, fill: axisColor }} />
                    </Scatter>
                  </ScatterChart>
                </ResponsiveContainer>
              </div>
            </ChartCard>

            {/* Coverage timeline */}
            <ChartCard
              cardRef={register("timeline")}
              title={a.timeline}
              label="TIMELINE"
              footer={credit}
              pngName={`mpm-timeline-${tlGran}-${tlCat}-${range}.png`}
              controls={
                <>
                  <div className="flex rounded-md border border-neutral-300 dark:border-neutral-700">
                    {(["daily", "weekly", "monthly"] as Granularity[]).map((g) => (
                      <button key={g} type="button" onClick={() => setTlGran(g)} className={pillCls(tlGran === g) + " !rounded-none first:!rounded-l-md last:!rounded-r-md !border-0"}>
                        {a[g]}
                      </button>
                    ))}
                  </div>
                  <select className={selectCls} value={tlCat} onChange={(e) => setTlCat(e.target.value as CategoryFilter)}>
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>{c === ALL_CATEGORIES ? `${catLabel(c)} (${a.stacked})` : catLabel(c)}</option>
                    ))}
                  </select>
                </>
              }
            >
              <div className="h-72 sm:h-80">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={timelineData} margin={{ left: -14, right: 8, top: 4, bottom: 0 }}>
                    <defs>
                      {(tlCat === ALL_CATEGORIES
                        ? (Object.keys(CATEGORY_COLORS) as IncidentType[])
                        : [tlCat as IncidentType]
                      ).map((k) => (
                        <linearGradient key={k} id={`g-${k}`} x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor={CATEGORY_COLORS[k]} stopOpacity={0.35} />
                          <stop offset="100%" stopColor={CATEGORY_COLORS[k]} stopOpacity={0.03} />
                        </linearGradient>
                      ))}
                    </defs>
                    <CartesianGrid stroke={gridColor} strokeDasharray="2 4" vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 10, fill: axisColor, className: "tabular-nums" }} stroke={gridColor} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: axisColor, className: "tabular-nums" }} stroke={gridColor} />
                    <Tooltip content={<ChartTip dark={dark} />} />
                    {tlCat === ALL_CATEGORIES ? (
                      <>
                        <Legend wrapperStyle={{ fontSize: 11 }} />
                        {(Object.keys(CATEGORY_COLORS) as IncidentType[]).map((k) => (
                          <Area key={k} type="monotone" dataKey={k} name={dict.incidents[k]} stackId="1" stroke={CATEGORY_COLORS[k]} fill={`url(#g-${k})`} strokeWidth={1.5} />
                        ))}
                      </>
                    ) : (
                      <Area type="monotone" dataKey="count" name={dict.incidents[tlCat as IncidentType]} stroke={CATEGORY_COLORS[tlCat as IncidentType]} fill={`url(#g-${tlCat})`} strokeWidth={2} />
                    )}
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </ChartCard>

            {/* Category breakdown */}
            <ChartCard
              cardRef={register("category")}
              title={a.byCategory}
              label="CATEGORY"
              footer={credit}
              pngName={`mpm-category-${catState}-${catPeriod}-${range}.png`}
              controls={
                <>
                  <select className={selectCls} value={catState} onChange={(e) => setCatState(e.target.value)}>
                    <option value="all">{a.allMexico}</option>
                    {analytics.byState.filter((s) => s.name !== "National / Federal").map((s) => (
                      <option key={s.name} value={s.name}>{s.name}</option>
                    ))}
                  </select>
                  <select className={selectCls} value={catPeriod} onChange={(e) => setCatPeriod(e.target.value)}>
                    {periodOpts.map((p) => <option key={p} value={p}>{periodLabel(p)}</option>)}
                  </select>
                </>
              }
            >
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={catData} dataKey="count" nameKey="key" innerRadius={60} outerRadius={95} strokeWidth={2}>
                        {catData.map((c) => <Cell key={c.key} fill={CATEGORY_COLORS[c.key]} />)}
                      </Pie>
                      <Tooltip content={<ChartTip dark={dark} />} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <ul className="space-y-1.5 self-center text-xs">
                  {catData.map((c) => (
                    <li key={c.key} className="flex items-center gap-2 tabular-nums">
                      <span className="h-2.5 w-2.5 rounded-full" style={{ background: CATEGORY_COLORS[c.key] }} />
                      <span className="flex-1">{dict.incidents[c.key]}</span>
                      <span className="text-neutral-500 dark:text-neutral-400">{c.count} · {c.pct}%</span>
                    </li>
                  ))}
                </ul>
              </div>
            </ChartCard>

            {/* Top states */}
            <ChartCard
              cardRef={register("states")}
              title={a.topStates}
              label="STATES"
              footer={credit}
              pngName={`mpm-top-states-${topN}-${topCat}-${range}.png`}
              controls={
                <>
                  <select className={selectCls} value={topCat} onChange={(e) => setTopCat(e.target.value as CategoryFilter)}>
                    {CATEGORIES.map((c) => <option key={c} value={c}>{catLabel(c)}</option>)}
                  </select>
                  <div className="flex rounded-md border border-neutral-300 dark:border-neutral-700">
                    {([10, 15] as const).map((n) => (
                      <button key={n} type="button" onClick={() => setTopN(n)} className={pillCls(topN === n) + " !rounded-none first:!rounded-l-md last:!rounded-r-md !border-0"}>
                        {a.top} {n}
                      </button>
                    ))}
                  </div>
                </>
              }
            >
              <div className="h-80">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={topStatesData.filter((s) => s.count > 0)} layout="vertical" margin={{ left: 8, right: 16, top: 0, bottom: 0 }}>
                    <CartesianGrid stroke={gridColor} strokeDasharray="2 4" horizontal={false} />
                    <XAxis type="number" allowDecimals={false} tick={{ fontSize: 10, fill: axisColor, className: "tabular-nums" }} stroke={gridColor} />
                    <YAxis type="category" dataKey="name" width={120} tick={{ fontSize: 10, fill: axisColor }} stroke={gridColor} />
                    <Tooltip content={<ChartTip dark={dark} labelText={uiLang === "es" ? "Estado" : "State"} />} />
                    <Bar dataKey="count" fill="#b91c1c" radius={[0, 6, 6, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </ChartCard>

            {/* Top outlets */}
            <ChartCard
              cardRef={register("outlets")}
              title={a.topOutlets}
              label="OUTLETS"
              footer={credit}
              pngName={`mpm-top-outlets-${topN}-${topCat}-${range}.png`}
              controls={
                <>
                  <select className={selectCls} value={topCat} onChange={(e) => setTopCat(e.target.value as CategoryFilter)}>
                    {CATEGORIES.map((c) => <option key={c} value={c}>{catLabel(c)}</option>)}
                  </select>
                  <div className="flex rounded-md border border-neutral-300 dark:border-neutral-700">
                    {([10, 15] as const).map((n) => (
                      <button key={n} type="button" onClick={() => setTopN(n)} className={pillCls(topN === n) + " !rounded-none first:!rounded-l-md last:!rounded-r-md !border-0"}>
                        {a.top} {n}
                      </button>
                    ))}
                  </div>
                </>
              }
            >
              <div className="h-80">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={topOutletsData} layout="vertical" margin={{ left: 8, right: 16, top: 0, bottom: 0 }}>
                    <CartesianGrid stroke={gridColor} strokeDasharray="2 4" horizontal={false} />
                    <XAxis type="number" allowDecimals={false} tick={{ fontSize: 10, fill: axisColor, className: "tabular-nums" }} stroke={gridColor} />
                    <YAxis type="category" dataKey="name" width={180} tick={{ fontSize: 10, fill: axisColor }} stroke={gridColor} />
                    <Tooltip content={<ChartTip dark={dark} labelText={uiLang === "es" ? "Medio" : "Outlet"} />} />
                    <Bar dataKey="count" fill={dark ? "#e7e5e4" : "#1a1a1a"} radius={[0, 6, 6, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </ChartCard>
          </div>
        </>
      )}
    </div>
  );
}

function BubbleTip({ active, payload, dark, mode, a, dict }: any) {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload;
  return (
    <div
      className="rounded-lg border px-3 py-2 text-xs shadow-lg backdrop-blur"
      style={{
        background: dark ? "rgba(22,24,29,0.92)" : "rgba(255,255,255,0.94)",
        borderColor: dark ? "#2c313b" : "#e5e7eb",
      }}
    >
      <p className="mb-1 font-semibold">{p.label}</p>
      <p className="tabular-nums">{a.totalReports}: <b>{p.x}</b></p>
      <p className="tabular-nums">{mode === "state" ? a.distinctOutlets : a.distinctStates}: <b>{p.y}</b></p>
      <p className="tabular-nums">{a.severe}: <b>{p.z}</b></p>
      <p className="flex items-center gap-1.5 tabular-nums">
        {a.dominantCategory}:
        <span className="h-2 w-2 rounded-full" style={{ background: CATEGORY_COLORS[p.dominantCategory as IncidentType] }} />
        <b>{dict.incidents[p.dominantCategory as IncidentType]}</b>
      </p>
    </div>
  );
}

function Kpi({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="hairline rounded-lg bg-paper p-4 dark:bg-charcoal">
      <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-neutral-500 dark:text-neutral-400">
        {label}
      </p>
      <p className="mt-1 truncate font-serif text-2xl font-semibold tabular-nums" title={value}>
        {value}
      </p>
      {sub && <p className="mt-0.5 truncate text-[11px] tabular-nums text-neutral-400">{sub}</p>}
    </div>
  );
}
