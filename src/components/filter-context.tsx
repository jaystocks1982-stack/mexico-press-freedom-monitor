"use client";

import { createContext, useContext, useState } from "react";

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

export const DEFAULT_FILTERS: Filters = {
  q: "",
  lang: "all",
  state: "",
  incident: "",
  outlet: "",
  year: "",
  range: "7d",
};

interface FilterContextValue {
  filters: Filters;
  setFilters: (f: Filters) => void;
  /** collapsible filter tray open state (shared between header search bar and tray) */
  drawerOpen: boolean;
  setDrawerOpen: (v: boolean) => void;
  /** filter dropdown metadata (populated by the feed's /api/articles fetch) */
  outlets: string[];
  setOutlets: (o: string[]) => void;
  years: number[];
  setYears: (y: number[]) => void;
  /** true when any filter differs from the default view (drives the badge dot) */
  hasActiveFilters: boolean;
  clearFilters: () => void;
}

const FilterContext = createContext<FilterContextValue | null>(null);

export function FilterProvider({ children }: { children: React.ReactNode }) {
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [outlets, setOutlets] = useState<string[]>([]);
  const [years, setYears] = useState<number[]>([]);

  const hasActiveFilters =
    filters.q.trim() !== "" ||
    filters.lang !== DEFAULT_FILTERS.lang ||
    filters.state !== "" ||
    filters.incident !== "" ||
    filters.outlet !== "" ||
    filters.year !== "" ||
    filters.range !== DEFAULT_FILTERS.range;

  const clearFilters = () => setFilters(DEFAULT_FILTERS);

  return (
    <FilterContext.Provider
      value={{
        filters,
        setFilters,
        drawerOpen,
        setDrawerOpen,
        outlets,
        setOutlets,
        years,
        setYears,
        hasActiveFilters,
        clearFilters,
      }}
    >
      {children}
    </FilterContext.Provider>
  );
}

export function useFilters() {
  const ctx = useContext(FilterContext);
  if (!ctx) throw new Error("useFilters must be used inside <FilterProvider>");
  return ctx;
}
