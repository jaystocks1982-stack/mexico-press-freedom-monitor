import { NextRequest, NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type { IncidentType, Lang } from "@/lib/types";

export const dynamic = "force-dynamic";

const RANGE_DAYS: Record<string, number> = { "24h": 1, "7d": 7, "30d": 30 };

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const q = params.get("q")?.trim() ?? "";
  const lang = params.get("lang");
  const state = params.get("state")?.trim() ?? "";
  const incident = params.get("incident")?.trim() ?? "";
  const range = params.get("range") ?? "all";
  const page = Math.max(1, parseInt(params.get("page") ?? "1", 10) || 1);
  const limit = Math.min(50, Math.max(1, parseInt(params.get("limit") ?? "20", 10) || 20));

  const supabase = await createServerSupabaseClient();
  let query = supabase
    .from("articles")
    .select("*", { count: "exact" })
    .eq("is_hidden", false)
    .order("is_featured", { ascending: false })
    .order("published_at", { ascending: false });

  if (q) query = query.or(`title.ilike.%${q}%,summary.ilike.%${q}%`);
  if (lang === "en" || lang === "es") query = query.eq("language", lang as Lang);
  if (state) query = query.eq("state", state);
  if (incident) query = query.eq("incident_type", incident as IncidentType);
  if (RANGE_DAYS[range]) {
    const since = new Date(Date.now() - RANGE_DAYS[range] * 86400000).toISOString();
    query = query.gte("published_at", since);
  }

  const from = (page - 1) * limit;
  const to = from + limit - 1;
  const { data, count, error } = await query.range(from, to);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({
    articles: data ?? [],
    total: count ?? 0,
    page,
    limit,
  });
}
