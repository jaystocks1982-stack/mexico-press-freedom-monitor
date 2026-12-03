"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Article } from "@/lib/types";
import { FilterBar, type Filters } from "./filter-bar";
import { ArticleList } from "./article-list";

const PAGE_SIZE = 20;

export function FeedExplorer() {
  const [filters, setFilters] = useState<Filters>({
    q: "",
    lang: "all",
    state: "",
    incident: "",
    range: "7d",
  });
  const [articles, setArticles] = useState<Article[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [debouncedQ, setDebouncedQ] = useState("");
  const firstLoad = useRef(true);

  // debounce the search box
  useEffect(() => {
    const t = setTimeout(() => setDebouncedQ(filters.q.trim()), 350);
    return () => clearTimeout(t);
  }, [filters.q]);

  const buildParams = useCallback(
    (pageNum: number) => {
      const p = new URLSearchParams();
      if (debouncedQ) p.set("q", debouncedQ);
      if (filters.lang !== "all") p.set("lang", filters.lang);
      if (filters.state) p.set("state", filters.state);
      if (filters.incident) p.set("incident", filters.incident);
      if (filters.range !== "all") p.set("range", filters.range);
      p.set("page", String(pageNum));
      p.set("limit", String(PAGE_SIZE));
      return p.toString();
    },
    [debouncedQ, filters.lang, filters.state, filters.incident, filters.range]
  );

  // reload from scratch whenever filters change
  useEffect(() => {
    setPage(1);
    setLoading(true);
    fetch(`/api/articles?${buildParams(1)}`)
      .then((r) => r.json())
      .then((data) => {
        setArticles(data.articles ?? []);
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
      <FilterBar filters={filters} onChange={setFilters} />
      <ArticleList
        articles={articles}
        loading={loading && firstLoad.current}
        hasMore={hasMore}
        onLoadMore={loadMore}
      />
    </div>
  );
}
