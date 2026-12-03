import { Resend } from "resend";
import type { Article, Lang } from "./types";

/**
 * Server-only Resend helpers. Never import from a client component.
 */

export const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.mexicopressmonitor.org";

export const FROM_EMAIL =
  process.env.RESEND_FROM_EMAIL ??
  "Mexico Press Freedom Monitor <digest@alerts.mexicopressmonitor.org>";

let resend: Resend | null = null;

export function getResend(): Resend | null {
  const key = process.env.RESEND_API_KEY;
  if (!key) return null;
  if (!resend) resend = new Resend(key);
  return resend;
}

export function unsubscribeUrl(token: string): string {
  return `${SITE_URL}/api/unsubscribe?token=${encodeURIComponent(token)}`;
}

type SubLang = Lang | "both";

const STR = {
  en: {
    confirmSubject: "Confirm your press-freedom alerts — Mexico Press Freedom Monitor",
    confirmTitle: "You're subscribed",
    confirmBody:
      "Thanks for subscribing to the Mexico Press Freedom Monitor. You'll receive a daily digest of new coverage on press freedom, attacks on journalists, censorship, surveillance and media safety in Mexico.",
    confirmNote: "You can unsubscribe at any time with the link below.",
    digestSubject: "Daily digest — press freedom in Mexico",
    digestTitle: "Mexico Press Freedom Monitor — Daily Digest",
    digestIntro: "New stories in the last 24 hours:",
    empty: "No new stories in this window.",
    viewSite: "Open the monitor",
    unsubscribe: "Unsubscribe",
    stateLabel: "State",
  },
  both: {
    confirmSubject:
      "Confirm your alerts · Confirma tus alertas — Mexico Press Freedom Monitor",
    confirmTitle: "You're subscribed · Ya estás suscrito/a",
    confirmBody:
      "Thanks for subscribing / Gracias por suscribirte. You'll receive a bilingual daily digest of press freedom in Mexico. / Recibirás un resumen diario bilingüe sobre la libertad de prensa en México.",
    confirmNote:
      "Unsubscribe anytime. / Puedes cancelar en cualquier momento.",
    digestSubject:
      "Daily digest · Resumen diario — press freedom in Mexico / libertad de prensa en México",
    digestTitle: "Mexico Press Freedom Monitor · Monitor de Libertad de Prensa en México",
    digestIntro:
      "New stories in the last 24 hours (EN + ES): / Nuevas notas en las últimas 24 horas (EN + ES):",
    empty: "No new stories in this window. / No hay notas nuevas en este periodo.",
    viewSite: "Open the monitor · Abrir el monitor",
    unsubscribe: "Unsubscribe · Cancelar suscripción",
    stateLabel: "State · Estado",
  },
  es: {
    confirmSubject: "Confirma tus alertas de libertad de prensa — Monitor de Libertad de Prensa en México",
    confirmTitle: "Ya estás suscrito/a",
    confirmBody:
      "Gracias por suscribirte al Monitor de Libertad de Prensa en México. Recibirás un resumen diario de las nuevas noticias sobre libertad de prensa, ataques a periodistas, censura, vigilancia digital y seguridad de los medios en México.",
    confirmNote: "Puedes cancelar tu suscripción en cualquier momento con el enlace de abajo.",
    digestSubject: "Resumen diario — libertad de prensa en México",
    digestTitle: "Monitor de Libertad de Prensa en México — Resumen diario",
    digestIntro: "Nuevas notas en las últimas 24 horas:",
    empty: "No hay notas nuevas en este periodo.",
    viewSite: "Abrir el monitor",
    unsubscribe: "Cancelar suscripción",
    stateLabel: "Estado",
  },
} as const;

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

const PAGE = (title: string, body: string) => `<!doctype html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title></head>
<body style="margin:0;padding:0;background:#faf9f6;font-family:-apple-system,'Segoe UI',Arial,sans-serif;color:#1a1a1a;">
<div style="max-width:600px;margin:0 auto;padding:24px 16px;">
  <div style="border:1px solid #e5e2da;border-radius:8px;background:#ffffff;padding:24px;">
    ${body}
  </div>
  <p style="text-align:center;font-size:12px;color:#8a8a8a;margin-top:16px;">
    <a href="${SITE_URL}" style="color:#8a8a8a;">${esc(SITE_URL.replace(/^https?:\/\//, ""))}</a>
  </p>
</div>
</body></html>`;

export function confirmationEmail(lang: SubLang, token: string) {
  const t = STR[lang] ?? STR.es;
  const body = `
    <h1 style="font-family:Georgia,'Times New Roman',serif;font-size:22px;margin:0 0 12px;">${esc(t.confirmTitle)}</h1>
    <p style="font-size:14px;line-height:1.6;margin:0 0 12px;">${esc(t.confirmBody)}</p>
    <p style="font-size:12px;color:#8a8a8a;">${esc(t.confirmNote)}</p>
    <p style="margin-top:20px;">
      <a href="${unsubscribeUrl(token)}" style="font-size:13px;color:#8a8a8a;">${esc(t.unsubscribe)}</a>
    </p>`;
  return { subject: t.confirmSubject, html: PAGE(t.confirmTitle, body) };
}

export function digestEmail(lang: SubLang, articles: Article[], token: string | null) {
  const t = STR[lang] ?? STR.es;
  const items = articles
    .map((a) => {
      const badge = a.state
        ? `<span style="display:inline-block;font-size:11px;border:1px solid #ddd;border-radius:999px;padding:1px 8px;margin-left:6px;color:#555;">${esc(a.state === "Nacional" ? (lang === "es" ? "Nacional" : "National") : a.state)}</span>`
        : "";
      const langTag = `<span style="display:inline-block;font-size:11px;font-weight:700;border:1px solid #ccc;border-radius:4px;padding:0 5px;margin-left:6px;color:#555;">${a.language.toUpperCase()}</span>`;
      const time = new Date(a.published_at).toLocaleString(lang === "es" ? "es-MX" : "en-US", {
        dateStyle: "medium",
        timeStyle: "short",
      });
      return `
      <div style="border-top:1px solid #eee;padding:14px 0;">
        <a href="${esc(a.url)}" style="font-family:Georgia,'Times New Roman',serif;font-size:16px;font-weight:600;color:#1a1a1a;text-decoration:none;">${esc(a.title)}</a>
        <div style="font-size:12px;color:#8a8a8a;margin-top:4px;">
          ${esc(a.source_name)} · ${esc(time)}${badge}${langTag}
        </div>
      </div>`;
    })
    .join("");
  const list = articles.length > 0 ? items : `<p style="font-size:14px;color:#8a8a8a;">${esc(t.empty)}</p>`;
  const unsub = token
    ? `<p style="margin-top:20px;"><a href="${unsubscribeUrl(token)}" style="font-size:13px;color:#8a8a8a;">${esc(t.unsubscribe)}</a></p>`
    : "";
  const body = `
    <h1 style="font-family:Georgia,'Times New Roman',serif;font-size:22px;margin:0 0 12px;">${esc(t.digestTitle)}</h1>
    <p style="font-size:14px;line-height:1.6;color:#444;margin:0 0 8px;">${esc(t.digestIntro)}</p>
    ${list}
    <p style="margin-top:20px;">
      <a href="${SITE_URL}" style="display:inline-block;background:#1a1a1a;color:#faf9f6;font-size:14px;padding:10px 18px;border-radius:6px;text-decoration:none;">${esc(t.viewSite)}</a>
    </p>
    ${unsub}`;
  return { subject: t.digestSubject, html: PAGE(t.digestTitle, body) };
}

export type { SubLang };
