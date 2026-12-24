import { NextRequest, NextResponse } from "next/server";

import { createAdminClient } from "@/lib/supabase/admin";

/**
 * POST /api/push/subscribe
 * Body: { subscription: { endpoint, keys: { p256dh, auth } }, lang?: "en"|"es" }
 * Upserts the browser PushSubscription by endpoint (service role client).
 */

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  let body: {
    subscription?: { endpoint?: string; keys?: { p256dh?: string; auth?: string } };
    lang?: string;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid JSON body" }, { status: 400 });
  }
  const endpoint = String(body.subscription?.endpoint ?? "").trim();
  const p256dh = String(body.subscription?.keys?.p256dh ?? "").trim();
  const auth = String(body.subscription?.keys?.auth ?? "").trim();
  if (!endpoint || !p256dh || !auth) {
    return NextResponse.json({ error: "subscription.endpoint and keys.p256dh/auth are required" }, { status: 400 });
  }
  const lang = body.lang === "es" ? "es" : "en";

  const supabase = createAdminClient();
  const { error } = await supabase.from("push_subscriptions").upsert(
    { endpoint, p256dh, auth, lang },
    { onConflict: "endpoint" }
  );
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
