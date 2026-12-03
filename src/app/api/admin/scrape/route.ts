import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isAdminSession } from "@/lib/supabase/server";
import { runScrape } from "@/lib/scraper";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Manual scrape trigger from the admin dashboard (admin session required). */
export async function POST() {
  if (!(await isAdminSession())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const supabase = createAdminClient();
    const result = await runScrape(supabase, { triggeredBy: "admin" });
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
