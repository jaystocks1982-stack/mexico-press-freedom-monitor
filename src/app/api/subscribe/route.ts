import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isValidEmail } from "@/lib/utils";
import { confirmationEmail, getResend, unsubscribeUrl, type SubLang } from "@/lib/email";
import type { Lang } from "@/lib/types";

export const dynamic = "force-dynamic";

/**
 * Public alert-subscription endpoint. Stores the subscriber (with a unique
 * unsubscribe token) and sends a bilingual confirmation email via Resend with
 * a one-click unsubscribe link. RLS allows the anon insert.
 */
export async function POST(request: NextRequest) {
  let body: { email?: unknown; language?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const language: SubLang =
    body.language === "en" || body.language === "es" || body.language === "all"
      ? body.language
      : "es";
  if (!isValidEmail(email)) {
    return NextResponse.json({ error: "Invalid email" }, { status: 400 });
  }

  // server-only write: the public unsubscribe RLS policy only permits
  // deactivation, so (re)subscription must go through the secret client
  const supabase = createAdminClient();
  const { error } = await supabase
    .from("alert_subscriptions")
    .upsert(
      { email, language, active: true, unsubscribed_at: null },
      { onConflict: "email" }
    );
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  // fetch the token (generate one if the column is fresh) and send confirmation
  const admin = createAdminClient();
  const { data: row } = await admin
    .from("alert_subscriptions")
    .select("unsubscribe_token,language")
    .eq("email", email)
    .single();
  let token = row?.unsubscribe_token as string | null;
  if (!token) {
    token = crypto.randomUUID();
    await admin
      .from("alert_subscriptions")
      .update({ unsubscribe_token: token })
      .eq("email", email);
  }

  let emailSent = false;
  const resend = getResend();
  if (resend && token) {
    const lang: Lang = (row?.language as Lang) === "en" ? "en" : "es";
    const { subject, html } = confirmationEmail(lang, token);
    const { error: sendErr } = await resend.emails.send({
      from: process.env.RESEND_FROM_EMAIL ?? "Mexico Press Freedom Monitor <onboarding@resend.dev>",
      to: email,
      subject,
      html,
      headers: { "List-Unsubscribe": `<${unsubscribeUrl(token)}>` },
    });
    emailSent = !sendErr;
  }

  return NextResponse.json({ ok: true, emailSent });
}
