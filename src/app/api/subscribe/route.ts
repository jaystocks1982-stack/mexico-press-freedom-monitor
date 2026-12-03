import { NextRequest, NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { isValidEmail } from "@/lib/utils";
import type { Lang } from "@/lib/types";

export const dynamic = "force-dynamic";

/**
 * Public alert-subscription endpoint (Phase 2 email pipeline reads this table).
 * RLS allows anon inserts; the secret key is not needed here.
 */
export async function POST(request: NextRequest) {
  let body: { email?: unknown; language?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const language: Lang = body.language === "en" ? "en" : "es";
  if (!isValidEmail(email)) {
    return NextResponse.json({ error: "Invalid email" }, { status: 400 });
  }

  const supabase = await createServerSupabaseClient();
  const { error } = await supabase
    .from("alert_subscriptions")
    .upsert(
      { email, language, active: true, unsubscribed_at: null },
      { onConflict: "email" }
    );

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
