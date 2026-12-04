import type { Metadata } from "next";

import { createServerSupabaseClient } from "@/lib/supabase/server";
import {
  aggregateAnalytics,
  filterArticles,
  yearMonthOptions,
  type CategoryFilter,
  type LangKey,
  type RangeKey,
} from "@/lib/analytics";
import type { Article, IncidentType } from "@/lib/types";
import { AnalyticsDashboard } from "@/components/analytics-dashboard";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Analytics — Mexico Press Freedom Monitor",
  description:
    "Trends, state distribution, categories and top outlets across Mexico press-freedom coverage.",
};

const RANGES: RangeKey[] = ["7d", "30d", "90d", "all"];
const LANGS: LangKey[] = ["all", "en", "es"];
const CATEGORIES: CategoryFilter[] = [
  "all",
  "killing",
  "violence_attack",
  "judicial_harassment",
  "censorship_surveillance",
  "policy_protection",
  "general",
];

export default async function AnalyticsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const str = (k: string, d: string) => {
    const v = sp[k];
    return typeof v === "string" && v ? v : d;
  };
  const range: RangeKey = (RANGES as string[]).includes(str("range", "30d"))
    ? (str("range", "30d") as RangeKey)
    : "30d";
  const lang: LangKey = (LANGS as string[]).includes(str("lang", "all"))
    ? (str("lang", "all") as LangKey)
    : "all";
  const category: CategoryFilter = (CATEGORIES as string[]).includes(str("category", "all"))
    ? (str("category", "all") as CategoryFilter)
    : "all";
  const year = str("year", "");
  const month = str("month", "");

  const supabase = await createServerSupabaseClient();
  const { data } = await supabase
    .from("articles")
    .select("*")
    .eq("is_hidden", false)
    .order("published_at", { ascending: false })
    .limit(5000);

  const all = (data ?? []) as Article[];
  const filtered = filterArticles(all, { range, lang, category, year, month });
  const analytics = aggregateAnalytics(filtered, range);
  const ym = yearMonthOptions(all);

  return (
    <main className="mx-auto w-full max-w-editorial px-4 sm:px-6">
      <AnalyticsDashboard
        analytics={analytics}
        articles={filtered}
        allArticles={all}
        range={range}
        lang={lang}
        category={category}
        year={year}
        month={month}
        years={ym.years}
        months={ym.months}
      />
    </main>
  );
}
