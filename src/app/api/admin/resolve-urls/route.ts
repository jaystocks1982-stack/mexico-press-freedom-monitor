import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isAdminSession } from "@/lib/supabase/server";
import { resolveArticleUrl } from "@/lib/decodeGoogleNewsUrl";
import { normalizeUrl } from "@/lib/scraper/normalize";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Backfill: decode existing news.google.com wrapper URLs in `articles` to the
 * direct publisher URLs, in small paced batches. Admin session or
 * `Authorization: Bearer <CRON_SECRET>` required.
 *
 * Query params: ?limit=50 (batch size, max 100)
 */
export async function POST(request: NextRequest) {
  const authHeader = request.headers.get("authorization");
  const cronSecret = process.env.CRON_SECRET;
  const bearerOk = !!cronSecret && authHeader === `Bearer ${cronSecret}`;
  if (!bearerOk && !(await isAdminSession())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const limit = Math.min(100, Math.max(1, parseInt(request.nextUrl.searchParams.get("limit") ?? "50", 10) || 50));
  const supabase = createAdminClient();

  const { data: rows, error } = await supabase
    .from("articles")
    .select("id,url")
    .ilike("url", "%news.google.com%")
    .order("published_at", { ascending: false })
    .limit(limit);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  let updated = 0;
  const failed: string[] = [];
  for (const row of rows ?? []) {
    try {
      const resolved = await resolveArticleUrl(row.url);
      const normalized = normalizeUrl(resolved);
      if (normalized && normalized !== row.url && !normalized.includes("news.google.com")) {
        const { error: upErr } = await supabase
          .from("articles")
          .update({ url: normalized })
          .eq("id", row.id);
        if (upErr) failed.push(`${row.id}: ${upErr.message}`);
        else updated++;
      }
    } catch (e) {
      failed.push(`${row.id}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  // how many wrapper URLs remain?
  const { count: remaining } = await supabase
    .from("articles")
    .select("id", { count: "exact", head: true })
    .ilike("url", "%news.google.com%");

  return NextResponse.json({
    ok: true,
    processed: (rows ?? []).length,
    updated,
    failed,
    remaining: remaining ?? 0,
    note:
      updated === 0
        ? "Google News blocks decoding from cloud (Vercel) IPs. Run `npm run backfill-urls` on your own machine to resolve wrapper URLs."
        : undefined,
  });
}

export async function GET(request: NextRequest) {
  return POST(request);
}
