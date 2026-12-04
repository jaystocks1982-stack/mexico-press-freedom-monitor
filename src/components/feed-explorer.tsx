"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { useRouter, useSearchParams } from "next/navigation";

import type { Article } from "@/lib/types";

import { FilterBar, type Filters, type LangFilter, type RangeFilter } from "./filter-bar";

import { ArticleList } from "./article-list";

const PAGE_SIZE = 20;

const LANGS: LangFilter[] = ["all", "en", "es"];
const RANGES: RangeFilter[] = ["24h", "7d", "30d", "all"];

function filtersFromUrl(sp: URLSearchParams): Filters {
  const lang = sp.get("lang") ?? "all";
  const range = sp.get("range") ?? "7d";
  return {
    q: sp.get("q") ?? "",
    lang: (LANGS as string[]).includes(lang) ? (lang as LangFilter) : "all",
    state: sp.get("state") ?? "",
    incident: sp.get("incident") ?? "",
    outlet: sp.get("outlet") ?? "",
    year: sp.get("year") ?? "",
    range: (RANGES as string[]).includes(range) ? (range as RangeFilter) : "7d",
  };
}

function urlFromFilters(f: Filters, q: string): string {
  const p = new URLSearchParams();
  if (q) p.set("q", q);
  if (f.lang !== "all") p.set("lang", f.lang);
  if (f.state) p.set("state", f.state);
  if (f.incident) p.set("incident", f.incident);
  if (f.outlet) p.set("outlet", f.outlet);
  if (f.year) p.set("year", f.year);
  if (f.range !== "all") p.set("range", f.range);
  const s = p.toString();
  return s ? `?${s}` : "?";
}

export function FeedExplorer() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [filters, setFilters] = useState<Filters>(() => filtersFromUrl(searchParams));
  const [articles, setArticles] = useState<Article[]>([]);
  const [featured, setFeatured] = useState<Article | null>(null);
  const [outlets, setOutlets] = useState<string[]>([]);
  const [years, setYears] = useState<number[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [debouncedQ, setDebouncedQ] = useState(filters.q.trim());
  const firstLoad = useRef(true);

  // debounce the search box
  useEffect(() => {
    const t = setTimeout(() => setDebouncedQ(filters.q.trim()), 350);
    return () => clearTimeout(t);
  }, [filters.q]);

  // keep the URL searchParams in sync so filtered views are shareable
  useEffect(() => {
    router.replace(urlFromFilters(filters, debouncedQ), { scroll: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters, debouncedQ]);

  const buildParams = useCallback(
    (pageNum: number) => {
      const p = new URLSearchParams();
      if (debouncedQ) p.set("q", debouncedQ);
      if (filters.lang !== "all") p.set("lang", filters.lang);
      if (filters.state) p.set("state", filters.state);
      if (filters.incident) p.set("incident", filters.incident);
      if (filters.outlet) p.set("outlet", filters.outlet);
      if (filters.year) p.set("year", filters.year);
      if (filters.range !== "all") p.set("range", filters.range);
      p.set("page", String(pageNum));
      p.set("limit", String(PAGE_SIZE));
      return p.toString();
    },
    [debouncedQ, filters.lang, filters.state, filters.incident, filters.outlet, filters.year, filters.range]
  );

  // reload from scratch whenever filters change
  useEffect(() => {
    setPage(1);
    setLoading(true);
    fetch(`/api/articles?${buildParams(1)}`)
      .then((r) => r.json())
      .then((data) => {
        setArticles(data.articles ?? []);
        setFeatured(data.featured ?? null);
        setOutlets(data.outlets ?? []);
        setYears(data.years ?? []);
        setTotal(data.total ?? 0);
      })
      .catch(() => setArticles([]))
      .finally(() => {
        setLoading(false);
        firstLoad.current = false;
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [buildParams]);

  const loadMore = useCallback(() => {
    const next = page + 1;
    setLoading(true);
    fetch(`/api/articles?${buildParams(next)}`)
      .then((r) => r.json())
      .then((data) => {
        setArticles((prev) => [...prev, ...(data.articles ?? [])]);
        setTotal(data.total ?? 0);
        setPage(next);
      })
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [buildParams, page]);

  const hasMore = articles.length < total;

  return (
    <div>
      <FilterBar filters={filters} onChange={setFilters} outlets={outlets} years={years} />
      <ArticleList
        articles={articles}
        featured={featured}
        loading={loading && firstLoad.current}
        hasMore={hasMore}
        onLoadMore={loadMore}
      />
    </div>
  );
}
