/**
 * Translation fallback + EN/ES display tests — run with `npm test`.
 */

import { extractJsonObject, normalizeLang, translateBatch, translateText, translateToEnglish, translateToSpanish, type Translation } from "../src/lib/translate";
import { resolveDisplayText } from "../src/lib/display";

let pass = 0;
let fail = 0;
function check(name: string, cond: boolean) {
  if (cond) pass++;
  else fail++;
  console.log(cond ? "PASS" : "FAIL", name);
}

async function main() {
  // ── extractJsonObject ─────────────────────────────────────────────────────
  check("plain JSON object parses",
    JSON.stringify(extractJsonObject('{"title_en":"A","summary_en":"B"}')) === '{"title_en":"A","summary_en":"B"}');
  check("fenced ```json block parses",
    extractJsonObject('```json\n{"title_en":"A"}\n```')?.title_en === "A");
  check("JSON embedded in prose parses",
    extractJsonObject('Here you go: {"title_en":"X"} hope it helps')?.title_en === "X");
  check("garbage → null", extractJsonObject("no json here") === null);
  check("empty → null", extractJsonObject("") === null);
  check("broken JSON → null", extractJsonObject('{"title_en":') === null);

  // ── translateToEnglish fallback (no API key configured in tests) ──────────
  {
    const savedM = process.env.MISTRAL_API_KEY;
    const savedO = process.env.OPENAI_API_KEY;
    delete process.env.MISTRAL_API_KEY;
    delete process.env.OPENAI_API_KEY;
    const t = await translateToEnglish("Asesinan a periodista en Oaxaca", "Resumen");
    check("no API key → null translation (never throws)", t.title_en === null && t.summary_en === null);
    check("no API key → error message is surfaced, not swallowed",
      typeof t.error === "string" && t.error.includes("MISTRAL_API_KEY"));
    if (savedM) process.env.MISTRAL_API_KEY = savedM;
    if (savedO) process.env.OPENAI_API_KEY = savedO;
  }

  // ── resolveDisplayText: EN vs ES rendering ────────────────────────────────
  {
    const esArticle = {
      title: "Asesinan a fotoperiodista en Chilpancingo",
      summary: "El periodista cubría temas de seguridad.",
      language: "es" as const,
      title_en: "Photojournalist killed in Chilpancingo",
      summary_en: "The journalist covered security issues.",
    };
    const en = resolveDisplayText(esArticle, "en");
    check("EN mode + ES article + title_en → English headline shown",
      en.title === "Photojournalist killed in Chilpancingo" && en.translated === true);
    check("EN mode uses summary_en in the drawer", en.summary === "The journalist covered security issues.");
    check("original Spanish headline preserved for attribution", en.originalTitle === esArticle.title);

    const es = resolveDisplayText(esArticle, "es");
    check("ES mode always shows the original Spanish title",
      es.title === esArticle.title && es.summary === esArticle.summary && !es.translated && es.originalTitle === null);

    const noTrans = { ...esArticle, title_en: null, summary_en: null };
    const enNoTrans = resolveDisplayText(noTrans, "en");
    check("EN mode without translation falls back to original (no fake pill)",
      enNoTrans.title === esArticle.title && !enNoTrans.translated && enNoTrans.originalTitle === null);

    const enArticle = {
      title: "Mexican journalist attacked in CDMX",
      summary: "Police used tear gas.",
      language: "en" as const,
      title_en: null,
      summary_en: null,
    };
    const enView = resolveDisplayText(enArticle, "en");
    check("EN article in EN mode shows original", enView.title === enArticle.title && !enView.translated);
    const esView = resolveDisplayText(enArticle, "es");
    check("EN article in ES mode shows original (no title_es)",
      esView.title === enArticle.title && !esView.translated);

    const blank = { ...esArticle, title_en: "   " };
    check("blank title_en treated as missing", !resolveDisplayText(blank, "en").translated);

    // ES mode + EN article with title_es → Spanish headline + Traducido badge
    const enArticleEs = {
      title: "Mexican journalist attacked in CDMX",
      summary: "Police used tear gas.",
      language: "en" as const,
      title_en: null,
      summary_en: null,
      title_es: "Periodista mexicano agredido en la CDMX",
      summary_es: "La policía usó gas lacrimógeno.",
    };
    const esView2 = resolveDisplayText(enArticleEs, "es");
    check("ES mode + EN article + title_es → Spanish headline shown",
      esView2.title === "Periodista mexicano agredido en la CDMX" && esView2.translated === true);
    check("ES mode uses summary_es in the drawer", esView2.summary === "La policía usó gas lacrimógeno.");
    check("original English headline preserved under ES title", esView2.originalTitle === enArticleEs.title);
    const enView2 = resolveDisplayText(enArticleEs, "en");
    check("EN mode + EN article → original English untouched",
      enView2.title === enArticleEs.title && !enView2.translated && enView2.originalTitle === null);
    const noEs = { ...enArticleEs, title_es: null, summary_es: null };
    check("ES mode without translation → original (no badge)",
      !resolveDisplayText(noEs, "es").translated && resolveDisplayText(noEs, "es").title === noEs.title);
  }

  // EN→ES direction uses the same fallback/error contract
  {
    const savedM = process.env.MISTRAL_API_KEY;
    const savedO = process.env.OPENAI_API_KEY;
    delete process.env.MISTRAL_API_KEY;
    delete process.env.OPENAI_API_KEY;
    const t = await translateToSpanish("Journalist killed in Mexico City", "Police are investigating.");
    check("EN→ES no API key → nulls + error", t.title_es === null && t.summary_es === null && typeof t.error === "string");
    const g = await translateText("Journalist killed", null, "es");
    check("translateText target=es shape", "title_es" in t || ("title" in g && g.title === null));
    if (savedM) process.env.MISTRAL_API_KEY = savedM;
    if (savedO) process.env.OPENAI_API_KEY = savedO;
  }

  // fake key → the HTTP call fails, but the error must be reported
  {
    const savedM = process.env.MISTRAL_API_KEY;
    process.env.MISTRAL_API_KEY = "sk-fake-key-for-test";
    const t = await translateToEnglish("Título", "Resumen");
    check("API failure → nulls + error surfaced",
      t.title_en === null && typeof t.error === "string" && t.error.length > 0);
    if (savedM) process.env.MISTRAL_API_KEY = savedM;
    else delete process.env.MISTRAL_API_KEY;
  }

  // ── normalizeLang: case-insensitive language handling ─────────────────────
  check("normalizeLang('ES') === 'es'", normalizeLang("ES") === "es");
  check("normalizeLang('es') === 'es'", normalizeLang("es") === "es");
  check("normalizeLang('EN') === 'en'", normalizeLang("EN") === "en");
  check("normalizeLang('en') === 'en'", normalizeLang("en") === "en");
  check("normalizeLang('Spanish') === 'es'", normalizeLang("Spanish") === "es");
  check("normalizeLang('English') === 'en'", normalizeLang("English") === "en");
  check("normalizeLang(null) defaults to 'es'", normalizeLang(null) === "es");

  // ── translateBatch: per-item resilience + direction by language ───────────
  {
    const items = [
      { title: "ES uno", summary: "resumen uno", language: "ES" },
      { title: "ES dos (falla)", summary: null, language: "es" },
      { title: "EN one", summary: "summary one", language: "EN" },
      { title: "EN two (throws)", summary: null, language: "en" },
    ];
    const applied: Array<{ title: string; t: Translation }> = [];
    const fakeTranslate = async (title: string, _summary: string | null, target: "en" | "es"): Promise<Translation> => {
      if (title.includes("falla")) return { title: null, summary: null, error: "rate limited 429" };
      if (title.includes("throws")) throw new Error("socket hang up");
      return { title: target === "en" ? `EN:${title}` : `ES:${title}`, summary: "s" } as unknown as Translation;
    };
    const batch = await translateBatch(items, fakeTranslate, (item, t) => {
      applied.push({ title: item.title, t });
    });
    check("translateBatch: 2 ok, 2 failed, batch not aborted", batch.ok === 2 && batch.failed === 2);
    check("translateBatch: direction counts by language (ES→en=1, EN→es=1)",
      batch.okEn === 1 && batch.okEs === 1);
    check("translateBatch: errors collected", batch.errors.length === 2 && batch.errors[0].includes("429"));
    check("translateBatch: onResult fired for every non-throwing item (ok + error-return)",
      applied.length === 3 && applied.some((a) => a.title === "ES dos (falla)" && a.t.error !== undefined));
    check("translateBatch: thrown item counted as failed, not passed to onResult",
      batch.errors.some((e) => e.includes("socket hang up")) && !applied.some((a) => a.title.includes("throws")));
    const esUno = applied.find((a) => a.title === "ES uno");
    const enOne = applied.find((a) => a.title === "EN one");
    check("uppercase 'ES' item translated toward EN", esUno?.t.title === "EN:ES uno");
    check("uppercase 'EN' item translated toward ES", enOne?.t.title === "ES:EN one");
  }

  // ── translateBatch: empty batch is a no-op ────────────────────────────────
  {
    const batch = await translateBatch([], async () => ({ title: "x", summary: null }));
    check("translateBatch([]) → zeros, no throw", batch.ok === 0 && batch.failed === 0);
  }

  console.log(`\n${pass} passed, ${fail} failed`);
  if (fail > 0) process.exit(1);
}

main();
