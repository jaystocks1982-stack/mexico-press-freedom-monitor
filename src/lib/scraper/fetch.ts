import Parser from "rss-parser";
import * as cheerio from "cheerio";
import type { AnyNode } from "domhandler";

export interface RawFeedItem {
  title: string;
  link: string;
  pubDate?: string;
  isoDate?: string;
  contentSnippet?: string;
  content?: string;
  /** Best available article image (media:content / media:thumbnail / enclosure / first <img>) */
  imageUrl?: string;
}

export interface ParsedFeed {
  feedTitle?: string;
  items: RawFeedItem[];
}

const parser = new Parser({
  timeout: 10000,
  headers: {
    "User-Agent":
      "Mozilla/5.0 (compatible; MexicoPressFreedomMonitor/1.0; +https://example.org/bot)",
    Accept: "application/rss+xml, application/xml, text/xml, */*",
  },
});

export const UA =
  "Mozilla/5.0 (compatible; MexicoPressFreedomMonitor/1.0; +https://example.org/bot)";

/** Fetch text with a hard timeout; throws on failure. */
export async function fetchText(url: string, timeoutMs = 10000): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      redirect: "follow",
      headers: {
        "User-Agent": UA,
        Accept: "text/html,application/xhtml+xml,application/rss+xml,application/xml;q=0.9,*/*;q=0.8",
      },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

/** Reject tracking pixels, 1x1 spacers and generic platform logos. */
function isValidImageUrl(raw: string | undefined | null, base?: string): raw is string {
  if (!raw) return false;
  try {
    const u = new URL(raw, base);
    if (u.protocol !== "http:" && u.protocol !== "https:") return false;
    const bad = /1x1|pixel|tracker|tracking|spacer|beacon|doubleclick|googlesyndication|gstatic\.com.*(logo|icon)|news\.google\.com.*(logo|icon)/i;
    if (bad.test(u.pathname + u.host)) return false;
    return true;
  } catch {
    return false;
  }
}

function attrNum(v: string | undefined): number | null {
  if (!v) return null;
  const n = parseInt(v, 10);
  return Number.isNaN(n) ? null : n;
}

/**
 * Extract the best image URL for one RSS <item>/<entry> element using cheerio.
 * Priority: media:content (large) → media:thumbnail → image enclosure → first
 * <img> inside content:encoded / description.
 */
function extractImage(el: AnyNode, $: cheerio.CheerioAPI): string | null {
  // media:content (namespaced tag in xmlMode)
  const mediaContents = $(el).find("media\\:content");
  let best: string | null = null;
  let bestArea = 0;
  mediaContents.each((_, mc) => {
    const url = $(mc).attr("url");
    const w = attrNum($(mc).attr("width"));
    const h = attrNum($(mc).attr("height"));
    const area = w && h ? w * h : 0;
    const medium = $(mc).attr("medium");
    if (isValidImageUrl(url) && (medium === "image" || !medium) && area >= bestArea) {
      // skip tiny declared sizes
      if ((w && w < 50) || (h && h < 50)) return;
      best = url;
      bestArea = area || 1;
    }
  });
  if (best) return best;

  const thumb = $(el).find("media\\:thumbnail").first().attr("url");
  if (isValidImageUrl(thumb)) return thumb;

  let enclosureUrl: string | null = null;
  $(el).find("enclosure").each((_, enc) => {
    const type = $(enc).attr("type") ?? "";
    const url = $(enc).attr("url");
    if (type.startsWith("image/") && isValidImageUrl(url) && !enclosureUrl) enclosureUrl = url;
  });
  if (enclosureUrl) return enclosureUrl;

  // first <img> inside content:encoded / description HTML
  const html = $(el).find("content\\:encoded").first().text() || $(el).find("description").first().text();
  if (html) {
    const $img = cheerio.load(html)("img");
    for (const img of $img.toArray()) {
      const src = cheerio.load(html)(img).attr("src");
      const w = attrNum(cheerio.load(html)(img).attr("width"));
      if (isValidImageUrl(src) && !(w && w < 50)) return src;
    }
  }
  return null;
}

/** Parse an RSS/Atom feed: rss-parser for items, cheerio for <source> tags and images. */
export async function parseFeed(url: string, timeoutMs = 12000): Promise<ParsedFeed> {
  const xml = await fetchText(url, timeoutMs);
  const feed = await parser.parseString(xml);

  // index images by item link
  const $ = cheerio.load(xml, { xmlMode: true });
  const imageByLink = new Map<string, string | null>();
  $("item, entry").each((_, el) => {
    const linkEl = $(el).find("link").first();
    const link = (linkEl.attr("href") ?? linkEl.text() ?? "").trim();
    if (!link) return;
    imageByLink.set(link, extractImage(el, $));
  });

  const items: RawFeedItem[] = (feed.items ?? [])
    .filter((it) => it.link && it.title)
    .map((it) => ({
      title: String(it.title).trim(),
      link: String(it.link).trim(),
      pubDate: it.pubDate,
      isoDate: it.isoDate,
      contentSnippet: it.contentSnippet ?? undefined,
      content: it.content ?? undefined,
      imageUrl: imageByLink.get(String(it.link).trim()) ?? undefined,
    }));
  return { feedTitle: feed.title ?? undefined, items };
}

