"use client";

import { Search } from "lucide-react";
import { useLang } from "./providers";
import { MEXICAN_STATES } from "@/lib/scraper/tags";
import type { IncidentType, Lang } from "@/lib/types";

export type LangFilter = "all" | "en" | "es";
export type RangeFilter = "24h" | "7d" | "30d" | "all";

export interface Filters {
  q: string;
  lang: LangFilter;
  state: string;
  incident: string;
  outlet: string;
  year: string;
  range: RangeFilter;
}

const INCIDENT_TYPES: IncidentType[] = [
  "violence_attack",
  "killing",
  "judicial_harassment",
  "censorship_surveillance",
  "policy_protection",
  "general",
];

export function FilterBar({
  filters,
  onChange,
  outlets,
  years,
}: {
  filters: Filters;
  onChange: (f: Filters) => void;
  outlets: string[];
  years: number[];
}) {
  const { lang, dict } = useLang();
  const set = (patch: Partial<Filters>) => onChange({ ...filters, ...patch });

  const langTabs: Array<{ value: LangFilter; label: string }> = [
    { value: "all", label: dict.allLanguages },
    { value: "en", label: `EN · ${dict.englishOnly}` },
    { value: "es", label: `ES · ${dict.spanishOnly}` },
  ];

  const ranges: Array<{ value: RangeFilter; label: string }> = [
    { value: "24h", label: dict.last24h },
    { value: "7d", label: dict.last7d },
    { value: "30d", label: dict.last30d },
    { value: "all", label: dict.allTime },
  ];

  return (
    <section className="hairline-t mt-4 space-y-2.5 border-t-0 pb-3 pt-3">
      {/* Slim single row: language segmented control (left) + range pills (right) */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="label !mb-0 mr-0.5">{dict.languageLabel}</span>
        <div className="flex h-8 items-center rounded-md border border-neutral-300 dark:border-neutral-700">
          {langTabs.map((t, i) => (
            <button
              key={t.value}
              type="button"
              onClick={() => set({ lang: t.value })}
              className={`h-full px-2.5 text-[11px] font-semibold transition-colors ${
                i === 0 ? "rounded-l-md" : i === langTabs.length - 1 ? "rounded-r-md" : ""
              } ${
                filters.lang === t.value
                  ? "bg-ink text-paper dark:bg-neutral-200 dark:text-charcoal"
                  : "text-neutral-500 hover:bg-neutral-100 dark:text-neutral-400 dark:hover:bg-neutral-800"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div className="ml-auto flex items-center gap-1" role="group" aria-label={dict.dateLabel}>
          {ranges.map((r) => (
            <button
              key={r.value}
              type="button"
              onClick={() => set({ range: r.value })}
              title={dict.dateLabel}
              className={`h-7 rounded-full border px-2.5 text-[11px] font-semibold transition-colors ${
                filters.range === r.value
                  ? "border-ink bg-ink text-paper dark:border-neutral-200 dark:bg-neutral-200 dark:text-charcoal"
                  : "border-neutral-300 bg-transparent text-neutral-500 hover:border-neutral-400 hover:bg-neutral-100 dark:border-neutral-700 dark:text-neutral-400 dark:hover:bg-neutral-800"
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-6">
        <div className="relative sm:col-span-2 lg:col-span-2">
          <Search
            size={15}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400"
          />
          <input
            type="search"
            className="input !h-9 !py-0 !pl-9"
            placeholder={dict.searchPlaceholder}
            value={filters.q}
            onChange={(e) => set({ q: e.target.value })}
            aria-label={dict.searchPlaceholder}
          />
        </div>
        <div>
          <select
            className="input !h-9 !py-0"
            value={filters.state}
            onChange={(e) => set({ state: e.target.value })}
            aria-label={dict.stateLabel}
          >
            <option value="">{dict.allStates}</option>
            {MEXICAN_STATES.map((s) => (
              <option key={s.name} value={s.name}>
                {s.name === "Nacional" ? dict.stateNacional : s.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <select
            className="input !h-9 !py-0"
            value={filters.incident}
            onChange={(e) => set({ incident: e.target.value })}
            aria-label={dict.categoryLabel}
          >
            <option value="">{dict.allCategories}</option>
            {INCIDENT_TYPES.map((t) => (
              <option key={t} value={t}>
                {dict.incidents[t]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <select
            className="input !h-9 !py-0"
            value={filters.outlet}
            onChange={(e) => set({ outlet: e.target.value })}
            aria-label={dict.outletLabel}
          >
            <option value="">{dict.allOutlets}</option>
            {outlets.map((o) => (
              <option key={o} value={o}>
                {o}
              </option>
            ))}
          </select>
        </div>
        <div>
          <select
            className="input !h-9 !py-0"
            value={filters.year}
            onChange={(e) => set({ year: e.target.value })}
            aria-label={dict.yearLabel}
          >
            <option value="">{dict.allYears}</option>
            {years.map((y) => (
              <option key={y} value={String(y)}>
                {y}
              </option>
            ))}
          </select>
        </div>
      </div>
    </section>
  );
}
