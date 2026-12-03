import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isAdminSession } from "@/lib/supabase/server";
import type { Lang, SourceType } from "@/lib/types";

export const dynamic = "force-dynamic";

const SOURCE_TYPES: SourceType[] = [
  "watchdog",
  "national",
  "regional",
  "international",
  "aggregator",
];

/** POST: add a new RSS/scrape source. */
export async function POST(request: NextRequest) {
  if (!(await isAdminSession())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const body = await request.json();
  const name = String(body.name ?? "").trim();
  const url = String(body.url ?? "").trim();
  if (!name || !url) {
    return NextResponse.json({ error: "name and url are required" }, { status: 400 });
  }
  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("sources")
    .insert({
      name,
      url,
      type: SOURCE_TYPES.includes(body.type) ? body.type : "national",
      language: body.language === "en" ? ("en" as Lang) : ("es" as Lang),
      active: body.active !== false,
    })
    .select()
    .single();
  if (error) {
    const status = error.code === "23505" ? 409 : 500;
    return NextResponse.json({ error: error.message }, { status });
  }
  return NextResponse.json({ ok: true, source: data }, { status: 201 });
}

/** PATCH: toggle active / edit a source. */
export async function PATCH(request: NextRequest) {
  if (!(await isAdminSession())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const body = await request.json();
  const id = String(body.id ?? "");
  if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });

  const updates: Record<string, unknown> = {};
  if (typeof body.active === "boolean") updates.active = body.active;
  if (typeof body.name === "string") updates.name = body.name.trim();
  if (typeof body.url === "string") updates.url = body.url.trim();
  if (typeof body.type === "string" && SOURCE_TYPES.includes(body.type as SourceType)) {
    updates.type = body.type;
  }
  if (body.language === "en" || body.language === "es") updates.language = body.language;

  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("sources")
    .update(updates)
    .eq("id", id)
    .select()
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true, source: data });
}
