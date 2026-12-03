import type { IncidentType } from "../types";
import { stripAccents } from "../utils";

interface StateEntry {
  name: string;
  aliases: string[];
}

/**
 * All 32 Mexican federal entities (31 states + CDMX).
 * Longer / more specific names are matched first so "Estado de México"
 * wins over a bare "México".
 */
export const MEXICAN_STATES: StateEntry[] = [
  { name: "CDMX", aliases: ["ciudad de méxico", "cdmx", "df", "distrito federal"] },
  { name: "Estado de México", aliases: ["estado de méxico", "edomex", "estado de mexico", "méxico estado"] },
  { name: "Aguascalientes", aliases: ["aguascalientes"] },
  { name: "Baja California Sur", aliases: ["baja california sur"] },
  { name: "Baja California", aliases: ["baja california", "bc", "tijuana"] },
  { name: "Campeche", aliases: ["campeche"] },
  { name: "Chiapas", aliases: ["chiapas", "tuxtla gutiérrez", "tuxtla gutierrez"] },
  { name: "Chihuahua", aliases: ["chihuahua", "ciudad juárez", "ciudad juarez"] },
  { name: "Coahuila", aliases: ["coahuila", "saltillo", "torreón", "torreon"] },
  { name: "Colima", aliases: ["colima"] },
  { name: "Durango", aliases: ["durango"] },
  { name: "Guanajuato", aliases: ["guanajuato", "león", "leon", "celaya", "irapuato"] },
  { name: "Guerrero", aliases: ["guerrero", "acapulco", "chilpancingo"] },
  { name: "Hidalgo", aliases: ["hidalgo", "pachuca"] },
  { name: "Jalisco", aliases: ["jalisco", "guadalajara"] },
  { name: "Michoacán", aliases: ["michoacán", "michoacan", "morelia"] },
  { name: "Morelos", aliases: ["morelos", "cuernavaca"] },
  { name: "Nayarit", aliases: ["nayarit", "tepic"] },
  { name: "Nuevo León", aliases: ["nuevo león", "nuevo leon", "monterrey"] },
  { name: "Oaxaca", aliases: ["oaxaca"] },
  { name: "Puebla", aliases: ["puebla"] },
  { name: "Querétaro", aliases: ["querétaro", "queretaro", "querétaro de arteaga"] },
  { name: "Quintana Roo", aliases: ["quintana roo", "cancún", "cancun"] },
  { name: "San Luis Potosí", aliases: ["san luis potosí", "san luis potosi", "slp"] },
  { name: "Sinaloa", aliases: ["sinaloa", "culiacán", "culiacan", "mazatlán", "mazatlan"] },
  { name: "Sonora", aliases: ["sonora", "hermosillo", "ciudad obregón", "ciudad obregon"] },
  { name: "Tabasco", aliases: ["tabasco", "villahermosa"] },
  { name: "Tamaulipas", aliases: ["tamaulipas", "ciudad victoria", "nuevo laredo", "reynosa", "matamoros"] },
  { name: "Tlaxcala", aliases: ["tlaxcala"] },
  { name: "Veracruz", aliases: ["veracruz", "xalapa"] },
  { name: "Yucatán", aliases: ["yucatán", "yucatan", "mérida", "merida"] },
  { name: "Zacatecas", aliases: ["zacatecas"] },
];

const STATE_PATTERNS: Array<{ name: string; re: RegExp }> = MEXICAN_STATES.flatMap(
  (s) =>
    s.aliases.map((a) => ({
      name: s.name,
      re: new RegExp(`(^|[^a-zñáéíóúü])${escapeRe(stripAccents(a))}([^a-zñáéíóúü]|$)`, "i"),
    }))
).sort((a, b) => b.re.source.length - a.re.source.length);

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Detect the Mexican state mentioned in the text; defaults to 'Nacional'. */
export function detectState(text: string): string {
  const normalized = stripAccents(text).toLowerCase();
  let best: { name: string; index: number; len: number } | null = null;
  for (const { name, re } of STATE_PATTERNS) {
    const m = re.exec(normalized);
    if (m && (best === null || m.index < best.index || (m.index === best.index && m[0].length > best.len))) {
      best = { name, index: m.index, len: m[0].length };
    }
  }
  return best?.name ?? "Nacional";
}

const INCIDENT_PATTERNS: Array<{ type: IncidentType; re: RegExp }> = [
  {
    type: "killing",
    re: /asesin(a|ó|aron|ato|ado)|homicidio|mataron|asesinaron|muerto a (balazos|golpes)|killed|murdered|slain|shot dead|beheaded/i,
  },
  {
    type: "censorship_surveillance",
    re: /censura|censurado|espionaje|pegasus|vigilancia masiva|spyware|surveillance|bloque(o|aron|ar)|dado de baja|bajaron el sitio|allanamiento|cateo|raided|censored|blocked/i,
  },
  {
    type: "judicial_harassment",
    re: /acoso judicial|orden de aprehensi|citatorio|demanda (penal|en contra)|denuncia penal|proceso judicial|juicio contra|law suit|lawsuit|sued|prosecut(ed|ion)|arrest warrant|wanted/i,
  },
  {
    type: "violence_attack",
    re: /agred|agres|ataque|atacaron|amenaz|golpe|herido|balead|tirote|secuestr|desaparecid|desplazamiento forzado|hostig|expuls|attacked|assaulted|threaten|kidnapped|abducted|disappeared|beaten|shot|stabbed/i,
  },
  {
    type: "policy_protection",
    re: /mecanismo de protecci|protección a periodistas|fondo de protecci|ley de protecci|reforma|política pública|protection mechanism|protection fund|new law|legislaci/i,
  },
];

/** Classify the dominant incident type of an article. */
export function detectIncidentType(text: string): IncidentType {
  for (const { type, re } of INCIDENT_PATTERNS) {
    if (re.test(text)) return type;
  }
  return "general";
}

/**
 * Heuristic language detection for aggregator items (Google News).
 * Counts characteristic function words.
 */
export function detectLanguage(text: string): "en" | "es" {
  const t = text.toLowerCase();
  const esWords = [" de ", " la ", " el ", " que ", " en ", " por ", " con ", " para ", " los ", " las ", " un ", " una ", " del ", " al ", " México", "méxico", " periodista", " prensa"];
  const enWords = [" the ", " of ", " and ", " to ", " in ", " for ", " on ", " with ", " at ", " by ", " mexico", " journalist", " press "];
  let es = 0;
  let en = 0;
  for (const w of esWords) if (t.includes(w)) es++;
  for (const w of enWords) if (t.includes(w)) en++;
  if (es === en) return /[ñáéíóúü¿¡]/i.test(text) ? "es" : "en";
  return es > en ? "es" : "en";
}
