import { NextRequest, NextResponse } from "next/server";

import { createAdminClient } from "@/lib/supabase/admin";

/**
 * POST /api/push/register-device
 * Body: { token: string, platform?: "android"|"ios", lang?: "en"|"es" }
 * Called by the native Capacitor app (see src/components/capacitor-bridge.tsx)
 * to register the device's FCM/APNs token. Upserted by token (service role).
 */

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  let body: { token?: string; platform?: string; lang?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid JSON body" }, { status: 400 });
  }
  const token = String(body.token ?? "").trim();
  if (!token) {
    return NextResponse.json({ error: "token is required" }, { status: 400 });
  }
  const platform = body.platform === "ios" ? "ios" : "android";
  const lang = body.lang === "es" ? "es" : "en";

  const supabase = createAdminClient();
  const { error } = await supabase
    .from("device_push_tokens")
    .upsert({ token, platform, lang }, { onConflict: "token" });
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
