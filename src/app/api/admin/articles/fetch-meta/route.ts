import { NextRequest, NextResponse } from "next/server";

import * as cheerio from "cheerio";

import { isAdminSession } from "@/lib/supabase/server";

import { normalizeUrl } from "@/lib/scraper/normalize";

import { parsePublishedAt } from "@/lib/publishedAt";

/**
 * GET /api/admin/articles/fetch-meta?url=<article url>
 *
 * Server-side OpenGraph / JSON-LD metadata fetch used by the /admin custom
 * link form to pre-fill title, summary, source name, thumbnail and — when
 * present — article:published_time (converted to a Mexico City date for the
 * Publication Date input). Admin session required; 6s timeout; never throws.
 */

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  if (!(await isAdminSession())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const url = normalizeUrl(request.nextUrl.searchParams.get("url") ?? "");
  if (!url) return NextResponse.json({ error: "url required" }, { status: 400 });

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent": "MexicoPressMonitor/1.0 (+https://www.mexicopressmonitor.org)",
        Accept: "text/html,application/xhtml+xml",
      },
      redirect: "follow",
    });
    clearTimeout(timer);
    if (!res.ok) {
      return NextResponse.json({ error: `fetch failed: HTTP ${res.status}` }, { status: 502 });
    }
    const html = await res.text();
    const $ = cheerio.load(html.slice(0, 500_000));

    const meta = (sel: string) => $(sel).attr("content")?.trim() || null;
    const title =
      meta('meta[property="og:title"]') ??
      meta('meta[name="twitter:title"]') ??
      ($("title").first().text()?.trim() || null);
    const summary =
      meta('meta[property="og:description"]') ??
      meta('meta[name="description"]') ??
      meta('meta[name="twitter:description"]');
    const siteName = meta('meta[property="og:site_name"]');
    const image = meta('meta[property="og:image"]') ?? meta('meta[name="twitter:image"]');
    const publishedRaw =
      meta('meta[property="article:published_time"]') ??
      meta('meta[name="date"]') ??
      $('time[datetime]').first().attr("datetime") ??
      null;
    const publishedAt = publishedRaw ? parsePublishedAt(publishedRaw) : null;

    return NextResponse.json({ ok: true, meta: { title, summary, siteName, image, publishedAt } });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return NextResponse.json({ error: `fetch failed: ${msg}` }, { status: 502 });
  }
}
