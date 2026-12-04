import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getSessionEmail, isAdminSession } from "@/lib/supabase/server";
import { digestEmail, getResend, unsubscribeUrl, FROM_EMAIL, type SubLang } from "@/lib/email";
import type { Article } from "@/lib/types";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Daily digest / breaking-alert sender.
 * Auth: `Authorization: Bearer <CRON_SECRET>` (GitHub Actions / Vercel cron)
 * OR an active admin session (the "Send Test Digest Now" button).
 *
 * Manual test mode (`?test=1` or `?force=1`, admin session required):
 *   - always sends to the admin's own email, regardless of subscription or
 *     verified status;
 *   - falls back to the 5 most recent articles when the 24h window is empty.
 *
 * Window: since the last non-test digest, or the past 24h if none.
 * Skips (production only) when zero new articles were published in the window.
 */
async function handle(request: NextRequest) {
  const authHeader = request.headers.get("authorization");
  const cronSecret = process.env.CRON_SECRET;
  const bearerOk = !!cronSecret && authHeader === `Bearer ${cronSecret}`;
  const sessionEmail = await getSessionEmail();
  const adminOk = !!sessionEmail && (await isAdminSession());
  const isTest =
    request.nextUrl.searchParams.get("test") === "1" ||
    request.nextUrl.searchParams.get("force") === "1";

  if (!bearerOk && !adminOk) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (isTest && !adminOk) {
    return NextResponse.json({ error: "Test digests require an admin session" }, { status: 403 });
  }

  const resend = getResend();
  if (!resend) {
    return NextResponse.json(
      {
        ok: false,
        error: "RESEND_API_KEY is not configured on the server",
        from: FROM_EMAIL,
        resendConfigured: false,
      },
      { status: 500 }
    );
  }

  const supabase = createAdminClient();

  // window: last non-test digest, else past 24h
  let windowStart = new Date(Date.now() - 24 * 3600 * 1000);
  if (!isTest) {
    const { data: lastSend } = await supabase
      .from("alert_sends")
      .select("sent_at")
      .eq("test", false)
      .order("sent_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (lastSend) windowStart = new Date(lastSend.sent_at as string);
  }

  let news: Article[] = [];
  const { data: articles, error: artErr } = await supabase
    .from("articles")
    .select("*")
    .eq("is_hidden", false)
    .gte("published_at", windowStart.toISOString())
    .order("is_featured", { ascending: false })
    .order("published_at", { ascending: false })
    .limit(50);
  if (artErr) {
    return NextResponse.json({ ok: false, error: artErr.message }, { status: 500 });
  }
  news = (articles ?? []) as Article[];

  // test mode: fall back to the 5 most recent articles when the window is empty
  if (isTest && news.length === 0) {
    const { data: fallback } = await supabase
      .from("articles")
      .select("*")
      .eq("is_hidden", false)
      .order("published_at", { ascending: false })
      .limit(5);
    news = (fallback ?? []) as Article[];
  }

  if (!isTest && news.length === 0) {
    return NextResponse.json({
      ok: true,
      sent: 0,
      recipientsMatched: 0,
      articles: 0,
      windowStart: windowStart.toISOString(),
      from: FROM_EMAIL,
      reason: "no-new-articles",
    });
  }

  // recipients: language groups — EN digest: .in("language", ["en","both"]),
  // ES digest: .in("language", ["es","both"]); "both" gets the combined digest.
  let recipients: Array<{ email: string; language: SubLang; unsubscribe_token: string | null }>;
  if (isTest) {
    // admin test: send to the admin's own email even without a subscription
    // row or verified flag; use their stored preference if present
    const { data: self } = await supabase
      .from("alert_subscriptions")
      .select("language,unsubscribe_token")
      .eq("email", sessionEmail as string)
      .maybeSingle();
    const pref = (self?.language as string) ?? "both";
    recipients = [
      {
        email: sessionEmail as string,
        language: pref === "en" || pref === "es" ? pref : "both",
        unsubscribe_token: (self?.unsubscribe_token as string | null) ?? null,
      },
    ];
  } else {
    const { data: subs, error: subErr } = await supabase
      .from("alert_subscriptions")
      .select("email,language,unsubscribe_token")
      .eq("active", true)
      .in("language", ["en", "es", "both"]);
    if (subErr) {
      return NextResponse.json({ ok: false, error: subErr.message }, { status: 500 });
    }
    recipients = (subs ?? []) as typeof recipients;
  }

  let sent = 0;
  const failed: string[] = [];
  let matchedWithArticles = 0;
  for (const r of recipients) {
    const lang: SubLang = r.language === "en" ? "en" : r.language === "both" ? "both" : "es";
    const list = lang === "both" ? news : news.filter((a) => a.language === lang);
    if (list.length === 0) continue;
    matchedWithArticles++;
    const { subject, html } = digestEmail(lang, list, r.unsubscribe_token);
    try {
      const { error: sendErr } = await resend.emails.send({
        from: FROM_EMAIL,
        to: r.email,
        subject,
        html,
        headers:
          r.unsubscribe_token != null
            ? { "List-Unsubscribe": `<${unsubscribeUrl(r.unsubscribe_token)}>` }
            : undefined,
      });
      if (sendErr) failed.push(`${r.email}: ${sendErr.message}`);
      else sent++;
    } catch (e) {
      failed.push(`${r.email}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  if (!isTest) {
    await supabase.from("alert_sends").insert({
      recipients: sent,
      articles_count: news.length,
      test: false,
    });
  }

  return NextResponse.json({
    ok: true,
    test: isTest,
    sent,
    failed,
    recipientsMatched: recipients.length,
    recipientsWithArticles: matchedWithArticles,
    articles: news.length,
    windowStart: windowStart.toISOString(),
    from: FROM_EMAIL,
    resendConfigured: true,
  });
}

/** Wrap the handler so any unexpected failure returns descriptive JSON, never a bare 500. */
async function safeHandle(request: NextRequest) {
  try {
    return await handle(request);
  } catch (e) {
    return NextResponse.json(
      {
        ok: false,
        error: e instanceof Error ? e.message : String(e),
        route: "/api/alerts/send",
      },
      { status: 500 }
    );
  }
}

export async function GET(request: NextRequest) {
  return safeHandle(request);
}

export async function POST(request: NextRequest) {
  return safeHandle(request);
}
