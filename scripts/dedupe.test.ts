/** Title-dedup helpers test — run via `npm test`. */
import { normalizeTitle, titleSimilarity } from "../src/lib/scraper/normalize";

const normCases: Array<[string, string]> = [
  [
    "La calidad de la libertad de expresión en México - Proyecto Puente",
    "la calidad de la libertad de expresion en mexico",
  ],
  ["  Asesinan   a fotoperiodista en   Guerrero  ", "asesinan a fotoperiodista en guerrero"],
  ["CPJ: México, entre los países más peligrosos | CPJ", "cpj: mexico, entre los paises mas peligrosos"],
  ["Título con acentos áéíóú ñ", "titulo con acentos aeiou n"],
];

let fail = 0;
for (const [input, expected] of normCases) {
  const got = normalizeTitle(input);
  const ok = got === expected;
  if (!ok) fail++;
  console.log(ok ? "PASS" : "FAIL", `normalizeTitle(${JSON.stringify(input.slice(0, 40))})`, ok ? "" : `→ ${JSON.stringify(got)}`);
}

const simCases: Array<[string, string, boolean]> = [
  ["asesinan a fotoperiodista en guerrero", "asesinan a fotoperiodista en guerrero", true],
  [
    "la calidad de la libertad de expresion en mexico",
    "la calidad de la libertad de expresion en mexico - proyecto puente",
    true,
  ],
  ["asesinan a fotoperiodista en guerrero", "asesinan a un fotógrafo en sinaloa", false],
  ["cpj condena asesinato de periodista en mexico", "cpj condena asesinato de periodista en mexico", true],
];
for (const [a, b, expect] of simCases) {
  const s = titleSimilarity(normalizeTitle(a), normalizeTitle(b));
  const ok = s >= 0.9 === expect;
  if (!ok) fail++;
  console.log(ok ? "PASS" : "FAIL", `similarity=${s.toFixed(2)} (expect ${expect ? ">=0.9" : "<0.9"})`, a.slice(0, 45));
}

console.log(fail === 0 ? "\nALL DEDUP TESTS PASS" : `\n${fail} FAILURES`);
if (fail > 0) process.exit(1);
