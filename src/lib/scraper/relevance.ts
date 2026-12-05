import { MEXICAN_STATES } from "./tags";
import { stripAccents } from "../utils";

/**
 * Strict relevance classifier.
 *
 * An article is accepted only when ALL of the following hold, evaluated on the
 * TITLE + MAIN SUMMARY only (never the URL, feed title or boilerplate):
 *
 *   1. MEXICO (strict, no exceptions by source): an explicit Mexico
 *      geographic anchor — "México/Mexico/mexicano(a)/mexican", any of the 32
 *      federal entities, major Mexican cities, or Mexican press/government
 *      entities (FGR, FEADLE, Mecanismo de Protección, INAI, Artículo 19
 *      México…) — appears in the title or summary. Coming from CPJ, RSF or a
 *      Mexican outlet does NOT imply Mexico.
 *   2. PRESS (Gate 1, strict): an unambiguous press/journalism-SUBJECT term
 *      (periodista, reportero, medio de comunicacion, redaccion, libertad de
 *      prensa, Articulo 19, CPJ...) must appear in the title or lead snippet
 *      AFTER byline boilerplate ("Por Redaccion", "Foto: ...") is stripped.
 *      Crime/violence words alone NEVER qualify an article.
 *   3. SIGNAL: an incident anchor in proximity to a press anchor, a known
 *      watchdog, a press-freedom phrase, or a media-policy / legal-harassment
 *      anchor (censorship, official advertising, licensing, acoso judicial…),
 *      so opinion columns and policy analysis are not filtered out.
 *   4. GEOGRAPHIC SANITY: a headline primarily anchored to another country
 *      (Nigeria, Colombia, Gaza…) with no Mexico anchor in the headline is
 *      rejected outright.
 *
 * Sports / entertainment noise is excluded unless strong violence on press is
 * present.
 */

const PRESS_ANCHORS =
  /periodista(s)?|periodismo|reportero(a?s)?|comunicador(a|es|as)|fotoperiodista(s)?|fotógraf(o|a) de prensa|corresponsal(es)?|camarógraf(o|a)|columnista(s)?|articulista(s)?|cartonista(s)?|editorialista|medio(s)? de comunicación|medio(s)? digital(es)?|sitio(s)? de noticias|portal(es)? de noticias|prensa|noticiero(s)?|estación de radio|canal de televisión|libertad de (prensa|expresión)|press freedom|freedom of (the )?press|journalist(s)?|journalism|reporter(s)?|news outlet(s)?|media outlet(s)?|the press|correspondent(s)?|cameraman|photojournalist(s)?|newsroom(s)?|columnist(s)?|opinion column/i;

/**
 * Gate 1 - mandatory press/journalism SUBJECT terms (unambiguous actors,
 * institutions and press-freedom phrases). Matched case- and
 * accent-insensitively with word boundaries on the byline-stripped,
 * accent-stripped title+summary. Bare words like "prensa" alone, "medio
 * digital", "noticiero" or "C4/videovigilancia" do NOT qualify.
 */
const STRICT_PRESS_SUBJECT = (() => {
  const alt = [
    // Spanish actors & institutions
    "periodistas?", "periodismo", "reporteros?", "reporteras?",
    "comunicadores?", "comunicadoras?", "fotoperiodistas?", "camarografos?",
    "camarografas?", "columnistas?", "editorialistas?", "locutores?",
    "locutoras?", "medios? de comunicacion", "medio de comunicacion",
    "redaccion", "sala de redaccion", "periodicos?", "diario", "semanarios?",
    "portales? informativos?", "portal informativo",
    "libertad de prensa", "libertad de expresion", "autocensura",
    "acoso judicial", "derecho a la informacion", "secreto profesional",
    "publicidad oficial", "gasto en publicidad", "control de (los )?medios",
    "regulacion de medios", "ley mordaza", "mordaza",
    "articulo 19", "article 19", "cpj",
    "comite para la proteccion de los periodistas",
    "reporteros sin fronteras", "rsf", "mecanismo de proteccion",
    // English actors & institutions
    "journalists?", "journalism", "reporters?", "photojournalists?",
    "media workers?", "newsrooms?", "newspapers?", "news outlets?",
    "press freedom", "freedom of the press", "judicial harassment", "slapp",
  ].join("|");
  return new RegExp(`\\b(?:${alt})\\b`, "i");
})();

