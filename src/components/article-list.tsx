"use client";

import type { Article } from "@/lib/types";

import { useLang } from "./providers";

import { ArticleCard, LeadHero } from "./article-card";

import { dateGroupKey } from "@/lib/utils";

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

  if (!loading && articles.length === 0 && !featured) {
    return (
      <p className="py-16 text-center text-sm text-neutral-500 dark:text-neutral-400">
        {dict.empty}
      </p>
    );
  }

  // The featured story is pinned at the top and must not repeat in the list.
  const list = articles.filter((a) => !a.is_featured);

  // Group by date header (Today / Yesterday / formatted date)
  const groups: Array<{ key: string; label: string; items: Article[] }> = [];
  for (const a of list) {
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
