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

const IMAGE_EXT = /\.(jpe?g|png|webp|gif|avif)(\?|#|$)/i;

/**
 * Validate + normalize a candidate image URL. Returns the clean https:// URL
 * or null. Protocol-relative URLs are upgraded to https:// via the base;
 * http:// is upgraded to https://; data: URIs, tracking pixels, 1x1 spacers
 * and generic platform logos are rejected.
 */
export function sanitizeImageUrl(raw: string | undefined | null, base?: string): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.startsWith("data:")) return null;
  try {
    const u = new URL(trimmed, base);
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    const bad = /1x1|pixel|tracker|tracking|spacer|beacon|doubleclick|googlesyndication|logo|icon/i;
    if (bad.test(u.pathname)) return null;
    const badHost = /doubleclick|googlesyndication|news\.google\.com/i;
    if (badHost.test(u.host)) return null;
    u.protocol = "https:";
    return u.toString();
  } catch {
    return null;
  }
}

function isValidImageUrl(raw: string | undefined | null, base?: string): raw is string {
  return sanitizeImageUrl(raw, base) !== null;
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
    const isImage = type.startsWith("image/") || (url ? IMAGE_EXT.test(url) : false);
    if (isImage && isValidImageUrl(url) && !enclosureUrl) enclosureUrl = sanitizeImageUrl(url);
  });
  if (enclosureUrl) return enclosureUrl;

  // first <img> inside content:encoded / description HTML
  const html = $(el).find("content\\:encoded").first().text() || $(el).find("description").first().text();
  if (html) {
    const $h = cheerio.load(html);
    for (const img of $h("img").toArray()) {
      const src = $h(img).attr("src") ?? $h(img).attr("data-src");
      const w = attrNum($h(img).attr("width"));
      const clean = sanitizeImageUrl(src);
      if (clean && !(w && w < 50)) return clean;
    }
  }
  return null;
}

/** Extract a per-link image map from raw feed XML (exported for tests). */
export function extractImagesFromFeedXml(xml: string): Map<string, string | null> {
  const $ = cheerio.load(xml, { xmlMode: true });
  const imageByLink = new Map<string, string | null>();
  $("item, entry").each((_, el) => {
    const linkEl = $(el).find("link").first();
    const link = (linkEl.attr("href") ?? linkEl.text() ?? "").trim();
    if (link) imageByLink.set(link, extractImage(el, $));
  });
  return imageByLink;
}

/** Pull the best social image out of an article HTML page (og/twitter meta). */
export function ogImageFromHtml(html: string, base?: string): string | null {
  const $ = cheerio.load(html);
  const candidates = [
    $('meta[property="og:image"]').attr("content"),
    $('meta[property="og:image:secure_url"]').attr("content"),
    $('meta[name="twitter:image"]').attr("content"),
    $('meta[name="twitter:image:src"]').attr("content"),
  ];
  for (const c of candidates) {
    const clean = sanitizeImageUrl(c, base);
    if (clean) return clean;
  }
  return null;
}

/**
 * Lightweight fallback: fetch an article page (short timeout) and extract its
 * og:image / twitter:image. Never throws — returns null on any failure.
 */
export async function fetchOgImage(url: string, timeoutMs = 3000): Promise<string | null> {
  try {
    const html = await fetchText(url, timeoutMs);
    return ogImageFromHtml(html, url);
  } catch {
    return null;
  }
}

