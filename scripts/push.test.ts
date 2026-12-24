/**
 * Web Push payload builder tests — run with `npm test`.
 */

import {
  BURST_THRESHOLD,
  buildArticlePayload,
  buildSummaryPayload,
  headlineFor,
  isGoneStatus,
  shouldSummarize,
} from "../src/lib/push";
import type { Article } from "../src/lib/types";

let pass = 0;
let fail = 0;
function check(name: string, cond: boolean) {
  if (cond) pass++;
  else fail++;
  console.log(cond ? "PASS" : "FAIL", name);
}

const base: Article = {
  id: "1",
  title: "Asesinan a periodista en Oaxaca",
  url: "https://www.eluniversal.com.mx/nota/123",
  source_name: "El Universal",
  source_type: "national",
  language: "es",
  published_at: "2026-01-01T00:00:00Z",
  summary: null,
  title_en: "Journalist killed in Oaxaca",
  summary_en: null,
  title_es: null,
  summary_es: null,
  image_url: "https://cdn.example.com/photo.jpg",
  state: "Oaxaca",
  incident_type: "killing",
  is_featured: false,
  is_hidden: false,
  created_at: "2026-01-01T00:00:00Z",
};

// ── headlineFor: subscriber language preference ───────────────────────────
check("EN subscriber gets title_en", headlineFor(base, "en") === "Journalist killed in Oaxaca");
check("ES subscriber gets original title", headlineFor(base, "es") === "Asesinan a periodista en Oaxaca");
check("EN falls back to original when no title_en",
  headlineFor({ ...base, title_en: null }, "en") === base.title);
check("ES uses title_es when present",
  headlineFor({ ...base, title_es: "Título ES manual" }, "es") === "Título ES manual");

// ── buildArticlePayload ─────────────────────────────────────────────────────
{
  const en = buildArticlePayload(base, "en");
  check("EN title = site · outlet", en.title === "Mexico Press Freedom Monitor · El Universal");
  check("EN body = English headline", en.body === "Journalist killed in Oaxaca");
  check("url + icon + badge set", en.url === base.url && en.icon === "/og-logo.png" && en.badge === "/og-logo.png");
  check("image included for valid https image_url", en.image === "https://cdn.example.com/photo.jpg");

  const es = buildArticlePayload(base, "es");
  check("ES title localized", es.title === "Monitor de Libertad de Prensa · El Universal");
  check("ES body = Spanish headline", es.body === "Asesinan a periodista en Oaxaca");

  const noImg = buildArticlePayload({ ...base, image_url: null }, "en");
  check("no image field when image_url null", !("image" in noImg) || noImg.image === undefined);
  const badImg = buildArticlePayload({ ...base, image_url: "http://insecure.example/x.png" }, "en");
  check("non-https image_url excluded from image field", badImg.image === undefined);
}

// ── burst summary ───────────────────────────────────────────────────────────
check("shouldSummarize false below threshold", !shouldSummarize(BURST_THRESHOLD - 1));
check("shouldSummarize true at threshold", shouldSummarize(BURST_THRESHOLD));
{
  const s = buildSummaryPayload(7, "en");
  check("summary EN", s.title === "Mexico Press Freedom Monitor" && s.body === "7 new press freedom headlines" && s.url === "https://www.mexicopressmonitor.org");
  const sEs = buildSummaryPayload(7, "es");
  check("summary ES", sEs.title === "Monitor de Libertad de Prensa" && sEs.body.includes("7") && sEs.body.includes("libertad de prensa"));
  check("summary has no image", s.image === undefined);
}

// ── isGoneStatus ────────────────────────────────────────────────────────────
check("404 is gone", isGoneStatus(404));
check("410 is gone", isGoneStatus(410));
check("429 not gone", !isGoneStatus(429));
check("undefined not gone", !isGoneStatus(undefined));

console.log(`\n${pass} passed, ${fail} failed`);
if (fail > 0) process.exit(1);
