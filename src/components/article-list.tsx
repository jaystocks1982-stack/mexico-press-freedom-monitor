"use client";

import type { Article } from "@/lib/types";

import { useLang } from "./providers";

import { ArticleCard, GridCard, LeadHero } from "./article-card";

import { useFilters } from "./filter-context";

import { cn, dateGroupKey } from "@/lib/utils";

export function ArticleList({
  articles,
  featured,
  loading,
  hasMore,
  onLoadMore,
}: {
  articles: Article[];
  featured?: Article | null;
  loading: boolean;
  hasMore: boolean;
  onLoadMore: () => void;
}) {
  const { lang, dict } = useLang();
  const { hasActiveFilters } = useFilters();

  if (!loading && articles.length === 0 && !featured) {
    return (
      <p className="py-16 text-center text-sm text-neutral-500 dark:text-neutral-400">
        {dict.empty}
      </p>
    );
  }

  // The featured story is pinned at the top and must not repeat in the list.
  const list = articles.filter((a) => !a.is_featured);

  // Tier B: on the unfiltered default feed, the next 4 stories form a 2×2
  // editorial grid between the hero and the regular feed. With active
  // filters (search/state/etc.) everything stays in the chronological list.
  const showGrid = !hasActiveFilters && list.length > 0;
  const gridItems = showGrid ? list.slice(0, 4) : [];
  const feedItems = showGrid ? list.slice(4) : list;

  // Group by date header (Today / Yesterday / formatted date)
  const groups: Array<{ key: string; label: string; items: Article[] }> = [];
  for (const a of feedItems) {
    const key = dateGroupKey(a.published_at, lang, dict.today, dict.yesterday);
    const last = groups[groups.length - 1];
    if (last && last.key === key) last.items.push(a);
    else groups.push({ key, label: key, items: [a] });
  }

  return (
    <div>
      {featured && (
        <div className="pt-6">
          <LeadHero article={featured} />
        </div>
      )}

      {gridItems.length > 0 && (
        <section className="mb-6 border-b border-black/15 pb-8 pt-6 dark:border-white/15 md:pt-8">
          <div className="grid grid-cols-1 gap-x-8 gap-y-8 md:grid-cols-2">
            {gridItems.map((a, i) => (
              <GridCard
                key={a.id}
                article={a}
                className={cn(
                  "border-black/10 dark:border-white/10",
                  i % 2 === 0 && "md:border-r md:pr-8"
                )}
              />
            ))}
          </div>
        </section>
      )}

      {groups.length > 0 && (
        <div className="mb-1 mt-2 flex items-center gap-2.5" aria-hidden>
          <span className="h-1.5 w-1.5 rounded-full bg-accent" />
          <span className="text-[11px] font-bold uppercase tracking-[0.18em] text-neutral-500 dark:text-neutral-400">
            {dict.latestCoverage}
          </span>
          <span className="h-px flex-1 bg-black/10 dark:bg-white/10" />
        </div>
      )}

      {groups.map((g) => (
        <section key={g.key} className="mt-4">
          <h2 className="hairline py-1.5 font-serif text-[11px] font-semibold uppercase tracking-[0.16em] text-neutral-500 dark:text-neutral-400">
            {g.label}
          </h2>
          <div>
            {g.items.map((a) => (
              <ArticleCard key={a.id} article={a} />
            ))}
          </div>
        </section>
      ))}

      <div className="py-8 text-center">
        {loading && <p className="text-sm text-neutral-500">{dict.loading}</p>}
        {!loading && hasMore && (
          <button type="button" onClick={onLoadMore} className="btn">
            {dict.loadMore}
          </button>
        )}
      </div>
    </div>
  );
}
