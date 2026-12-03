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
  /** Publisher name parsed from the Google News <source> tag, when present. */
  sourceTitle?: string;
  sourceUrl?: string;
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

  // index images + <source> tags by item link
  const $ = cheerio.load(xml, { xmlMode: true });
  const metaByLink = new Map<string, { imageUrl: string | null; sourceTitle: string | null; sourceUrl: string | null }>();
  $("item, entry").each((_, el) => {
    const linkEl = $(el).find("link").first();
    const link = (linkEl.attr("href") ?? linkEl.text() ?? "").trim();
    if (!link) return;
    const sourceEl = $(el).find("source").first();
    metaByLink.set(link, {
      imageUrl: extractImage(el, $),
      sourceTitle: sourceEl.text().trim() || null,
      sourceUrl: sourceEl.attr("url") ?? null,
    });
  });

  const items: RawFeedItem[] = (feed.items ?? [])
    .filter((it) => it.link && it.title)
    .map((it) => {
      const meta = metaByLink.get(String(it.link).trim());
      const anyItem = it as Record<string, unknown>;
      const source = anyItem["source"] as { "#text"?: string; $?: { url?: string } } | undefined;
      return {
        title: String(it.title).trim(),
        link: String(it.link).trim(),
        pubDate: it.pubDate,
        isoDate: it.isoDate,
        contentSnippet: it.contentSnippet ?? undefined,
        content: it.content ?? undefined,
        imageUrl: meta?.imageUrl ?? undefined,
        sourceTitle: meta?.sourceTitle ?? source?.["#text"]?.trim() ?? undefined,
        sourceUrl: meta?.sourceUrl ?? source?.$?.url ?? undefined,
      };
    });
  return { feedTitle: feed.title ?? undefined, items };
}

/**
 * Lightweight resolution of a Google News RSS redirect link.
 * Fetches the redirect page and extracts the canonical publisher URL
 * (link[rel=canonical] / og:url / amp link). Falls back to null when blocked.
 */
export async function resolveGoogleNewsRedirect(
  googleUrl: string,
  timeoutMs = 6000
): Promise<{ canonicalUrl: string | null; publisherName: string | null }> {
  try {
    const html = await fetchText(googleUrl, timeoutMs);
    const $ = cheerio.load(html);
    const canonical =
      $('link[rel="canonical"]').attr("href") ??
      $('meta[property="og:url"]').attr("content") ??
      $('link[rel="amphtml"]').attr("href") ??
      null;
    const publisher =
      $('meta[property="og:site_name"]').attr("content") ??
      $('meta[name="publisher"]').attr("content") ??
      null;
    return { canonicalUrl: canonical, publisherName: publisher };
  } catch {
    return { canonicalUrl: null, publisherName: null };
  }
}

/**
 * Extract a thumbnail from a publisher's article page: og:image → twitter:image →
 * first meaningful <img> in the body. Returns null when blocked or absent.
 * Used for Google News items, whose RSS entries carry no media:content.
 */
export async function extractPageImage(
  pageUrl: string,
  timeoutMs = 6000
): Promise<string | null> {
  try {
    const html = await fetchText(pageUrl, timeoutMs);
    const $ = cheerio.load(html);
    const og =
      $('meta[property="og:image"]').attr("content") ??
      $('meta[name="og:image"]').attr("content") ??
      $('meta[property="og:image:url"]').attr("content");
    if (isValidImageUrl(og, pageUrl)) return new URL(og!, pageUrl).toString();
    const tw =
      $('meta[name="twitter:image"]').attr("content") ??
      $('meta[property="twitter:image"]').attr("content");
    if (isValidImageUrl(tw, pageUrl)) return new URL(tw!, pageUrl).toString();
    const img = $("article img, main img, [class*='content'] img, img").first();
    const src = img.attr("src") ?? img.attr("data-src");
    if (isValidImageUrl(src, pageUrl)) return new URL(src!, pageUrl).toString();
    return null;
  } catch {
    return null;
  }
}

/** Known publisher labels by domain (used when the RSS <source> tag is missing). */
const PUBLISHER_BY_DOMAIN: Record<string, string> = {
  "eluniversal.com.mx": "El Universal",
  "animalpolitico.com": "Animal Político",
  "grupoanimal.mx": "Animal Político",
  "proceso.com.mx": "Proceso",
  "jornada.com.mx": "La Jornada",
  "sinembargo.mx": "SinEmbargo",
  "aristeguinoticias.com": "Aristegui Noticias",
  "lasillarota.com": "La Silla Rota",
  "elfinanciero.com.mx": "El Financiero",
  "eleconomista.com.mx": "El Economista",
  "sdpnoticias.com": "SDP Noticias",
  "nmas.com.mx": "N+",
  "riodoce.mx": "RíoDoce",
  "zetatijuana.com": "Zeta Tijuana",
  "piedepagina.mx": "Pie de Página",
  "cpj.org": "CPJ",
  "rsf.org": "RSF",
  "oas.org": "IACHR / CIDH",
  "unhcr.org": "UNHCR / ACNUR",
  "acnur.org": "UNHCR / ACNUR",
  "eeas.europa.eu": "European Union",
  "sipiapa.org": "SIP / IAPA",
  "nytimes.com": "New York Times",
  "latimes.com": "Los Angeles Times",
  "washingtonpost.com": "The Washington Post",
  "apnews.com": "Associated Press",
  "theguardian.com": "The Guardian",
  "latamjournalismreview.org": "Knight Center",
  "articulo19.org": "Artículo 19 México",
  "propuestacivica.org.mx": "Propuesta Cívica",
  "cimacnoticias.com.mx": "CIMAC",
};

/** Derive a clean publisher name from a canonical URL. */
export function publisherFromUrl(url: string): string | null {
  try {
    const host = new URL(url).hostname.replace(/^www\./, "");
    if (PUBLISHER_BY_DOMAIN[host]) return PUBLISHER_BY_DOMAIN[host];
    for (const [domain, name] of Object.entries(PUBLISHER_BY_DOMAIN)) {
      if (host.endsWith("." + domain)) return name;
    }
    // generic prettify: "www.example.com.mx" -> "Example"
    const parts = host.split(".");
    const base = parts.length > 2 ? parts[parts.length - 3] : parts[0];
    if (!base || base.length < 3) return null;
    return base.charAt(0).toUpperCase() + base.slice(1);
  } catch {
    return null;
  }
}

/** Extract a publisher name from a Google News item title suffix "… - Publisher". */
export function publisherFromGoogleTitle(title: string): string | null {
  const m = title.match(/\s[-–—]\s([^-–—]{2,60})$/);
  return m ? m[1].trim() : null;
}

/** Strip the " - Publisher" suffix from a Google News item title. */
export function cleanGoogleTitle(title: string): string {
  return title.replace(/\s[-–—]\s[^-–—]{2,60}$/, "").trim() || title;
}

/** Run async tasks with a concurrency limit. */
export async function mapPool<T, R>(
  items: T[],
  limit: number,
  fn: (item: T) => Promise<R>
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let i = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (i < items.length) {
      const idx = i++;
      results[idx] = await fn(items[idx]);
    }
  });
  await Promise.all(workers);
  return results;
}
