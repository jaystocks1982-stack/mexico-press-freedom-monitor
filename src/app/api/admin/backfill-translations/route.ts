import { NextRequest, NextResponse } from "next/server";

import { revalidatePath } from "next/cache";

import { createAdminClient } from "@/lib/supabase/admin";

import { isAdminSession } from "@/lib/supabase/server";

import { drainUntranslated } from "@/lib/translateDrain";

/**
 * POST /api/admin/backfill-translations
 *
 * One-click bidirectional backfill, backed by the same drain the scheduled
 * scraper runs automatically at the end of every cron scrape: finds
 * published articles missing their cross-language translation — ES rows
 * with title_en IS NULL and EN rows with title_es IS NULL (language match is
 * case-insensitive) — translates title+summary in a bounded batch
 * (best-effort; a missing API key or per-item failure leaves the row NULL
 * and is reported via apiError), and updates Supabase. Admin session
 * required.
 */

export const dynamic = "force-dynamic";

export const maxDuration = 60;

const BATCH_LIMIT = 250;
const TIME_BUDGET_MS = 50000;

export async function POST(_request: NextRequest) {
  if (!(await isAdminSession())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const t0 = Date.now();
  const supabase = createAdminClient();

  const drain = await drainUntranslated(supabase, {
    limit: BATCH_LIMIT,
    deadlineMs: t0 + TIME_BUDGET_MS,
    logPrefix: "[backfill]",
  });

  if (drain.remaining === -1) {
    // the drain query itself failed (e.g. translation columns not migrated)
    return NextResponse.json(
      {
        error: `query failed (have you run the ALTER TABLE for title_en/summary_en/title_es/summary_es?): ${drain.apiError}`,
      },
      { status: 500 }
    );
  }

  revalidatePath("/");
  revalidatePath("/analytics");

  const translated = drain.translatedEn + drain.translatedEs;
  return NextResponse.json({
    ok: true,
    scanned: drain.scanned,
    translatedEn: drain.translatedEn, // ES→EN count
    translatedEs: drain.translatedEs, // EN→ES count
    translated,
    failed: drain.failed,
    remaining: drain.remaining,
    partial: drain.partial,
    apiError: drain.apiError,
    hint:
      drain.apiError ??
      (drain.scanned > 0 && translated === 0
        ? "No MISTRAL_API_KEY/OPENAI_API_KEY configured on the server — add it in Vercel env vars and .env.local"
        : undefined),
  });
}
