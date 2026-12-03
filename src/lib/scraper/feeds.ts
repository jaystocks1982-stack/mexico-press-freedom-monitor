import type { Lang, SourceType } from "../types";

export interface FeedTarget {
  name: string;
  url: string;
  type: SourceType;
  language: Lang;
  /** true when the URL is a Google News RSS feed (needs redirect resolution) */
  aggregator?: boolean;
  /** Real publisher name for site-scoped Google News feeds (never "Google News") */
  publisher?: string;
}

/** Encode a Google News RSS search query (hl/gl/ceid per edition). */
export function googleNewsRssUrl(query: string, language: Lang): string {
  const q = encodeURIComponent(query);
  if (language === "es") {
    return `https://news.google.com/rss/search?q=${q}&hl=es-419&gl=MX&ceid=MX:es-419`;
  }
  return `https://news.google.com/rss/search?q=${q}&hl=en-US&gl=US&ceid=US:en`;
}

/** Site-scoped Google News helper. */
export function googleNewsSiteUrl(domain: string, extra: string, language: Lang): string {
  return googleNewsRssUrl(`site:${domain} (${extra})`, language);
}

const PRESS_TERMS_ES = 'periodista OR periodistas OR prensa OR censura OR "libertad de expresión"';
const PRESS_TERMS_EN = 'journalist OR journalists OR press OR censorship OR "press freedom"';
const MEX = "Mexico OR México";

/**
 * Source list. Direct RSS feeds that bot-block scrapers (403/404) are replaced
 * by site-scoped Google News RSS searches, which are never blocked; each
 * aggregator entry carries `publisher` so articles are attributed to the real
 * outlet. Every feed — regardless of origin — is still passed through the
 * strict MEXICO-ONLY relevance classifier in relevance.ts.
 */
