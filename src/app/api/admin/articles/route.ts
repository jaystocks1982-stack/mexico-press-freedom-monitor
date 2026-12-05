import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isAdminSession } from "@/lib/supabase/server";
import { normalizeUrl } from "@/lib/scraper/normalize";

import { parsePublishedAt } from "@/lib/publishedAt";

import { translateToEnglish } from "@/lib/translate";

import { revalidatePath } from "next/cache";
import { detectIncidentType, detectState } from "@/lib/scraper/tags";
import type { IncidentType, Lang, SourceType } from "@/lib/types";

export const dynamic = "force-dynamic";

const SOURCE_TYPES: SourceType[] = [
  "watchdog",
  "national",
  "regional",
  "international",
];

/** POST: manually add a custom breaking-news link. */
export async function POST(request: NextRequest) {
  if (!(await isAdminSession())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const body = await request.json();
  const url = normalizeUrl(String(body.url ?? ""));
  const title = String(body.title ?? "").trim();
  if (!url || !title) {
    return NextResponse.json({ error: "url and title are required" }, { status: 400 });
  }
  const language: Lang = body.language === "en" ? "en" : "es";
  const sourceType = SOURCE_TYPES.includes(body.source_type) ? body.source_type : "national";
  const haystack = `${title} ${body.summary ?? ""} ${url}`;
  // Date-only selections (YYYY-MM-DD) are pinned to noon America/Mexico_City
  // so the displayed day never shifts; invalid values are rejected with 400.
  let publishedAt: string;
  if (body.published_at === undefined || body.published_at === null || String(body.published_at).trim() === "") {
    publishedAt = new Date().toISOString();
  } else {
    const parsed = parsePublishedAt(body.published_at);
    if (!parsed) {
      return NextResponse.json({ error: "published_at is not a valid date (use YYYY-MM-DD or ISO 8601)" }, { status: 400 });
    }
    publishedAt = parsed;
  }

  // English translation for Spanish custom links (manual title_en wins);
  // nulls on missing API key / API error — never blocks saving the link.
  const summaryText = body.summary ? String(body.summary) : null;
  let titleEn = typeof body.title_en === "string" && body.title_en.trim() ? body.title_en.trim() : null;
  let summaryEn = typeof body.summary_en === "string" && body.summary_en.trim() ? body.summary_en.trim() : null;
  if (language === "es" && !titleEn) {
    const t = await translateToEnglish(title, summaryText);
    titleEn = t.title_en;
    summaryEn = summaryEn ?? t.summary_en;
  }

  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("articles")
    .insert({
      title,
      title_en: titleEn,
      summary_en: summaryEn,
      url,
      source_name: String(body.source_name ?? "Manual").trim() || "Manual",
      source_type: sourceType,
      language,
      published_at: publishedAt,
      summary: summaryText,
      state: body.state ? String(body.state) : detectState(haystack),
      incident_type: body.incident_type ? String(body.incident_type) : detectIncidentType(haystack),
      is_featured: !!body.is_featured,
      is_hidden: false,
    })
    .select()
    .single();

  if (error) {
    const status = error.code === "23505" ? 409 : 500;
    return NextResponse.json({ error: error.message }, { status });
  }
  revalidatePath("/");
  revalidatePath("/analytics");
  return NextResponse.json({ ok: true, article: data }, { status: 201 });
}

/** PATCH: edit metadata / hide / feature an article. */
export async function PATCH(request: NextRequest) {
  if (!(await isAdminSession())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const body = await request.json();
  const id = String(body.id ?? "");
  if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });

  const updates: Record<string, unknown> = {};
  if (typeof body.title === "string") updates.title = body.title.trim();
  if (typeof body.summary === "string") updates.summary = body.summary;
  if (typeof body.source_name === "string") updates.source_name = body.source_name.trim();
  if (typeof body.is_hidden === "boolean") updates.is_hidden = body.is_hidden;
  if (typeof body.is_featured === "boolean") updates.is_featured = body.is_featured;
  if (typeof body.state === "string") updates.state = body.state;
  if (typeof body.incident_type === "string" && body.incident_type) {
    updates.incident_type = body.incident_type as IncidentType;
  }
  if (body.language === "en" || body.language === "es") updates.language = body.language;
  if (typeof body.url === "string") {
    const normalized = normalizeUrl(body.url);
    if (normalized) updates.url = normalized;
  }
  if (typeof body.title_en === "string") updates.title_en = body.title_en.trim() || null;
  if (typeof body.summary_en === "string") updates.summary_en = body.summary_en.trim() || null;
  if (body.published_at !== undefined && body.published_at !== null) {
    const parsed = parsePublishedAt(body.published_at);
    if (!parsed) {
      return NextResponse.json({ error: "published_at is not a valid date (use YYYY-MM-DD or ISO 8601)" }, { status: 400 });
    }
    updates.published_at = parsed;
  }

  const supabase = createAdminClient();

  // If the (possibly updated) article is Spanish and no manual English title
  // was supplied, keep the translation fresh. Best-effort, never blocking.
  if (!("title_en" in updates)) {
    const { data: row } = await supabase.from("articles").select("language,title,summary").eq("id", id).single();
    const lang = (updates.language as Lang | undefined) ?? (row?.language as Lang | undefined) ?? "es";
    if (lang === "es") {
      const t = await translateToEnglish(
        (updates.title as string | undefined) ?? String(row?.title ?? ""),
        String(row?.summary ?? "") || null
      );
      updates.title_en = t.title_en;
      if (!("summary_en" in updates)) updates.summary_en = t.summary_en;
    }
  }

  // Only one story may be pinned: featuring an article unfeatures all others.
  if (updates.is_featured === true) {
    await supabase
      .from("articles")
      .update({ is_featured: false })
      .eq("is_featured", true)
      .neq("id", id);
  }

  const { data, error } = await supabase
    .from("articles")
    .update(updates)
    .eq("id", id)
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  revalidatePath("/");
  revalidatePath("/analytics");
  return NextResponse.json({ ok: true, article: data });
}
