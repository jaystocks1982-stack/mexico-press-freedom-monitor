import { NextRequest, NextResponse } from "next/server";

import { createServerSupabaseClient } from "@/lib/supabase/server";
import { filterArticles, type LangKey, type RangeKey } from "@/lib/analytics";
import type { Article } from "@/lib/types";

export const dynamic = "force-dynamic";

const RANGES: RangeKey[] = ["7d", "30d", "90d", "all"];
const LANGS: LangKey[] = ["all", "en", "es"];

function csvCell(v: string | null | undefined): string {
  const s = v ?? "";
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** GET /api/analytics/export?range=30d&lang=all → CSV of filtered articles. */
export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams;
  const rangeParam = sp.get("range") ?? "30d";
  const langParam = sp.get("lang") ?? "all";
  const range: RangeKey = (RANGES as string[]).includes(rangeParam) ? (rangeParam as RangeKey) : "30d";
  const lang: LangKey = (LANGS as string[]).includes(langParam) ? (langParam as LangKey) : "all";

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

  const rows = filterArticles((data ?? []) as Article[], range, lang);
  const header = "published_at,title,outlet,state,category,language,url";
  const body = rows
    .map((a) =>
      [
        a.published_at,
        a.title,
        a.source_name,
        a.state ?? "",
        a.incident_type ?? "",
        a.language,
        a.url,
      ]
        .map(csvCell)
        .join(",")
    )
    .join("\n");

  return new NextResponse(`${header}\n${body}\n`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="mexico-press-monitor-${range}-${lang}-${new Date().toISOString().slice(0, 10)}.csv"`,
    },
  });
}