export const BUILTIN_FEEDS: FeedTarget[] = [
  // ── Direct feeds (primary sources — clean canonical publisher URLs, no
  //    Google News wrappers; all items still pass the strict Mexico-only
  //    press-freedom classifier) ────────────────────────────────────────────
  { name: "Artículo 19 México", url: "https://articulo19.org/feed/", type: "watchdog", language: "es" },
  { name: "CIMAC", url: "https://cimacnoticias.com.mx/feed/", type: "watchdog", language: "es" },
  { name: "Committee to Protect Journalists", url: "https://cpj.org/feed/", type: "international", language: "en" },
  { name: "Pie de Página", url: "https://piedepagina.mx/feed/", type: "national", language: "es" },
  { name: "Knight Center / LatAm Journalism Review", url: "https://latamjournalismreview.org/feed/", type: "international", language: "en", publisher: "Knight Center" },
  { name: "Aristegui Noticias", url: "https://editorial.aristeguinoticias.com/category/mexico/feed/", type: "national", language: "es" },
  { name: "Animal Político", url: "https://www.animalpolitico.com/feed", type: "national", language: "es" },
  { name: "SinEmbargo", url: "https://www.sinembargo.mx/feed", type: "national", language: "es" },

  // ── International organizations & watchdogs (Mexico-scoped GN queries) ──
  { name: "UNHCR / ACNUR", url: googleNewsRssUrl(`(site:unhcr.org OR site:acnur.org) (${MEX}) (journalist OR periodista OR press OR prensa OR "freedom of expression" OR "libertad de expresión")`, "es"), type: "international", language: "es", aggregator: true, publisher: "UNHCR / ACNUR" },
  { name: "IACHR / CIDH", url: googleNewsRssUrl(`(site:oas.org OR "CIDH" OR "IACHR") (${MEX}) (periodista OR journalist OR prensa OR press OR RELE OR "libertad de expresión" OR "freedom of expression")`, "es"), type: "international", language: "es", aggregator: true, publisher: "IACHR / CIDH" },
  { name: "European Union", url: googleNewsRssUrl(`(site:eeas.europa.eu OR "Unión Europea" OR "European Union") (${MEX}) (periodista OR journalist OR prensa OR press OR "libertad de expresión" OR "freedom of expression")`, "es"), type: "international", language: "es", aggregator: true, publisher: "European Union" },
  { name: "RSF", url: googleNewsRssUrl(`(site:rsf.org OR "Reporteros Sin Fronteras" OR "Reporters Without Borders") (${MEX})`, "es"), type: "international", language: "es", aggregator: true, publisher: "RSF" },
  { name: "CPJ", url: googleNewsRssUrl(`(site:cpj.org OR "Comité para la Protección de los Periodistas" OR "Committee to Protect Journalists") (${MEX})`, "en"), type: "international", language: "en", aggregator: true, publisher: "CPJ" },
  { name: "SIP / IAPA", url: googleNewsRssUrl(`(site:sipiapa.org OR "Sociedad Interamericana de Prensa" OR "Inter American Press Association") (${MEX})`, "es"), type: "international", language: "es", aggregator: true, publisher: "SIP / IAPA" },
  { name: "Knight Center (GN)", url: googleNewsRssUrl(`site:latamjournalismreview.org (${MEX})`, "en"), type: "international", language: "en", aggregator: true, publisher: "Knight Center" },

  // ── Mexican outlets (site-scoped GN queries, never bot-blocked) ───────────
  { name: "Propuesta Cívica", url: googleNewsSiteUrl("propuestacivica.org.mx", PRESS_TERMS_ES, "es"), type: "watchdog", language: "es", aggregator: true, publisher: "Propuesta Cívica" },
  { name: "Animal Político", url: googleNewsRssUrl(`(site:animalpolitico.com OR site:grupoanimal.mx) (${PRESS_TERMS_ES})`, "es"), type: "national", language: "es", aggregator: true, publisher: "Animal Político" },
  { name: "Proceso", url: googleNewsSiteUrl("proceso.com.mx", PRESS_TERMS_ES, "es"), type: "national", language: "es", aggregator: true, publisher: "Proceso" },
  { name: "La Jornada", url: googleNewsSiteUrl("jornada.com.mx", PRESS_TERMS_ES, "es"), type: "national", language: "es", aggregator: true, publisher: "La Jornada" },
  { name: "SinEmbargo", url: googleNewsSiteUrl("sinembargo.mx", PRESS_TERMS_ES, "es"), type: "national", language: "es", aggregator: true, publisher: "SinEmbargo" },
  { name: "El Universal", url: googleNewsSiteUrl("eluniversal.com.mx", PRESS_TERMS_ES, "es"), type: "national", language: "es", aggregator: true, publisher: "El Universal" },
  { name: "Aristegui Noticias", url: googleNewsSiteUrl("aristeguinoticias.com", PRESS_TERMS_ES, "es"), type: "national", language: "es", aggregator: true, publisher: "Aristegui Noticias" },
  { name: "La Silla Rota", url: googleNewsSiteUrl("lasillarota.com", PRESS_TERMS_ES, "es"), type: "national", language: "es", aggregator: true, publisher: "La Silla Rota" },
  { name: "El Financiero", url: googleNewsSiteUrl("elfinanciero.com.mx", PRESS_TERMS_ES, "es"), type: "national", language: "es", aggregator: true, publisher: "El Financiero" },
  { name: "El Economista", url: googleNewsSiteUrl("eleconomista.com.mx", PRESS_TERMS_ES, "es"), type: "national", language: "es", aggregator: true, publisher: "El Economista" },
  { name: "SDP Noticias", url: googleNewsSiteUrl("sdpnoticias.com", PRESS_TERMS_ES, "es"), type: "national", language: "es", aggregator: true, publisher: "SDP Noticias" },
  { name: "N+", url: googleNewsSiteUrl("nmas.com.mx", PRESS_TERMS_ES, "es"), type: "national", language: "es", aggregator: true, publisher: "N+" },
  { name: "RíoDoce", url: googleNewsSiteUrl("riodoce.mx", PRESS_TERMS_ES, "es"), type: "regional", language: "es", aggregator: true, publisher: "RíoDoce" },
  { name: "Zeta Tijuana", url: googleNewsSiteUrl("zetatijuana.com", PRESS_TERMS_ES, "es"), type: "regional", language: "es", aggregator: true, publisher: "Zeta Tijuana" },
  { name: "Pie de Página (GN)", url: googleNewsSiteUrl("piedepagina.mx", PRESS_TERMS_ES, "es"), type: "national", language: "es", aggregator: true, publisher: "Pie de Página" },

  // ── International media (Mexico-only press-freedom GN queries) ────────────
  { name: "New York Times", url: googleNewsRssUrl(`site:nytimes.com (${MEX}) (${PRESS_TERMS_EN})`, "en"), type: "international", language: "en", aggregator: true, publisher: "New York Times" },
  { name: "Los Angeles Times", url: googleNewsRssUrl(`site:latimes.com (${MEX}) (${PRESS_TERMS_EN})`, "en"), type: "international", language: "en", aggregator: true, publisher: "Los Angeles Times" },
  { name: "The Washington Post", url: googleNewsRssUrl(`site:washingtonpost.com (${MEX}) (${PRESS_TERMS_EN})`, "en"), type: "international", language: "en", aggregator: true, publisher: "The Washington Post" },
  { name: "Associated Press", url: googleNewsRssUrl(`site:apnews.com (${MEX}) (${PRESS_TERMS_EN})`, "en"), type: "international", language: "en", aggregator: true, publisher: "Associated Press" },
  { name: "The Guardian", url: googleNewsRssUrl(`site:theguardian.com (${MEX}) (${PRESS_TERMS_EN})`, "en"), type: "international", language: "en", aggregator: true, publisher: "The Guardian" },
];

