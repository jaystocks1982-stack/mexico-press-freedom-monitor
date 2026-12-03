/**
 * Discovery helper tests (GDELT + Bing News) — run with `npm test`.
 * Verifies that only direct canonical publisher URLs can ever be saved:
 * Bing wrapper links must resolve to their `url=` param, and unusable
 * wrappers must be rejected (never stored as bing.com links).
 */

import { extractBingCanonical } from "../src/lib/bingNews";
import { gdeltDateToIso, gdeltRequestUrl, GDELT_QUERIES } from "../src/lib/gdelt";

let pass = 0;
let fail = 0;
function check(name: string, cond: boolean) {
  if (cond) pass++;
  else fail++;
  console.log(cond ? "PASS" : "FAIL", name);
}

// Bing wrapper → canonical publisher URL from url= param
const wrapped =
  "https://www.bing.com/news/search?q=periodista+agredido&url=" +
  encodeURIComponent("https://www.proceso.com.mx/2026/02/14/agresion-periodista-guerrero/");
check(
  "bing wrapper resolves to canonical url= param",
  extractBingCanonical(wrapped) === "https://www.proceso.com.mx/2026/02/14/agresion-periodista-guerrero/"
);

// Already-direct link passes through untouched
check(
  "direct publisher link passes through",
  extractBingCanonical("https://aristeguinoticias.com/2026/02/14/nota/") ===
    "https://aristeguinoticias.com/2026/02/14/nota/"
);

// Bing wrapper without url param → null (must NOT be saved)
check(
  "bing wrapper without url param is rejected",
  extractBingCanonical("https://www.bing.com/news/search?q=test") === null
);

// Garbage → null
check("garbage link is rejected", extractBingCanonical("not a url") === null);

// GDELT request URL shape
check(
  "gdelt url has mode=artlist&format=json&timespan=14d&maxrecords=100",
  (() => {
    const u = new URL(gdeltRequestUrl(GDELT_QUERIES[0].q));
    return (
      u.searchParams.get("mode") === "artlist" &&
      u.searchParams.get("format") === "json" &&
      u.searchParams.get("timespan") === "14d" &&
      u.searchParams.get("maxrecords") === "100" &&
      u.searchParams.get("query") === GDELT_QUERIES[0].q
    );
  })()
);

// GDELT queries stay Mexico-anchored
check(
  "every gdelt query anchors Mexico (sourcecountry:MX or 'Mexico')",
  GDELT_QUERIES.every((q) => /sourcecountry:MX|"Mexico"|Mexico/i.test(q.q))
);

// GDELT seendate conversion
check(
  "gdelt seendate converts to ISO",
  gdeltDateToIso("20260214T153000Z") === "2026-02-14T15:30:00Z"
);
check("gdelt invalid seendate → null", gdeltDateToIso("bogus") === null);

console.log(`\n${pass} passed, ${fail} failed`);
if (fail > 0) process.exit(1);
