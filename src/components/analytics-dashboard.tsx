"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import type { AnalyticsResult, LangKey, RangeKey } from "@/lib/analytics";
import { useLang } from "./providers";
import { MexicoMap } from "./mexico-map";

const CATEGORY_COLORS: Record<string, string> = {
  killing: "#b91c1c",
  violence_attack: "#ea8a3c",
  judicial_harassment: "#eab308",
  censorship_surveillance: "#8b5cf6",
  policy_protection: "#059669",
  general: "#6b7280",
};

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

const RANGES: RangeKey[] = ["7d", "30d", "90d", "all"];
const LANGS: LangKey[] = ["all", "en", "es"];

export function AnalyticsDashboard({
  data,
  range,
  lang,
}: {
  data: AnalyticsResult;
  range: RangeKey;
  lang: LangKey;
}) {
  const { lang: uiLang, dict } = useLang();
  const a = dict.analytics;
  const dark = useDark();
  const axisColor = dark ? "#9aa1ad" : "#6b7280";
  const gridColor = dark ? "#262a33" : "#e5e7eb";

  const pill = (active: boolean) =>
    `px-3 py-1.5 text-xs font-semibold rounded-md border transition-colors ${
      active
        ? "border-ink bg-ink text-paper dark:border-neutral-200 dark:bg-neutral-200 dark:text-charcoal"
        : "border-neutral-300 text-neutral-500 hover:bg-neutral-100 dark:border-neutral-700 dark:text-neutral-400 dark:hover:bg-neutral-800"
    }`;

  const rangeHref = (r: RangeKey) => `/analytics?range=${r}&lang=${lang}`;
  const langHref = (l: LangKey) => `/analytics?range=${range}&lang=${l}`;

  return (
    <div className="space-y-8 pb-24">
      {/* header + filters */}
      <div className="pt-8">
        <h1 className="font-serif text-2xl font-semibold sm:text-3xl">{a.title}</h1>
        <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">{a.desc}</p>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {RANGES.map((r) => (
            <Link key={r} href={rangeHref(r)} className={pill(range === r)}>
              {r === "all" ? dict.allTime : r}
            </Link>
          ))}
          <span className="mx-1 hidden text-neutral-300 dark:text-neutral-600 sm:inline">|</span>
          {LANGS.map((l) => (
            <Link key={l} href={langHref(l)} className={pill(lang === l)}>
              {l === "all" ? a.allLanguages : l.toUpperCase()}
            </Link>
          ))}
          <a
            href={`/api/analytics/export?range=${range}&lang=${lang}`}
            className="btn ml-auto !px-3 !py-1.5 text-xs"
          >
            {a.exportCsv} ↓
          </a>
        </div>
      </div>

      {data.kpis.total === 0 ? (
        <p className="py-16 text-center text-sm text-neutral-500 dark:text-neutral-400">{a.empty}</p>
      ) : (
        <>
          {/* KPI cards */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Kpi label={a.kpiTotal} value={String(data.kpis.total)} />
            <Kpi label={a.kpiOutlets} value={String(data.kpis.outlets)} />
            <Kpi
              label={a.kpiTopState}
              value={data.kpis.topState ? data.kpis.topState.name : "—"}
              sub={data.kpis.topState ? `${data.kpis.topState.count} · ${a.national}: ${data.kpis.nationalCount}` : a.national}
            />
            <Kpi
              label={a.kpiTopIncident}
              value={data.kpis.topIncident ? dict.incidents[data.kpis.topIncident.key] : "—"}
              sub={data.kpis.topIncident ? String(data.kpis.topIncident.count) : undefined}
            />
          </div>

          {/* map + timeline */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="hairline rounded-md p-4">
              <h2 className="mb-3 font-serif text-base font-semibold">{a.topStates} — MX</h2>
              <MexicoMap byState={data.byState} />
            </div>
            <div className="hairline rounded-md p-4">
              <h2 className="mb-3 font-serif text-base font-semibold">{a.timeline}</h2>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data.timeline} margin={{ left: -18, right: 8, top: 4, bottom: 0 }}>
                    <CartesianGrid stroke={gridColor} strokeDasharray="3 3" />
                    <XAxis dataKey="label" tick={{ fontSize: 10, fill: axisColor }} stroke={gridColor} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: axisColor }} stroke={gridColor} />
                    <Tooltip
                      contentStyle={{
                        background: dark ? "#16181d" : "#ffffff",
                        border: `1px solid ${gridColor}`,
                        borderRadius: 8,
                        fontSize: 12,
                      }}
                    />
                    <Area type="monotone" dataKey="count" stroke="#b91c1c" fill="#b91c1c" fillOpacity={0.18} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* category + top states */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="hairline rounded-md p-4">
              <h2 className="mb-3 font-serif text-base font-semibold">{a.byCategory}</h2>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={data.byCategory}
                      dataKey="count"
                      nameKey="key"
                      innerRadius={55}
                      outerRadius={85}
                      strokeWidth={2}
                    >
                      {data.byCategory.map((c) => (
                        <Cell key={c.key} fill={CATEGORY_COLORS[c.key] ?? "#6b7280"} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(v: number, k: string) => [`${v} (${data.byCategory.find((c) => c.key === k)?.pct ?? 0}%)`, dict.incidents[k as keyof typeof dict.incidents] ?? k]}
                      contentStyle={{
                        background: dark ? "#16181d" : "#ffffff",
                        border: `1px solid ${gridColor}`,
                        borderRadius: 8,
                        fontSize: 12,
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <ul className="mt-2 space-y-1 text-xs">
                {data.byCategory.map((c) => (
                  <li key={c.key} className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ background: CATEGORY_COLORS[c.key] ?? "#6b7280" }} />
                    <span className="flex-1">{dict.incidents[c.key]}</span>
                    <span className="text-neutral-500">{c.count} · {c.pct}%</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="hairline rounded-md p-4">
              <h2 className="mb-3 font-serif text-base font-semibold">{a.topStates}</h2>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={data.byState.filter((s) => s.count > 0).slice(0, 10)}
                    layout="vertical"
                    margin={{ left: 8, right: 16, top: 0, bottom: 0 }}
                  >
                    <CartesianGrid stroke={gridColor} strokeDasharray="3 3" horizontal={false} />
                    <XAxis type="number" allowDecimals={false} tick={{ fontSize: 10, fill: axisColor }} stroke={gridColor} />
                    <YAxis
                      type="category"
                      dataKey="name"
                      width={110}
                      tick={{ fontSize: 10, fill: axisColor }}
                      stroke={gridColor}
                    />
                    <Tooltip
                      formatter={(v: number, _k, p) => [`${v} · ${p?.payload?.pct ?? 0}%`, uiLang === "es" ? "Artículos" : "Articles"]}
                      contentStyle={{
                        background: dark ? "#16181d" : "#ffffff",
                        border: `1px solid ${gridColor}`,
                        borderRadius: 8,
                        fontSize: 12,
                      }}
                    />
                    <Bar dataKey="count" fill="#b91c1c" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* top outlets */}
          <div className="hairline rounded-md p-4">
            <h2 className="mb-3 font-serif text-base font-semibold">{a.topOutlets}</h2>
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={data.topOutlets}
                  layout="vertical"
                  margin={{ left: 8, right: 16, top: 0, bottom: 0 }}
                >
                  <CartesianGrid stroke={gridColor} strokeDasharray="3 3" horizontal={false} />
                  <XAxis type="number" allowDecimals={false} tick={{ fontSize: 10, fill: axisColor }} stroke={gridColor} />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={170}
                    tick={{ fontSize: 10, fill: axisColor }}
                    stroke={gridColor}
                  />
                  <Tooltip
                    formatter={(v: number, _k, p) => [`${v} · ${p?.payload?.pct ?? 0}%`, uiLang === "es" ? "Artículos" : "Articles"]}
                    contentStyle={{
                      background: dark ? "#16181d" : "#ffffff",
                      border: `1px solid ${gridColor}`,
                      borderRadius: 8,
                      fontSize: 12,
                    }}
                  />
                  <Bar dataKey="count" fill="#1a1a1a" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function Kpi({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="hairline rounded-md p-4">
      <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
        {label}
      </p>
      <p className="mt-1 truncate font-serif text-2xl font-semibold" title={value}>
        {value}
      </p>
      {sub && <p className="mt-0.5 truncate text-[11px] text-neutral-400">{sub}</p>}
    </div>
  );
}