/**
 * Legacy direct-feed URLs that bot-block scrapers. Auto-deactivated in the
 * sources table on every scrape run (see syncSources in index.ts).
 */
export const LEGACY_BLOCKED_URLS = [
  "https://www.proceso.com.mx/feed/",
  "https://www.jornada.com.mx/rss/ultimas.xml",
  "https://www.eluniversal.com.mx/rss/notashome.xml",
  "https://riodoce.com/feed/",
  "https://zetatijuana.com/feed/",
  "https://rsf.org/en/feed",
  "https://www.propuestacivica.org.mx/feed/",
  "https://cimacnoticias.com/feed/",
];

/**
 * Targeted Google News RSS queries (Spanish, Mexico edition).
 * Boolean combinations across national + high-risk regional coverage.
 */
export const GOOGLE_NEWS_QUERIES_ES: string[] = [
  '"libertad de prensa" México',
  '"libertad de expresión" México periodistas',
  '"periodista asesinado" OR "periodista agredido" OR "periodista desaparecido" México',
  '"periodista secuestrado" OR "periodista amenazado" México',
  '"ataques a la prensa" OR "agresión contra periodista" México',
  '"Artículo 19" México periodistas',
  '"acoso judicial" periodista México',
  '"censura" periodistas México',
  '"espionaje" periodistas México Pegasus',
  '"Mecanismo de Protección" periodistas México',
  '"desplazamiento forzado" periodista México',
  // Regional sweep — high press-risk states
  'periodista agredido OR asesinado Guerrero',
  'periodista agredido OR asesinado Sinaloa',
  'periodista agredido OR asesinado Veracruz',
  'periodista agredido OR asesinado Sonora',
  'periodista agredido OR asesinado Michoacán',
  'periodista agredido OR asesinado Chiapas',
  'periodista agredido OR asesinado Oaxaca',
  'periodista agredido OR asesinado Tamaulipas',
  'periodista agredido OR asesinado Chihuahua',
  'periodista agredido OR asesinado Baja California',
  'periodista agredido OR asesinado Guanajuato',
  'periodista agredido OR asesinado Jalisco',
  'periodista agredido OR asesinado Puebla',
  'periodista agredido OR asesinado Estado de México',
];

/** English-language Google News queries (US edition). */
export const GOOGLE_NEWS_QUERIES_EN: string[] = [
  '"press freedom" Mexico',
  '"freedom of the press" Mexico',
  '"journalist killed" OR "journalist attacked" Mexico',
  '"journalist disappeared" OR "journalist kidnapped" Mexico',
  '"Committee to Protect Journalists" Mexico',
  '"Article 19" Mexico journalists',
  '"Reporters Without Borders" Mexico press',
  '"censorship" Mexico media journalists',
  '"spyware" OR "Pegasus" journalists Mexico',
  '"judicial harassment" journalist Mexico',
];

/** Build the full list of Google News aggregator targets (generic queries). */
export function googleNewsTargets(): FeedTarget[] {
  const es = GOOGLE_NEWS_QUERIES_ES.map((q) => ({
    name: `Google News ES: ${q}`,
    url: googleNewsRssUrl(q, "es"),
    type: "aggregator" as const,
    language: "es" as const,
    aggregator: true,
  }));
  const en = GOOGLE_NEWS_QUERIES_EN.map((q) => ({
    name: `Google News EN: ${q}`,
    url: googleNewsRssUrl(q, "en"),
    type: "aggregator" as const,
    language: "en" as const,
    aggregator: true,
  }));
  return [...es, ...en];
}
