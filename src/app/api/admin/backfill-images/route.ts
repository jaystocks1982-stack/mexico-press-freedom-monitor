import { NextRequest, NextResponse } from "next/server";

import { revalidatePath } from "next/cache";

import { createAdminClient } from "@/lib/supabase/admin";

import { isAdminSession } from "@/lib/supabase/server";

import { fetchOgImage } from "@/lib/scraper/fetch";

import {
  BACKFILL_FETCH_TIMEOUT_MS,
  BACKFILL_LIMIT,
  isMissingColumnError,
  summarizeBackfill,
} from "@/lib/backfillImages";

/**
 * POST /api/admin/backfill-images
 *
 * One-click thumbnail backfill for articles scraped before image_url
 * support existed. Picks up to BACKFILL_LIMIT visible articles with
 * image_url IS NULL (newest first, so top/featured stories get thumbnails
 * first), fetches each article page with a short timeout, extracts
 * og:image / twitter:image (sanitized to https, logos & pixels skipped),
 * and updates Supabase. Per-item failures are collected, never abort the
 * batch. Admin session required.
 */

export const dynamic = "force-dynamic";

export const maxDuration = 60;

const CONCURRENCY = 6;

export async function POST(_request: NextRequest) {
  if (!(await isAdminSession())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const supabase = createAdminClient();

  const { data: rows, error } = await supabase
    .from("articles")
    .select("id,url,image_url")
    .eq("is_hidden", false)
    .is("image_url", null)
    .order("published_at", { ascending: false })
    .limit(BACKFILL_LIMIT);
  if (error) {
    return NextResponse.json(
      {
        error: `query failed: ${error.message}` +
          (isMissingColumnError(error.message)
            ? " — run: ALTER TABLE public.articles ADD COLUMN IF NOT EXISTS image_url text;"
            : ""),
      },
      { status: 500 }
    );
  }

  const targets = rows ?? [];
  let updated = 0;
  const sampleErrors: string[] = [];
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(CONCURRENCY, targets.length) }, async () => {
      while (i < targets.length) {
        const row = targets[i++];
        try {
          const img = await fetchOgImage(row.url, BACKFILL_FETCH_TIMEOUT_MS);
          if (img) {
            const { error: upErr } = await supabase
              .from("articles")
              .update({ image_url: img })
              .eq("id", row.id);
            if (upErr) {
              if (sampleErrors.length < 5) sampleErrors.push(upErr.message);
            } else {
              updated++;
            }
          }
        } catch (e) {
          // a failed/timed-out page just leaves image_url null
          if (sampleErrors.length < 5) sampleErrors.push(e instanceof Error ? e.message : String(e));
        }
      }
    })
  );

  const { count, error: countErr } = await supabase
    .from("articles")
    .select("id", { count: "exact", head: true })
    .eq("is_hidden", false)
    .is("image_url", null);

  revalidatePath("/");

  const summary = summarizeBackfill({
    checked: targets.length,
    updated,
    remaining: countErr ? -1 : (count ?? 0),
    sampleErrors,
  });

  return NextResponse.json({ ok: true, ...summary });
}