/**
 * Ambiguous topic words ("censura", "censorship") only count as a press
 * subject when PAIRED with a core press/journalism term in the same
 * title+snippet — a legal phrase like "extinción de dominio sin censura" in
 * a corruption story must not qualify. (Word boundaries keep "autocensura"
 * from matching the bare stem.)
 */
/**
 * Gate 1 verdict on normalized (accent-stripped, lowercased) text.
 * The bare censura/censorship family is deliberately NOT standalone: it only
 * ever passes together with a core term (pairing is automatic, since any
 * co-occurring actor/institution term already matches STRICT_PRESS_SUBJECT).
 */
export function hasPressSubject(normText: string): boolean {
  return STRICT_PRESS_SUBJECT.test(normText);
}

/**
 * Remove newsroom byline / credit boilerplate so that "Por Redacción",
 * "Redacción El Universal" or "Foto: Cuartoscuro" can never satisfy Gate 1
 * via the word "redacción". Applied to title+summary before matching.
 */
export function stripBylineBoilerplate(text: string): string {
  return text
    .replace(/\b(foto|fotos|video|videos|fuente|imagen|grafico|gráfico|créditos?)\s*:\s*[^\n|]{0,80}/gi, " ")
    .replace(/\bpor\s+(la\s+|el\s+)?redacción\b[^\n|]{0,40}/gi, " ")
    .replace(/\bde\s+(la\s+)?redacción\b[^\n|]{0,40}/gi, " ")
    .replace(/\bredacción\s+[A-ZÁÉÍÓÚÑÜ][\w.]{0,30}(?:\s+[A-ZÁÉÍÓÚÑÜ][\w.]{0,30}){0,2}/g, " ")
    .replace(/\bcon\s+información\s+de\b[^\n|]{0,60}/gi, " ");
}

const INCIDENT_ANCHORS =
  /atac|agred|agresión|amenaz|asesin|mataron|homicidio|desaparec|secuestr|herido|balead|tirote|golpiz|hostig|acoso|demanda|denuncia|querella|citatorio|orden de aprehensi|allanamiento|cateo|expuls|desplazad|censura|autocensura|self-censorship|guardar silencio|silenciad|bloque|espionaje|pegasus|vigilancia|spyware|surveillance|dado de baja|attacked|assaulted|threaten|killed|murdered|slain|kidnapped|abducted|disappeared|beaten|shot|stabbed|raided|censored|blocked|sued|prosecut|harass|silenced/i;

const WATCHDOG_ANCHORS =
  /art[íi]culo ?19|article ?19|cpj|committee to protect journalists|rsf|reporteros sin fronteras|reporters without borders|propuesta c[íi]vica|cimac|mecanismo de protecci|protección a periodistas|ifj|international federation of journalists/i;

const PRESS_FREEDOM_PHRASES =
  /libertad de (prensa|expresión)|press freedom|freedom of (the )?press|derecho a informar|right to inform/i;

/**
 * Media-policy / legal-harassment anchors: columns and policy analysis about
 * censorship, official advertising, broadcast licensing or judicial pressure
 * on the press count as a relevance signal on their own.
 */
const POLICY_ANCHORS =
  /acoso judicial|acoso legal|judicial harassment|legal harassment|demanda (civil|penal|mercantil|laboral)|querella|citatorio|orden de aprehensi|amparo|condena|sentencia|resolución judicial|indemnización|publicidad oficial|gasto en publicidad|adjudicaci|contratos de publicidad|presupuesto de comunicación social|control de medios|regulación de medios|ley de (comunicación|prensa|telecom)|ley mordaza|mordaza|licencia de transmisión|concesiones|espectro radioeléctrico|bloqueo de señal|suspensión de transmisiones|cierre de medios|cierre del medio|media policy|press law|media regulation|advertising (spending|contracts)|broadcast licen/i;

/** Mexican government / press institutions that imply Mexico. */
const MEXICO_ENTITIES =
  "fgr|feadle|mecanismo de proteccion|inai|fiscalia general|congreso de la union|suprema corte|palacio nacional|articulo 19 mexico|articulo 19 oficina|secretaria de gobernacion|ejecutivo federal|presidencia de mexico|senado de la republica|camara de diputados|cencos|propuesta civica";

const MEXICO_BASE = [
  "méxico",
  "mexico",
  "mexican",
  "mexicano",
  "mexicana",
  "mexicanos",
  "mexicanas",
  "cdmx",
  "ciudad de méxico",
];

