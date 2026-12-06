import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isAdminSession } from "@/lib/supabase/server";
import type { Lang, SourceType } from "@/lib/types";

import { buildSourceUpdates, SOURCE_TYPES } from "@/lib/sourceUpdates";

export const dynamic = "force-dynamic";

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

  const { updates, error: buildErr } = buildSourceUpdates(body);
  if (buildErr || !updates) {
    return NextResponse.json({ error: buildErr ?? "no fields to update" }, { status: 400 });
  }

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

/** DELETE: remove a source by id. Historical articles are preserved —
 *  articles.source_id (if present) is nulled first; there is no cascade. */
export async function DELETE(request: NextRequest) {
  if (!(await isAdminSession())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const id = request.nextUrl.searchParams.get("id") ?? String((await request.json().catch(() => ({})))?.id ?? "");
  if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });

  const supabase = createAdminClient();
  // Best-effort: detach any articles referencing this source (no-op if the
  // column doesn't exist) so previously ingested rows are never deleted.
  await supabase.from("articles").update({ source_id: null }).eq("source_id", id).then(() => undefined, () => undefined);
  const { error } = await supabase.from("sources").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
