import { fetchText, UA } from "./scraper/fetch";
import { isGoogleNewsUrl } from "./scraper/normalize";

/**
 * Resolve a Google News RSS wrapper URL to the direct publisher article URL.
 *
 * Two token kinds exist:
 *  - legacy: the base64-decoded article ID itself contains an http(s) URL;
 *  - opaque ("AU_yqL…"): fetch the article HTML page, read data-n-a-sg /
 *    data-n-a-ts, then POST them to DotsSplashUi batchexecute
 *    (rpcids=Fbv4je, garturlreq) and read garturlres.
 *
 * Falls back to rawUrl on any failure. Requests are paced (~400ms) to stay
 * polite. Server-only module.
 */

let lastCall = 0;
const MIN_GAP_MS = 400;

async function pace(): Promise<void> {
  const now = Date.now();
  const wait = MIN_GAP_MS - (now - lastCall);
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  lastCall = Date.now();
}

function unescapeUrl(u: string): string {
  return u.replace(/\\\//g, "/").replace(/\\u002F/gi, "/").replace(/\\u0026/gi, "&");
}

export async function resolveArticleUrl(rawUrl: string): Promise<string> {
  if (!isGoogleNewsUrl(rawUrl)) return rawUrl;

  const m = rawUrl.match(/news\.google\.com\/(?:__i\/)?rss\/(?:rd\/)?articles\/([^?]+)/);
  const id = m?.[1];
  if (!id) return rawUrl;

  // 1) legacy token: base64-decoded ID contains a direct URL
  try {
    const decoded = Buffer.from(id, "base64url").toString("utf8");
    const direct = decoded.match(/https?:\/\/[^\s"']+/);
    if (direct) return unescapeUrl(direct[0]);
  } catch {
    /* not base64 — opaque token, continue */
  }

  // 2) opaque token: DotsSplashUi batchexecute (garturlreq → garturlres)
  try {
    const pageUrl = `https://news.google.com/articles/${id}?hl=es-419&gl=MX&ceid=MX:es-419`;
    await pace();
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 5000);
    const page = await fetch(pageUrl, {
      signal: ctrl.signal,
      headers: { "User-Agent": UA },
    });
    const html = await page.text();
    const cookies = (page.headers.getSetCookie?.() ?? [])
      .map((c) => c.split(";")[0])
      .join("; ");
    clearTimeout(timer);
    const sg = html.match(/data-n-a-sg="([^"]+)"/)?.[1];
    const ts = html.match(/data-n-a-ts="([^"]+)"/)?.[1];
    if (!sg || !ts) return rawUrl;

    await pace();
    const inner = JSON.stringify(JSON.stringify([sg, ts, null, "generic"]));
    const fReq = `[[["Fbv4je",${inner},null,"generic"]]]`;
    const res = await fetch("https://news.google.com/_/DotsSplashUi/data/batchexecute", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8",
        "User-Agent": UA,
        Referer: pageUrl,
        Cookie: cookies,
      },
      body: `f.req=${encodeURIComponent(fReq)}`,
    });
    if (!res.ok) return rawUrl;
    const text = await res.text();
    // find the Fbv4je (garturlreq) response segment and its garturlres URL
    const segIdx = text.indexOf("Fbv4je");
    const seg = segIdx >= 0 ? text.slice(segIdx, segIdx + 4000) : text;
    const urlMatch = seg.match(/https?:\\?\/\\?\/(?!news\.google\.com)[^"\\\s]+/);
    if (urlMatch) return unescapeUrl(urlMatch[0]);
    return rawUrl;
  } catch {
    return rawUrl;
  }
}
