import type { Metadata } from "next";

import { createServerSupabaseClient } from "@/lib/supabase/server";
import { aggregateAnalytics, filterArticles, type LangKey, type RangeKey } from "@/lib/analytics";
import { AnalyticsDashboard } from "@/components/analytics-dashboard";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Analytics — Mexico Press Freedom Monitor",
  description:
    "Trends, state distribution, categories and top outlets across Mexico press-freedom coverage.",
};

const RANGES: RangeKey[] = ["7d", "30d", "90d", "all"];
const LANGS: LangKey[] = ["all", "en", "es"];

export default async function AnalyticsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const rangeParam = String(sp.range ?? "30d");
  const langParam = String(sp.lang ?? "all");
  const range: RangeKey = (RANGES as string[]).includes(rangeParam) ? (rangeParam as RangeKey) : "30d";
  const lang: LangKey = (LANGS as string[]).includes(langParam) ? (langParam as LangKey) : "all";

  const supabase = await createServerSupabaseClient();
  const { data } = await supabase
    .from("articles")
    .select("*")
    .eq("is_hidden", false)
    .order("published_at", { ascending: false })
    .limit(5000);

  const filtered = filterArticles((data ?? []) as never[], range, lang);
  const analytics = aggregateAnalytics(filtered, range);

  return (
    <main className="mx-auto w-full max-w-editorial px-4 sm:px-6">
      <AnalyticsDashboard data={analytics} range={range} lang={lang} />
    </main>
  );
}
