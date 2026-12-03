"use client";

import type { Article } from "@/lib/types";
import { useLang } from "./providers";
import { ArticleCard } from "./article-card";
import { dateGroupKey } from "@/lib/utils";

export function ArticleList({
  articles,
  loading,
  hasMore,
  onLoadMore,
}: {
  articles: Article[];
  loading: boolean;
  hasMore: boolean;
  onLoadMore: () => void;
}) {
  const { lang, dict } = useLang();

  if (!loading && articles.length === 0) {
    return (
      <p className="py-16 text-center text-sm text-neutral-500 dark:text-neutral-400">
        {dict.empty}
      </p>
    );
  }

  // Group by date header (Today / Yesterday / formatted date)
  const groups: Array<{ key: string; label: string; items: Article[] }> = [];
  for (const a of articles) {
    const key = dateGroupKey(a.published_at, lang, dict.today, dict.yesterday);
    const last = groups[groups.length - 1];
    if (last && last.key === key) last.items.push(a);
    else groups.push({ key, label: key, items: [a] });
  }

  return (
    <div>
      {groups.map((g) => (
        <section key={g.key}>
          <h2 className="hairline sticky top-[57px] z-10 bg-paper/90 py-2 font-serif text-sm font-semibold uppercase tracking-wider text-neutral-500 backdrop-blur dark:bg-charcoal/90 dark:text-neutral-400">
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
