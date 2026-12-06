import { NextRequest, NextResponse } from "next/server";

import { revalidatePath } from "next/cache";

import { createAdminClient } from "@/lib/supabase/admin";

import { isAdminSession } from "@/lib/supabase/server";

import { translateToEnglish } from "@/lib/translate";

/**
 * POST /api/admin/backfill-translations
 *
 * One-click backfill: finds published Spanish articles whose title_en is
 * still NULL, translates title+summary in small batches (best-effort — a
 * missing API key or per-item failure just leaves that row NULL), and
 * updates Supabase. Bounded by a soft time budget so it always returns 200
 * with a JSON summary; run repeatedly to drain the backlog.
 * Admin session required.
 */

export const dynamic = "force-dynamic";

export const maxDuration = 60;

const BATCH_LIMIT = 250;
const TIME_BUDGET_MS = 50000;
const CONCURRENCY = 4;

export async function POST(_request: NextRequest) {
  if (!(await isAdminSession())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const t0 = Date.now();
  const supabase = createAdminClient();

  const { data: rows, error } = await supabase
    .from("articles")
    .select("id,title,summary,language")
    .eq("language", "es")
    .is("title_en", null)
    .eq("is_hidden", false)
    .order("published_at", { ascending: false })
    .limit(BATCH_LIMIT);
  if (error) {
    return NextResponse.json(
      { error: `query failed (have you run the ALTER TABLE for title_en/summary_en?): ${error.message}` },
      { status: 500 }
    );
  }

  const targets = rows ?? [];
  let translated = 0;
  let failed = 0;
  let apiError: string | null = null;
  let i = 0;
  const workers = Array.from({ length: Math.min(CONCURRENCY, targets.length) }, async () => {
    while (i < targets.length) {
      if (Date.now() - t0 > TIME_BUDGET_MS) break;
      const idx = i++;
      const row = targets[idx];
      try {
        const t = await translateToEnglish(row.title, row.summary ?? null);
        if (t.error && !apiError) apiError = t.error;
        if (t.title_en) {
          const { error: upErr } = await supabase
            .from("articles")
            .update({ title_en: t.title_en, summary_en: t.summary_en })
            .eq("id", row.id);
          if (upErr) failed++;
          else translated++;
        } else {
          failed++; // no key configured or API error — row stays NULL
        }
      } catch {
        failed++;
      }
    }
  });
  await Promise.all(workers);

  // How many remain untranslated after this run?
  const { count: remaining } = await supabase
    .from("articles")
    .select("id", { count: "exact", head: true })
    .eq("language", "es")
    .is("title_en", null)
    .eq("is_hidden", false);

  revalidatePath("/");
  revalidatePath("/analytics");

  return NextResponse.json({
    ok: true,
    scanned: targets.length,
    translated,
    failed,
    remaining: remaining ?? 0,
    partial: Date.now() - t0 > TIME_BUDGET_MS,
    apiError,
    hint:
      apiError ??
      (translated + failed > 0 && translated === 0
        ? "No MISTRAL_API_KEY/OPENAI_API_KEY configured on the server — add it in Vercel env vars and .env.local"
        : undefined),
  });
}
