import type { SupabaseClient } from "@supabase/supabase-js";
import { sendNotification, setVapidDetails } from "web-push";

import type { Article } from "./types";

/**
 * Web Push helpers for opt-in desktop alerts.
 * Pure payload builders are unit-tested (scripts/push.test.ts); the sender
 * never throws so a push failure can never break article ingestion.
 */

/** At 5+ new articles in one run, send a single summary notification instead. */
export const BURST_THRESHOLD = 5;

export const SITE_URL = "https://www.mexicopressmonitor.org";

export interface PushPayload {
  title: string;
  body: string;
  url: string;
  icon?: string;
  badge?: string;
  image?: string;
  tag?: string;
}

type PushLang = "en" | "es";

/** Headline in the subscriber's preferred language (fallback to original). */
export function headlineFor(article: Article, lang: PushLang): string {
  if (lang === "en") return article.title_en?.trim() || article.title;
  return article.title_es?.trim() || article.title;
}

/** Single-article notification payload, localized. Pure. */
export function buildArticlePayload(article: Article, lang: PushLang): PushPayload {
  const site = lang === "es" ? "Monitor de Libertad de Prensa" : "Mexico Press Freedom Monitor";
  const payload: PushPayload = {
    title: `${site} · ${article.source_name}`,
    body: headlineFor(article, lang),
    url: article.url,
    icon: "/og-logo.png",
    badge: "/og-logo.png",
    tag: article.url,
  };
  // only include a banner image when it's a valid https URL (Chrome/Edge/
  // Android show it; Firefox degrades to icon + text)
  if (typeof article.image_url === "string" && /^https:\/\//i.test(article.image_url)) {
    payload.image = article.image_url;
  }
  return payload;
}

/** Burst summary notification payload (5+ new headlines at once). Pure. */
export function buildSummaryPayload(count: number, lang: PushLang): PushPayload {
  return {
    title: lang === "es" ? "Monitor de Libertad de Prensa" : "Mexico Press Freedom Monitor",
    body:
      lang === "es"
        ? `${count} nuevos titulares sobre libertad de prensa`
        : `${count} new press freedom headlines`,
    url: SITE_URL,
    icon: "/og-logo.png",
    badge: "/og-logo.png",
    tag: "mpfm-summary",
  };
}

/** True when a run produced enough new articles to warrant a summary. Pure. */
export function shouldSummarize(newCount: number): boolean {
  return newCount >= BURST_THRESHOLD;
}

/** Push service says the subscription is gone (delete the row). Pure. */
export function isGoneStatus(statusCode: unknown): boolean {
  return statusCode === 404 || statusCode === 410;
}

export interface PushSendResult {
  sent: number;
  failed: number;
  removed: number;
  subscribers: number;
  skipped: string | null;
}

/**
 * Send notifications for genuinely NEW articles to all subscribers.
 * - Missing VAPID env → skipped (never throws).
 * - 5+ articles → one localized summary notification per subscriber.
 * - 404/410 from the push service → subscription row deleted.
 */
export async function sendNewHeadlineNotifications(
  supabase: SupabaseClient,
  articles: Article[]
): Promise<PushSendResult> {
  const zero: PushSendResult = { sent: 0, failed: 0, removed: 0, subscribers: 0, skipped: null };
  try {
    if (!articles || articles.length === 0) return { ...zero, skipped: "no new articles" };
    const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
    const privateKey = process.env.VAPID_PRIVATE_KEY;
    const subject = process.env.VAPID_SUBJECT || "mailto:alerts@mexicopressmonitor.org";
    if (!publicKey || !privateKey) {
      return { ...zero, skipped: "VAPID keys not configured (NEXT_PUBLIC_VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY)" };
    }

    const { data: subs, error } = await supabase
      .from("push_subscriptions")
      .select("id,endpoint,p256dh,auth,lang");
    if (error) return { ...zero, skipped: `query failed: ${error.message}` };
    const list = subs ?? [];
    if (list.length === 0) return { ...zero, skipped: "no subscribers" };

    setVapidDetails(subject, publicKey, privateKey);

    const summarize = shouldSummarize(articles.length);
    const first = articles[0];
    let sent = 0;
    let failed = 0;
    let removed = 0;

    await Promise.all(
      list.map(async (sub) => {
        const lang: PushLang = sub.lang === "es" ? "es" : "en";
        const payload = summarize ? buildSummaryPayload(articles.length, lang) : buildArticlePayload(first, lang);
        try {
          await sendNotification(
            { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
            JSON.stringify(payload)
          );
          sent++;
        } catch (e) {
          const statusCode = (e as { statusCode?: number })?.statusCode;
          if (isGoneStatus(statusCode)) {
            await supabase.from("push_subscriptions").delete().eq("id", sub.id);
            removed++;
          } else {
            failed++;
            console.error(`[push] send failed (${statusCode ?? "?"}):`, e instanceof Error ? e.message : e);
          }
        }
      })
    );

    return { sent, failed, removed, subscribers: list.length, skipped: null };
  } catch (e) {
    // never break ingestion
    console.error("[push] fatal (ignored):", e);
    return { ...zero, skipped: e instanceof Error ? e.message : String(e) };
  }
}
