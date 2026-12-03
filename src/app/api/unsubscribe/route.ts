import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { SITE_URL } from "@/lib/email";

export const dynamic = "force-dynamic";

/**
 * One-click unsubscribe. Supports GET (link click) and POST (List-Unsubscribe
 * one-click header). Marks the subscriber inactive and renders a clean
 * confirmation page (GET) or JSON (POST).
 */
async function handleUnsubscribe(token: string | null) {
  if (!token) {
    return { ok: false as const, status: 400, lang: "en" as const, email: null as string | null };
  }
  const admin = createAdminClient();
  const { data: row } = await admin
    .from("alert_subscriptions")
    .select("id,email,language,active")
    .eq("unsubscribe_token", token)
    .maybeSingle();
  if (!row) {
    return { ok: false as const, status: 404, lang: "en" as const, email: null as string | null };
  }
  if (row.active) {
    await admin
      .from("alert_subscriptions")
      .update({ active: false, unsubscribed_at: new Date().toISOString() })
      .eq("id", row.id);
  }
  const lang: "en" | "es" = row.language === "en" ? "en" : "es";
  return { ok: true as const, status: 200, lang, email: row.email as string | null };
}

const PAGE = (lang: "en" | "es", ok: boolean) => {
  const t =
    lang === "es"
      ? {
          title: "Suscripción cancelada",
          body: "Tu suscripción ha sido cancelada. Ya no recibirás alertas por correo.",
          back: "Volver al monitor",
          err: "Este enlace de cancelación no es válido o ya fue usado.",
        }
      : {
          title: "Unsubscribed",
          body: "Your subscription has been cancelled. You will no longer receive email alerts.",
          back: "Back to the monitor",
          err: "This unsubscribe link is invalid or was already used.",
        };
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${t.title}</title></head>
<body style="margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#faf9f6;font-family:-apple-system,'Segoe UI',Arial,sans-serif;color:#1a1a1a;">
<div style="max-width:420px;margin:24px;padding:32px;border:1px solid #e5e2da;border-radius:8px;background:#fff;text-align:center;">
  <h1 style="font-family:Georgia,'Times New Roman',serif;font-size:22px;margin:0 0 12px;">${t.title}</h1>
  <p style="font-size:14px;line-height:1.6;color:#555;">${ok ? t.body : t.err}</p>
  <p style="margin-top:20px;"><a href="${SITE_URL}" style="font-size:14px;color:#1a1a1a;">${t.back} →</a></p>
</div></body></html>`;
};

export async function GET(request: NextRequest) {
  const token = request.nextUrl.searchParams.get("token");
  const r = await handleUnsubscribe(token);
  return new NextResponse(PAGE(r.lang, r.ok), {
    status: r.ok ? 200 : r.status,
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
}

export async function POST(request: NextRequest) {
  let token: string | null = request.nextUrl.searchParams.get("token");
  if (!token) {
    try {
      const body = await request.json();
      if (typeof body.token === "string") token = body.token;
    } catch {
      /* form-encoded one-click posts */
    }
  }
  const r = await handleUnsubscribe(token);
  return NextResponse.json({ ok: r.ok, email: r.email }, { status: r.status });
}