/** Parse an RSS/Atom feed: rss-parser for items, cheerio for <source> tags and images. */
export async function parseFeed(url: string, timeoutMs = 12000): Promise<ParsedFeed> {
  const xml = await fetchText(url, timeoutMs);
  const feed = await parser.parseString(xml);

  // index images by item link
  const imageByLink = extractImagesFromFeedXml(xml);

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

/** Known publisher labels by domain (used for GDELT/Bing attribution). */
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
  "excelsior.com.mx": "Excélsior",
  "milenio.com": "Milenio",
  "24-horas.mx": "24 Horas",
  "sdpnoticias.com": "SDP Noticias",
  "nmas.com.mx": "N+",
  "riodoce.mx": "RíoDoce",
  "zetatijuana.com": "Zeta Tijuana",
  "piedepagina.mx": "Pie de Página",
  "quintoelab.org": "Quinto Elemento Lab",
  "zonadocs.mx": "ZonaDocs",
  "contralinea.com.mx": "Contralínea",
  "r3d.mx": "R3D",
  "informador.mx": "El Informador",
  "vanguardia.com.mx": "Vanguardia",
  "elsiglodetorreon.com.mx": "El Siglo de Torreón",
  "yucatan.com.mx": "Diario de Yucatán",
  "diario.mx": "Diario de Juárez",
  "diariodexalapa.com": "Diario de Xalapa",
  "elimparcial.com": "El Imparcial",
  "cpj.org": "CPJ",
  "rsf.org": "RSF",
  "oas.org": "IACHR / CIDH",
  "unhcr.org": "UNHCR / ACNUR",
  "acnur.org": "UNHCR / ACNUR",
  "eeas.europa.eu": "European Union",
  "sipiapa.org": "SIP / IAPA",
  "articulo19.org": "Artículo 19 México",
  "cimacnoticias.com.mx": "CIMAC",
  "propuestacivica.org.mx": "Propuesta Cívica",
  "latamjournalismreview.org": "Knight Center",
  "nytimes.com": "New York Times",
  "latimes.com": "Los Angeles Times",
  "washingtonpost.com": "The Washington Post",
  "apnews.com": "Associated Press",
  "theguardian.com": "The Guardian",
  "mexiconewsdaily.com": "Mexico News Daily",
  "infobae.com": "Infobae",
  "reforma.com": "Reforma",
  "elnorte.com": "El Norte",
  "noroeste.com.mx": "Noroeste",
  "debate.com.mx": "Debate",
  "nexos.com.mx": "Nexos",
  "letraslibres.com": "Letras Libres",
  "oem.com.mx": "OEM",
  "proyectopuente.com.mx": "Proyecto Puente",
  "alianzademediosmx.org": "Alianza de Medios MX",
  "territorialmedios.mx": "Territorial",
  "raichali.com": "Raíchali",
  "laverdadjuarez.com": "La Verdad Juárez",
  "revistaespejo.com": "Revista Espejo",
  "amapolaperiodismo.com": "Amapola Periodismo",
  "pagina3.mx": "Página 3",
  "istmopress.com.mx": "Istmo Press",
  "ladobe.com.mx": "LADO B",
  "chiapasparalelo.com": "Chiapas Paralelo",
  "poplab.mx": "Pop Lab",
  "perimetral.press": "Perimetral",
  "letrafria.com": "Letra Fría",
  "elefanteblanco.mx": "Elefante Blanco",
};

/** OEM regional paper slugs (oem.com.mx/<slug>/…) → human-readable outlet names. */
const OEM_PAPER_NAMES: Record<string, string> = {
  elsoldemexico: "El Sol de México",
  elsoldesinaloa: "El Sol de Sinaloa",
  elsoldeacapulco: "El Sol de Acapulco",
  elsoldezacatecas: "El Sol de Zacatecas",
  elsoldetoluca: "El Sol de Toluca",
  elsoldelapaz: "El Sol de La Paz",
  elsoldehidalgo: "El Sol de Hidalgo",
  elsoldepuebla: "El Sol de Puebla",
  elsoldequeretaro: "El Sol de Querétaro",
  elsoldetijuana: "El Sol de Tijuana",
  elsoldemorelia: "El Sol de Morelia",
  elsoldeoaxaca: "El Sol de Oaxaca",
  elsoldeguanajuato: "El Sol de Guanajuato",
  elsoldeveracruz: "El Sol de Veracruz",
  diariodexalapa: "Diario de Xalapa",
  elheraldodejuarez: "El Heraldo de Juárez",
  elheraldodetabasco: "El Heraldo de Tabasco",
  elheraldodechihuahua: "El Heraldo de Chihuahua",
  elheraldodetampico: "El Heraldo de Tampico",
  "esto.com.mx": "ESTO",
  deportes: "ESTO Deportes",
};

function prettifySlug(slug: string): string {
  return slug
    .split(/[-_]/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

/** Derive a clean publisher name from a canonical URL. For oem.com.mx paths,
 *  map the first path segment to the regional paper (e.g. elsoldesinaloa →
 *  "El Sol de Sinaloa"). */
export function publisherFromUrl(url: string): string | null {
  try {
    const u = new URL(url);
    const host = u.hostname.replace(/^www\./, "");
    if (host === "oem.com.mx" || host.endsWith(".oem.com.mx")) {
      const seg = u.pathname.split("/").filter(Boolean)[0] ?? "";
      if (seg && OEM_PAPER_NAMES[seg.toLowerCase()]) return OEM_PAPER_NAMES[seg.toLowerCase()];
      if (seg) return prettifySlug(seg);
      return "OEM";
    }
    if (PUBLISHER_BY_DOMAIN[host]) return PUBLISHER_BY_DOMAIN[host];
    for (const [domain, name] of Object.entries(PUBLISHER_BY_DOMAIN)) {
      if (host.endsWith("." + domain)) return name;
    }
    const parts = host.split(".");
    const base = parts.length > 2 ? parts[parts.length - 3] : parts[0];
    if (!base || base.length < 3) return null;
    return base.charAt(0).toUpperCase() + base.slice(1);
  } catch {
    return null;
  }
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
