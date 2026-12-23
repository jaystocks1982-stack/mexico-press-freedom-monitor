import { NextRequest, NextResponse } from "next/server";

import { createServerSupabaseClient } from "@/lib/supabase/server";

import type { IncidentType, Lang } from "@/lib/types";

export const dynamic = "force-dynamic";

const RANGE_DAYS: Record<string, number> = { "24h": 1, "7d": 7, "30d": 30 };

interface ParsedFilters {
  q: string;
  lang: string;
  state: string;
  incident: string;
  outlet: string;
  year: string;
  range: string;
}

function parseFilters(params: URLSearchParams): ParsedFilters {
  return {
    q: params.get("q")?.trim() ?? "",
    lang: params.get("lang") ?? "",
    state: params.get("state")?.trim() ?? "",
    incident: params.get("incident")?.trim() ?? "",
    outlet: params.get("outlet")?.trim() ?? "",
    year: params.get("year")?.trim() ?? "",
    range: params.get("range") ?? "all",
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function applyFilters(query: any, f: ParsedFilters, withRange: boolean): any {
  if (f.q) query = query.or(`title.ilike.%${f.q}%,summary.ilike.%${f.q}%`);
  if (f.lang === "en" || f.lang === "es") query = query.eq("language", f.lang as Lang);
  if (f.state) query = query.eq("state", f.state);
  if (f.incident) query = query.eq("incident_type", f.incident as IncidentType);
  if (f.outlet) query = query.eq("source_name", f.outlet);
  if (/^\d{4}$/.test(f.year)) {
    const y = parseInt(f.year, 10);
    query = query
      .gte("published_at", `${y}-01-01T00:00:00Z`)
      .lt("published_at", `${y + 1}-01-01T00:00:00Z`);
  }
  if (withRange && RANGE_DAYS[f.range]) {
    const since = new Date(Date.now() - RANGE_DAYS[f.range] * 86400000).toISOString();
    query = query.gte("published_at", since);
  }
  return query;
}

export async function GET(request: NextRequest) {
  const f = parseFilters(request.nextUrl.searchParams);
  const page = Math.max(1, parseInt(request.nextUrl.searchParams.get("page") ?? "1", 10) || 1);
  const limit = Math.min(50, Math.max(1, parseInt(request.nextUrl.searchParams.get("limit") ?? "20", 10) || 20));

  const supabase = await createServerSupabaseClient();

  // Main list: hidden and featured rows are excluded (the featured story is
  // pinned separately at the top of the feed).
  const listQuery = applyFilters(
    supabase
      .from("articles")
      .select("*", { count: "exact" })
      .eq("is_hidden", false)
      .eq("is_featured", false)
      .order("published_at", { ascending: false }),
    f,
    true
  );
  const from = (page - 1) * limit;
  const to = from + limit - 1;
  const { data, count, error } = await listQuery.range(from, to);
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  // Featured story (single pinned row). Respects the content filters but not
  // the date range, so the pinned story stays visible in every timeframe view.
  const { data: featuredRows } = await applyFilters(
    supabase
      .from("articles")
      .select("*")
      .eq("is_hidden", false)
      .eq("is_featured", true)
      .order("published_at", { ascending: false })
      .limit(1),
    f,
    false
  );
  const featured = featuredRows?.[0] ?? null;

  // Filter metadata: distinct outlets + publication years for the dropdowns.
  const { data: metaRows } = await supabase
    .from("articles")
    .select("source_name, published_at")
    .eq("is_hidden", false);
  const outlets = [...new Set((metaRows ?? []).map((r) => r.source_name).filter(Boolean))].sort((a, b) =>
    a.localeCompare(b)
  );
  const years = [
    ...new Set((metaRows ?? []).map((r) => new Date(r.published_at).getUTCFullYear())),
  ].sort((a, b) => b - a);

  // Freshness marker for the header LIVE indicator: newest visible article.
  const { data: latestRow } = await supabase
    .from("articles")
    .select("published_at")
    .eq("is_hidden", false)
    .order("published_at", { ascending: false })
    .limit(1);

  return NextResponse.json({
    articles: data ?? [],
    featured,
    outlets,
    years,
    total: count ?? 0,
    page,
    limit,
    lastUpdated: latestRow?.[0]?.published_at ?? null,
  });
}