const MEXICO_ANCHORS = (() => {
  const states = MEXICAN_STATES.flatMap((s) => s.aliases);
  const all = [...MEXICO_BASE, ...states].map((a) => stripAccents(a));
  const escaped = all
    .map((a) => a.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join("|");
  const entities = MEXICO_ENTITIES.replace(/ /g, "\\s+");
  return new RegExp(
    `(^|[^a-z])(?:${escaped}|${entities})([^a-z]|$)`,
    "i"
  );
})();

/** Countries whose presence in a headline signals a non-Mexico story. */
const FOREIGN_COUNTRIES = (() => {
  const names = [
    "nigeria", "colombia", "venezuela", "gaza", "israel", "palestin", "ukraine",
    "russia", "peru", "ecuador", "brazil", "brasil", "argentina", "guatemala",
    "honduras", "el salvador", "nicaragua", "cuba", "haiti", "chile", "bolivia",
    "costa rica", "panama", "dominican republic", "canada", "china", "iran", "habana", "havana",
    "syria", "yemen", "lebanon", "egypt", "india", "sudan", "united states",
    "usa", "u.s.", "britain", "france", "germany", "spain",
    "nigerian", "colombian", "venezuelan", "ukrainian", "russian", "peruvian",
    "brazilian", "argentine", "guatemalan", "honduran", "salvadoran", "cuban",
    "haitian", "chilean",
    // conflict-zone / foreign-indicator terms seen in global watchdog feeds
    "drc", "congo", "kinshasa", "iraq", "erbil", "sulaymaniyah", "somalia",
    "mogadishu", "myanmar", "burma", "yemen", "afghanistan", "pakistan",
    "ethiopia", "kenya", "uganda", "south africa", "philippines", "indonesia",
    "thailand", "cambodia", "malaysia", "nepal", "bangladesh", "sri lanka",
    "turkey", "poland", "italy", "portugal", "netherlands", "belgium", "sweden",
    "norway", "denmark", "finland", "australia", "japan", "korea",
  ];
  const escaped = names
    .map((a) => a.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join("|");
  return new RegExp(`(^|[^a-z])(?:${escaped})([^a-z]|$)`, "i");
})();

/** Wrap alternatives with letter boundaries so "america" doesn't match "interamericana". */
function bounded(alternation: string): RegExp {
  return new RegExp(`(^|[^a-zñáéíóúü])(?:${alternation})([^a-zñáéíóúü]|$)`, "i");
}

const NOISE_PATTERNS: Array<{ re: RegExp; label: string }> = [
  { re: bounded("jugador(es)?|partido|futbol|liga mx|champions league|clasico|chivas|santos laguna|seleccion mexicana|seleccion nacional|boxeador|boxeo|mma|nba|nfl|mlb|tenis|formula 1|gran premio"), label: "sports" },
  { re: bounded("actor|actriz|cantante|telenovela|pelicula|grammy|oscar|concierto|netflix|hollywood"), label: "entertainment" },
  { re: bounded("receta|cocina|chef|restaurante|gastronom"), label: "lifestyle" },
  { re: bounded("turismo|hotel|viaje|playa|turista|vacaciones"), label: "travel" },
];

/**
 * Cultural/arts/book-fair noise: FIL Guadalajara interviews, cartoonist or
 * author profiles that mention "libertad de expresión" only in passing. These
 * must NOT match as GENERAL unless a real incident signal (proximity to an
 * incident word, a watchdog, or a policy/legal anchor like censorship) is
 * also present.
 */
const CULTURAL_NOISE =
  /feria (internacional )?del libro|\bfil\b|guadalajara book fair|book fair|festival literario|caricaturista|cartonista|ilustrador(a)?|viñetista|novelista|escritor(a)?|poeta|literatura|biblioteca|mundo editorial|entrevista|perfil periodístico/i;

const STRONG_VIOLENCE =
  /asesin|mataron|homicidio|killed|murdered|slain|shot dead|beheaded|agred|atac|secuestr|desaparec|attacked|assaulted|kidnapped|abducted|disappeared/i;

export interface RelevanceVerdict {
  relevant: boolean;
  score: number;
  reasons: string[];
  /** true when an explicit Mexico anchor was found in title/summary (not via trust) */
  mexicoAnchor: boolean;
}

const PROXIMITY_WINDOW = 90; // chars around a press anchor where an incident must appear

/** Reporting verbs: "según informaron periodistas…" is incidental, not a signal. */
const REPORTING_VERBS =
  /informaron|según|de acuerdo con|dijeron|señalaron|reportaron|explicaron|contaron|aseguraron|indicaron/i;

function anchorProximity(text: string): boolean {
  const matches = text.matchAll(new RegExp(PRESS_ANCHORS.source, "gi"));
  for (const m of matches) {
    const idx = m.index ?? 0;
    const preceding = text.slice(Math.max(0, idx - 60), idx);
    if (REPORTING_VERBS.test(preceding)) continue;
    const start = Math.max(0, idx - PROXIMITY_WINDOW);
    const end = Math.min(text.length, idx + PROXIMITY_WINDOW + m[0].length);
    if (INCIDENT_ANCHORS.test(text.slice(start, end))) return true;
  }
  return false;
}

/**
 * Assess an article using ONLY its title and main summary.
 * The URL is deliberately not consulted for the Mexico/press anchors, but the
 * caller may pass `mexicoTrusted` when the item verifiably originates from a
 * Mexican source (a .mx / configured-outlet domain, or a GDELT
 * `sourcecountry:MX` query): then the Mexico geographic check is satisfied
 * automatically, so local stories naming only a municipality/state pass.
 * The foreign-anchored-headline rejection stays absolute either way.
 */
export function assessRelevance(
  title: string,
  summary: string,
  opts: { mexicoTrusted?: boolean } = {}
): RelevanceVerdict {
  const titleNorm = stripAccents(title).toLowerCase();
  const text = `${title} ${summary ?? ""}`;
  // Byline boilerplate ("Por Redacción", "Foto: …") must never count as a
  // journalism-subject match, so strip it before any gate runs.
  const cleanText = stripBylineBoilerplate(text);
  const normText = stripAccents(cleanText).toLowerCase();
  const reasons: string[] = [];
  let score = 0;

  // 1. strict Mexico anchor in title or summary (or trusted Mexican source)
  const mexicoAnchor = MEXICO_ANCHORS.test(normText);
  const mexico = mexicoAnchor || (opts.mexicoTrusted ?? false);
  const mexicoInTitle = MEXICO_ANCHORS.test(titleNorm);
  if (mexico) score += 2; else reasons.push("no-mexico");

  // 4. foreign-anchored headline without a Mexico anchor in the headline —
  //    absolute rejection, even for trusted sources (a .mx outlet running a
  //    pure DRC/Iraq/Somalia story is still out of scope).
  const foreignInTitle = FOREIGN_COUNTRIES.test(titleNorm);
  if (foreignInTitle && !mexicoInTitle) {
    return { relevant: false, score: -1, reasons: ["foreign-anchored", ...reasons], mexicoAnchor };
  }

  // 2. Gate 1 - mandatory strict press/journalism SUBJECT match (byline-stripped).
  const pressSubject = hasPressSubject(normText);
  if (pressSubject) score += 2; else reasons.push("no-press-subject");

  // 3. incident / policy signal
  const proximity = anchorProximity(cleanText);
  const watchdog = WATCHDOG_ANCHORS.test(cleanText);
  const pressFreedomPhrase = PRESS_FREEDOM_PHRASES.test(cleanText);
  const policy = POLICY_ANCHORS.test(cleanText);
  if (proximity) score += 3;
  if (watchdog) score += 3;
  if (pressFreedomPhrase) score += 2;
  if (policy) score += 2;
  if (!proximity && !watchdog && !pressFreedomPhrase && !policy) reasons.push("no-signal");

  // Noise exclusion: sports/entertainment/etc. unless strong violence on press.
  const noise = NOISE_PATTERNS.find((n) => n.re.test(text));
  if (noise) {
    if (!(pressSubject && STRONG_VIOLENCE.test(cleanText) && (proximity || watchdog))) {
      reasons.push(`noise:${noise.label}`);
      return { relevant: false, score: -1, reasons, mexicoAnchor };
    }
  }

  // Cultural/arts profiles only pass with a REAL incident signal (proximity
  // to violence/harassment, a watchdog org, or a policy/legal anchor) — a
  // passing "libertad de expresión" mention in a book-fair interview is not
  // a press-freedom story.
  if (CULTURAL_NOISE.test(cleanText) && !proximity && !watchdog && !policy) {
    reasons.push("cultural-noise");
    return { relevant: false, score: -1, reasons, mexicoAnchor };
  }

  const relevant =
    mexico && pressSubject && (proximity || watchdog || pressFreedomPhrase || policy);
  if (!relevant && reasons.length === 0) reasons.push("below-threshold");
  return { relevant, score, reasons, mexicoAnchor };
}
