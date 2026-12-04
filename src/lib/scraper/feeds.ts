import type { Lang, SourceType } from "../types";

export interface FeedTarget {
  name: string;
  url: string;
  type: SourceType;
  language: Lang;
  /** true when the source is verifiably Mexico-scoped (e.g. GDELT sourcecountry:MX) */
  mexicoScoped?: boolean;
}

/**
 * Source list — direct RSS/Atom feeds only, so every ingested article carries
 * its clean canonical publisher URL (zero Google News wrapper redirects).
 * General-news feeds are filtered by the strict press-freedom / journalist-
 * safety relevance classifier in relevance.ts, and every item must also pass
 * the MEXICO-ONLY geographic anchor check.
 */
export const BUILTIN_FEEDS: FeedTarget[] = [
  // ── Press freedom, digital rights & investigative organizations ──────────
  { name: "Artículo 19 México", url: "https://articulo19.org/feed/", type: "watchdog", language: "es" },
  { name: "CPJ — México", url: "https://cpj.org/americas/mexico/feed/", type: "international", language: "en" },
  { name: "CPJ — México (ES)", url: "https://cpj.org/es/americas-es/mexico-es/feed/", type: "international", language: "es" },
  { name: "CIMAC Noticias", url: "https://cimacnoticias.com.mx/feed/", type: "watchdog", language: "es" },
  { name: "R3D — Red en Defensa de los Derechos Digitales", url: "https://r3d.mx/feed/", type: "watchdog", language: "es" },
  { name: "A Dónde Van Los Desaparecidos", url: "https://adondevanlosdesaparecidos.org/feed", type: "watchdog", language: "es" },
  { name: "Pie de Página", url: "https://piedepagina.mx/feed/", type: "national", language: "es" },
  { name: "Quinto Elemento Lab", url: "https://quintoelab.org/feed", type: "national", language: "es" },
  { name: "ZonaDocs", url: "https://www.zonadocs.mx/feed/", type: "national", language: "es" },
  { name: "Contralínea", url: "https://contralinea.com.mx/feed/", type: "national", language: "es" },
  { name: "Knight Center / LatAm Journalism Review", url: "https://latamjournalismreview.org/feed/", type: "international", language: "en" },
  { name: "Alianza de Medios MX", url: "https://alianzademediosmx.org/?feed=rss2", type: "watchdog", language: "es" },
  { name: "Territorial — Alianza de Medios", url: "https://territorialmedios.mx/feed/", type: "watchdog", language: "es" },

  // ── National Mexican outlets ──────────────────────────────────────────────
  { name: "Aristegui Noticias", url: "https://editorial.aristeguinoticias.com/category/mexico/feed/", type: "national", language: "es" },
  { name: "Aristegui Noticias — Opinión", url: "https://editorial.aristeguinoticias.com/category/opinion/feed/", type: "national", language: "es" },
  { name: "Aristegui Noticias — Investigaciones especiales", url: "https://editorial.aristeguinoticias.com/category/investigaciones-especiales/feed/", type: "national", language: "es" },
  { name: "Animal Político", url: "https://www.animalpolitico.com/feed", type: "national", language: "es" },
  { name: "SinEmbargo", url: "https://www.sinembargo.mx/feed", type: "national", language: "es" },
  { name: "SinEmbargo — Opinión", url: "https://www.sinembargo.mx/opinion/feed", type: "national", language: "es" },
  { name: "Proceso", url: "https://www.proceso.com.mx/rss/feed.html", type: "national", language: "es" },
  { name: "El Financiero", url: "https://www.elfinanciero.com.mx/arc/outboundfeeds/rss/?outputType=xml", type: "national", language: "es" },
  { name: "Excélsior", url: "https://www.excelsior.com.mx/rss.xml", type: "national", language: "es" },
  { name: "24 Horas", url: "https://www.24-horas.mx/feed/", type: "national", language: "es" },
  { name: "El Universal", url: "https://www.eluniversal.com.mx/arc/outboundfeeds/rss/", type: "national", language: "es" },
  { name: "La Jornada", url: "https://www.jornada.com.mx/rss/edicion.xml", type: "national", language: "es" },
  { name: "Infobae", url: "https://www.infobae.com/arc/outboundfeeds/rss/", type: "international", language: "es" },
  { name: "Reforma", url: "https://www.reforma.com/rss/portada.xml", type: "national", language: "es" },
  { name: "Nexos", url: "https://www.nexos.com.mx/?feed=rss2", type: "national", language: "es" },
  { name: "Letras Libres", url: "https://letraslibres.com/feed/", type: "national", language: "es" },

  // ── Regional & border outlets (state-level coverage) ──────────────────────
  { name: "El Informador (Guadalajara, Jalisco)", url: "https://www.informador.mx/rss/ultimas-noticias.xml", type: "regional", language: "es" },
  { name: "Debate (Sinaloa)", url: "https://www.debate.com.mx/rss/feed.xml", type: "regional", language: "es" },
  { name: "Vanguardia (Coahuila)", url: "https://vanguardia.com.mx/rss.xml", type: "regional", language: "es" },
  { name: "El Siglo de Torreón (Coahuila/Durango)", url: "https://www.elsiglodetorreon.com.mx/index.xml", type: "regional", language: "es" },
  { name: "Diario de Yucatán", url: "https://www.yucatan.com.mx/feed/", type: "regional", language: "es" },
  { name: "Diario de Juárez (Chihuahua)", url: "https://diario.mx/jrz/media/sitemaps/rss.xml", type: "regional", language: "es" },
  { name: "Diario de Xalapa (Veracruz)", url: "https://www.diariodexalapa.com/feed/", type: "regional", language: "es" },
  { name: "El Imparcial (Sonora)", url: "https://www.elimparcial.com/feed/", type: "regional", language: "es" },
  { name: "El Noroeste (Sinaloa)", url: "https://www.noroeste.com.mx/rss/nacional.xml", type: "regional", language: "es" },
  { name: "El Norte (Nuevo León)", url: "https://www.elnorte.com/rss/portada.xml", type: "regional", language: "es" },
  // ── Periodistas de a Pie / Territorial network of independent outlets ────
  { name: "Proyecto Puente (Sonora)", url: "https://proyectopuente.com.mx/feed/", type: "regional", language: "es" },
  { name: "Raíchali (Chihuahua)", url: "https://raichali.com/feed/", type: "regional", language: "es" },
  { name: "La Verdad Juárez (Chihuahua)", url: "https://laverdadjuarez.com/feed/", type: "regional", language: "es" },
  { name: "Revista Espejo (Sinaloa)", url: "https://revistaespejo.com/feed/", type: "regional", language: "es" },
  { name: "Amapola Periodismo (Guerrero)", url: "https://amapolaperiodismo.com/feed/", type: "regional", language: "es" },
  { name: "Página 3 (Oaxaca)", url: "https://pagina3.mx/feed/", type: "regional", language: "es" },
  { name: "Istmo Press (Oaxaca)", url: "https://www.istmopress.com.mx/feed/", type: "regional", language: "es" },
  { name: "LADO B (Puebla)", url: "https://ladobe.com.mx/feed/", type: "regional", language: "es" },
  { name: "Chiapas Paralelo", url: "https://www.chiapasparalelo.com/feed/", type: "regional", language: "es" },
  { name: "Pop Lab (Guanajuato)", url: "https://poplab.mx/?feed=rss2", type: "regional", language: "es" },
  { name: "Perimetral (Jalisco)", url: "https://perimetral.press/feed/", type: "regional", language: "es" },
  { name: "Letra Fría (Jalisco)", url: "https://letrafria.com/feed/", type: "regional", language: "es" },
  { name: "Elefante Blanco (Tamaulipas)", url: "https://elefanteblanco.mx/feed/", type: "regional", language: "es" },
  // OEM's 42 regional papers (oem.com.mx/…) don't expose public RSS (403/404),
  // so their coverage is captured via the GDELT domainis:oem.com.mx sweep.

  // ── English-language Mexico coverage ──────────────────────────────────────
  { name: "The Guardian — Mexico", url: "https://www.theguardian.com/world/mexico/rss", type: "international", language: "en" },
  { name: "Mexico News Daily", url: "https://mexiconewsdaily.com/feed/", type: "international", language: "en" },
];

/**
 * Legacy direct-feed URLs that bot-block scrapers (403/404) or were superseded.
 * Auto-deactivated in the sources table on every scrape run (see syncSources
 * in index.ts), along with any leftover news.google.com search URLs.
 */
export const LEGACY_BLOCKED_URLS = [
  "https://cpj.org/feed/",
  "https://www.proceso.com.mx/feed/",
  "https://www.jornada.com.mx/rss/ultimas.xml",
  "https://www.eluniversal.com.mx/rss/notashome.xml",
  "https://riodoce.com/feed/",
  "https://zetatijuana.com/feed/",
  "https://rsf.org/en/feed",
  "https://www.propuestacivica.org.mx/feed/",
  "https://cimacnoticias.com/feed/",
  "https://aristeguinoticias.com/feed/",
];
