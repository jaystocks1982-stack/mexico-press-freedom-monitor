import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isAdminSession } from "@/lib/supabase/server";
import { runScrape } from "@/lib/scraper";

export const dynamic = "force-dynamic";
// Vercel Hobby-compatible: generous but bounded runtime for the cron pass.
export const maxDuration = 60;

/**
 * Hybrid scraper endpoint. Accepts GET and POST.
 * Auth: `Authorization: Bearer <CRON_SECRET>` (Vercel cron / external scheduler)
 * OR an active admin session cookie (manual trigger from the dashboard).
 */
async function handle(request: NextRequest) {
  const authHeader = request.headers.get("authorization");
  const cronSecret = process.env.CRON_SECRET;
  const bearerOk = !!cronSecret && authHeader === `Bearer ${cronSecret}`;

  let adminOk = false;
  if (!bearerOk) {
    try {
      adminOk = await isAdminSession();
    } catch {
      adminOk = false;
    }
  }

  if (!bearerOk && !adminOk) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const supabase = createAdminClient();
    const result = await runScrape(supabase, {
      triggeredBy: bearerOk ? "cron" : "admin",
    });
    // result.ok is true here; partial flags early time-budget cutoffs
    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}

export async function GET(request: NextRequest) {
  return handle(request);
}

export async function POST(request: NextRequest) {
  return handle(request);
}
