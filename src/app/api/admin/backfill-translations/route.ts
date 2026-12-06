import { NextRequest, NextResponse } from "next/server";

import { revalidatePath } from "next/cache";

import { createAdminClient } from "@/lib/supabase/admin";

import { isAdminSession } from "@/lib/supabase/server";

import { translateText } from "@/lib/translate";

/**
 * POST /api/admin/backfill-translations
 *
 * One-click bidirectional backfill: finds published articles missing their
 * cross-language translation — ES rows with title_en IS NULL and EN rows
 * with title_es IS NULL — translates title+summary in small batches
 * (best-effort; a missing API key or per-item failure leaves the row NULL
 * and is reported via apiError), and updates Supabase. Bounded by a soft
 * time budget so it always returns 200 with a JSON summary; run repeatedly
 * to drain the backlog. Admin session required.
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
    .eq("is_hidden", false)
    .or("and(language.eq.es,title_en.is.null),and(language.eq.en,title_es.is.null)")
    .order("published_at", { ascending: false })
    .limit(BATCH_LIMIT);
  if (error) {
    return NextResponse.json(
      { error: `query failed (have you run the ALTER TABLE for title_en/summary_en/title_es/summary_es?): ${error.message}` },
      { status: 500 }
    );
  }

  const targets = rows ?? [];
  let translatedEn = 0; // ES → EN
  let translatedEs = 0; // EN → ES
  let failed = 0;
  let apiError: string | null = null;
  let i = 0;
  const workers = Array.from({ length: Math.min(CONCURRENCY, targets.length) }, async () => {
    while (i < targets.length) {
      if (Date.now() - t0 > TIME_BUDGET_MS) break;
      const idx = i++;
      const row = targets[idx];
      try {
        const target = row.language === "es" ? "en" : "es";
        const t = await translateText(row.title, row.summary ?? null, target);
        if (t.error && !apiError) apiError = t.error;
        if (t.title) {
          const patch =
            target === "en"
              ? { title_en: t.title, summary_en: t.summary }
              : { title_es: t.title, summary_es: t.summary };
          const { error: upErr } = await supabase
            .from("articles")
            .update(patch)
            .eq("id", row.id);
          if (upErr) failed++;
          else if (target === "en") translatedEn++;
          else translatedEs++;
        } else {
          failed++; // no key configured or API error — row stays NULL
        }
      } catch {
        failed++;
      }
    }
  });
  await Promise.all(workers);

  const { count: remaining } = await supabase
    .from("articles")
    .select("id", { count: "exact", head: true })
    .eq("is_hidden", false)
    .or("and(language.eq.es,title_en.is.null),and(language.eq.en,title_es.is.null)");

  revalidatePath("/");
  revalidatePath("/analytics");

  return NextResponse.json({
    ok: true,
    scanned: targets.length,
    translatedEn, // ES→EN count
    translatedEs, // EN→ES count
    translated: translatedEn + translatedEs,
    failed,
    remaining: remaining ?? 0,
    partial: Date.now() - t0 > TIME_BUDGET_MS,
    apiError,
    hint:
      apiError ??
      (translatedEn + translatedEs + failed > 0 && translatedEn + translatedEs === 0
        ? "No MISTRAL_API_KEY/OPENAI_API_KEY configured on the server — add it in Vercel env vars and .env.local"
        : undefined),
  });
}
