import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isAdminSession } from "@/lib/supabase/server";
import { normalizeUrl } from "@/lib/scraper/normalize";

import { parsePublishedAt } from "@/lib/publishedAt";

import { normalizeLang, translateText } from "@/lib/translate";

import { buildArticleUpdates, deleteArticleId, shouldRetranslate } from "@/lib/articleUpdates";

import { pageRange, parseListQuery, searchClause } from "@/lib/adminArticles";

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

/** GET: paginated article list for the /admin Articles tab.
 *  Params: page (1-based), pageSize (default 50, max 200), filter
 *  (all|featured|hidden), q (ilike over title/source_name/state/url).
 *  Returns { articles, total, totalAll, page, pageSize }. */
export async function GET(request: NextRequest) {
  if (!(await isAdminSession())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { page, pageSize, filter, q } = parseListQuery(request.nextUrl.searchParams);
  const supabase = createAdminClient();

  let query = supabase
    .from("articles")
    .select("*", { count: "exact" });
  if (filter === "featured") query = query.eq("is_featured", true);
  if (filter === "hidden") query = query.eq("is_hidden", true);
  if (filter === "noimage") query = query.is("image_url", null);
  const clause = searchClause(q);
  if (clause) query = query.or(clause);
  const { from, to } = pageRange(page, pageSize);
  const { data, error, count } = await query
    .order("published_at", { ascending: false })
    .range(from, to);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  // True total across ALL statuses (drives the 'Articles (N)' tab label).
  const { count: totalAll, error: countErr } = await supabase
    .from("articles")
    .select("id", { count: "exact", head: true });
  if (countErr) return NextResponse.json({ error: countErr.message }, { status: 500 });

  return NextResponse.json({
    ok: true,
    articles: data ?? [],
    total: count ?? 0,
    totalAll: totalAll ?? 0,
    page,
    pageSize,
  });
}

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
  const language: Lang = normalizeLang(body.language);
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

  // Bidirectional translation for custom links (manual override wins):
  // ES links → title_en/summary_en, EN links → title_es/summary_es.
  // Nulls on missing API key / API error — never blocks saving the link.
  const summaryText = body.summary ? String(body.summary) : null;
  const manualEn = typeof body.title_en === "string" && body.title_en.trim() ? body.title_en.trim() : null;
  const manualEnSummary = typeof body.summary_en === "string" && body.summary_en.trim() ? body.summary_en.trim() : null;
  const manualEs = typeof body.title_es === "string" && body.title_es.trim() ? body.title_es.trim() : null;
  const manualEsSummary = typeof body.summary_es === "string" && body.summary_es.trim() ? body.summary_es.trim() : null;
  const target = language === "es" ? "en" : "es";
  const manualTitle = target === "en" ? manualEn : manualEs;
  let titleEn: string | null = null;
  let summaryEn: string | null = null;
  let titleEs: string | null = null;
  let summaryEs: string | null = null;
  if (!manualTitle) {
    const t = await translateText(title, summaryText, target);
    if (target === "en") {
      titleEn = t.title;
      summaryEn = manualEnSummary ?? t.summary;
    } else {
      titleEs = t.title;
      summaryEs = manualEsSummary ?? t.summary;
    }
  } else if (target === "en") {
    titleEn = manualEn;
    summaryEn = manualEnSummary;
  } else {
    titleEs = manualEs;
    summaryEs = manualEsSummary;
  }

  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("articles")
    .insert({
      title,
      ...(titleEn ? { title_en: titleEn } : {}),
      ...(summaryEn ? { summary_en: summaryEn } : {}),
      ...(titleEs ? { title_es: titleEs } : {}),
      ...(summaryEs ? { summary_es: summaryEs } : {}),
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
  const body = (await request.json()) as Record<string, unknown>;
  const id = String(body.id ?? "");
  if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });

  const { updates: built, error: buildErr } = buildArticleUpdates(body);
  if (buildErr || !built) return NextResponse.json({ error: buildErr ?? "no fields" }, { status: 400 });
  const updates = built;

  const supabase = createAdminClient();

  // Keep ES→EN translation fresh ONLY when content/language changed and no
  // manual title_en was supplied. Feature/hide/date toggles never touch the
  // translation columns. Translation failures never block the update.
  const manualEnGiven = "title_en" in updates;
  const manualEsGiven = "title_es" in updates;
  if (shouldRetranslate(updates, body) && !manualEnGiven && !manualEsGiven) {
    try {
      const { data: row } = await supabase
        .from("articles")
        .select("language,title,summary")
        .eq("id", id)
        .single();
      const lang = normalizeLang((updates.language as string | undefined) ?? (row?.language as string | undefined) ?? "es");
      const target: "en" | "es" = lang === "es" ? "en" : "es";
      const t = await translateText(
        (updates.title as string | undefined) ?? String(row?.title ?? ""),
        (updates.summary as string | undefined) ?? (row?.summary ? String(row.summary) : null),
        target
      );
      if (target === "en") {
        if (t.title) updates.title_en = t.title;
        if (t.summary && !("summary_en" in updates)) updates.summary_en = t.summary;
      } else {
        if (t.title) updates.title_es = t.title;
        if (t.summary && !("summary_es" in updates)) updates.summary_es = t.summary;
      }
    } catch {
      // best-effort: translation must never break a feature/hide/edit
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

  let { data, error } = await supabase
    .from("articles")
    .update(updates)
    .eq("id", id)
    .select()
    .single();

  // If the translation columns are not migrated yet, retry without them so a
  // feature/hide/edit still succeeds.
  if (error && (error.code === "42703" || /title_en|summary_en|title_es|summary_es/.test(error.message ?? ""))) {
    const retryUpdates = { ...updates };
    delete retryUpdates.title_en;
    delete retryUpdates.summary_en;
    delete retryUpdates.title_es;
    delete retryUpdates.summary_es;
    const retry = await supabase
      .from("articles")
      .update(retryUpdates)
      .eq("id", id)
      .select()
      .single();
    data = retry.data;
    error = retry.error;
  }

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  revalidatePath("/");
  revalidatePath("/analytics");
  return NextResponse.json({ ok: true, article: data });
}

/** DELETE: permanently remove an article by id. Admin session required.
 *  Returns { ok: true, id } or 404 when the row does not exist. */
export async function DELETE(request: NextRequest) {
  if (!(await isAdminSession())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  let body: unknown = null;
  try {
    body = await request.json();
  } catch {
    body = null;
  }
  const id = deleteArticleId(request.nextUrl.searchParams.get("id"), body);
  if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });

  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("articles")
    .delete()
    .eq("id", id)
    .select("id");
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data || data.length === 0) {
    return NextResponse.json({ error: "article not found" }, { status: 404 });
  }
  revalidatePath("/");
  revalidatePath("/analytics");
  return NextResponse.json({ ok: true, id });
}
