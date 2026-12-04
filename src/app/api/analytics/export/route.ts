import { NextRequest, NextResponse } from "next/server";

import { createServerSupabaseClient } from "@/lib/supabase/server";
import {
  filterArticles,
  ALL_CATEGORIES,
  type CategoryFilter,
  type FilterOpts,
  type LangKey,
  type RangeKey,
} from "@/lib/analytics";
import type { Article, IncidentType } from "@/lib/types";

export const dynamic = "force-dynamic";

const RANGES: RangeKey[] = ["7d", "30d", "90d", "all"];
const LANGS: LangKey[] = ["all", "en", "es"];
const CATEGORIES: CategoryFilter[] = [
  ALL_CATEGORIES,
  "killing",
  "violence_attack",
  "judicial_harassment",
  "censorship_surveillance",
  "policy_protection",
  "general",
];

function csvCell(v: string | null | undefined): string {
  const s = v ?? "";
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** GET /api/analytics/export?range=30d&lang=all&year=&month=&category=&state= → CSV. */
export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams;
  const str = (k: string, d = "") => sp.get(k) ?? d;
  const range: RangeKey = (RANGES as string[]).includes(str("range", "30d"))
    ? (str("range", "30d") as RangeKey)
    : "30d";
  const lang: LangKey = (LANGS as string[]).includes(str("lang", "all"))
    ? (str("lang", "all") as LangKey)
    : "all";
  const category: CategoryFilter = (CATEGORIES as string[]).includes(str("category", "all"))
    ? (str("category", "all") as CategoryFilter)
    : ALL_CATEGORIES;
  const opts: FilterOpts = {
    range,
    lang,
    category,
    year: str("year"),
    month: str("month"),
    state: str("state") || undefined,
  };

  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from("articles")
    .select("*")
    .eq("is_hidden", false)
    .order("published_at", { ascending: false })
    .limit(5000);
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const rows = filterArticles((data ?? []) as Article[], opts);
  const header = "published_at,title,outlet,state,category,language,url";
  const body = rows
    .map((a) =>
      [a.published_at, a.title, a.source_name, a.state ?? "", a.incident_type ?? "", a.language, a.url]
        .map(csvCell)
        .join(",")
    )
    .join("\n");

  const stamp = new Date().toISOString().slice(0, 10);
  return new NextResponse(`${header}\n${body}\n`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="mexico-press-monitor-${range}-${lang}-${category}-${stamp}.csv"`,
    },
  });
}
