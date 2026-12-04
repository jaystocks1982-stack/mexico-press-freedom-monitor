/**
 * Discovery helper tests (GDELT + Bing News) — run with `npm test`.
 * Verifies that only direct canonical publisher URLs can ever be saved:
 * Bing wrapper links must resolve to their `url=` param, and unusable
 * wrappers must be rejected (never stored as bing.com links).
 */

import { extractBingCanonical } from "../src/lib/bingNews";
import { gdeltDateToIso, gdeltRequestUrl, GDELT_QUERIES } from "../src/lib/gdelt";
import { publisherFromUrl } from "../src/lib/scraper/fetch";
import { isBlockedAggregatorUrl, normalizeUrl } from "../src/lib/scraper/normalize";
import {
  decodeGoogleNewsUrl,
  decodeLegacyToken,
  parseGartUrlResponse,
} from "../src/lib/googleNewsDecoder";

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

// A news.google.com wrapper smuggled inside Bing's url= param must be rejected
const gnews =
  "https://www.bing.com/news/search?q=x&url=" +
  encodeURIComponent("https://news.google.com/rss/articles/CBMixyz");
check(
  "news.google.com inside bing url= param is rejected",
  extractBingCanonical(gnews) === null
);
check(
  "direct news.google.com link is rejected",
  extractBingCanonical("https://news.google.com/rss/articles/CBMixyz") === null
);

// ── Hard aggregator-domain blocklist (final URL sanitizer) ─────────────────
check(
  "news.google.com rss article URL is blocked",
  isBlockedAggregatorUrl("https://news.google.com/rss/articles/CBMixyz") === true
);
check(
  "bing apiclick wrapper unpacking to news.google.com is rejected by sanitizer AND extractor",
  (() => {
    const wrapper =
      "https://www.bing.com/news/apiclick.aspx?url=" +
      encodeURIComponent("https://news.google.com/rss/articles/CBMiabc");
    const canonical = extractBingCanonical(wrapper);
    return canonical === null && isBlockedAggregatorUrl(wrapper) === true;
  })()
);
check(
  "google.com / bing.com / msn.com / yahoo.com hosts are blocked",
  [
    "https://www.google.com/search?q=x",
    "https://www.bing.com/news/search?q=x",
    "https://www.msn.com/en-us/news",
    "https://news.yahoo.com/article",
  ].every(isBlockedAggregatorUrl)
);
check(
  "legit publisher URLs pass the sanitizer",
  !isBlockedAggregatorUrl(normalizeUrl("https://www.proceso.com.mx/2026/02/14/nota/")!)
    && !isBlockedAggregatorUrl("https://oem.com.mx/elsoldesinaloa/noticia/1")
    && !isBlockedAggregatorUrl("https://r3d.mx/2026/11/26/nota")
);

// ── Google News decoder (pure parts + graceful null fallback) ──────────────
check(
  "legacy base64 token decodes to embedded canonical URL",
  decodeLegacyToken(Buffer.from("see https://www.proceso.com.mx/2026/02/14/nota-x/ for details").toString("base64")) ===
    "https://www.proceso.com.mx/2026/02/14/nota-x/"
);
check(
  "legacy token without URL → null",
  decodeLegacyToken(Buffer.from("no url here").toString("base64")) === null
);
check(
  "batchexecute garturlres parsing extracts canonical URL",
  parseGartUrlResponse(`)]}'\n\n[["wrb.fr","Fbv4je","[]",null,null,null,"generic"],["garturlres","ok","https://www.animalpolitico.com/noticia/123"]]`) ===
    "https://www.animalpolitico.com/noticia/123"
);
check(
  "batchexecute garbage → null",
  parseGartUrlResponse("not json at all") === null
);
async function asyncDecoderChecks() {
  check(
    "non-google URL passes through decodeGoogleNewsUrl untouched",
    (await decodeGoogleNewsUrl("https://www.jornada.com.mx/2026/12/03/nota")) ===
      "https://www.jornada.com.mx/2026/12/03/nota"
  );
  check(
    "undecodable google wrapper → null (never saved) when no proxy/network",
    (await decodeGoogleNewsUrl("https://news.google.com/rss/articles/AU_yqLtest123")) === null
  );
}
void asyncDecoderChecks().finally(() => {
  console.log(`\n${pass} passed, ${fail} failed`);
  if (fail > 0) process.exit(1);
});

// GDELT request URL shape
check(
  "gdelt url has mode=artlist&format=json&timespan=30d&maxrecords=75",
  (() => {
    const u = new URL(gdeltRequestUrl(GDELT_QUERIES[0].q));
    return (
      u.searchParams.get("mode") === "artlist" &&
      u.searchParams.get("format") === "json" &&
      u.searchParams.get("timespan") === "30d" &&
      u.searchParams.get("maxrecords") === "75" &&
      u.searchParams.get("query") === GDELT_QUERIES[0].q
    );
  })()
);

// GDELT queries stay Mexico-anchored (sourcecountry:MX, "Mexico", or Mexican domainis: sweep)
check(
  "every gdelt query anchors Mexico (sourcecountry:MX / Mexico / Mexican domainis)",
  GDELT_QUERIES.every((q) => /sourcecountry:MX|"Mexico"|Mexico|domainis:/i.test(q.q))
);

// domain sweep is flagged mexicoScoped and capped at 100 records
check(
  "oem/magazine domain sweep query is mexicoScoped with maxrecords=100",
  (() => {
    const q = GDELT_QUERIES.find((x) => x.q.includes("domainis:oem.com.mx"));
    if (!q || !q.mexicoScoped || q.maxRecords !== 100) return false;
    const u = new URL(gdeltRequestUrl(q.q, q.maxRecords));
    return u.searchParams.get("maxrecords") === "100";
  })()
);

// OEM path → regional paper name mapping
check(
  "oem.com.mx/elsoldesinaloa → El Sol de Sinaloa",
  publisherFromUrl("https://oem.com.mx/elsoldesinaloa/noticia/123") === "El Sol de Sinaloa"
);
check(
  "oem.com.mx/diariodexalapa → Diario de Xalapa",
  publisherFromUrl("https://oem.com.mx/diariodexalapa/noticia/456") === "Diario de Xalapa"
);
check(
  "noroeste.com.mx → Noroeste",
  publisherFromUrl("https://www.noroeste.com.mx/sinaloa/nota/1") === "Noroeste"
);
check(
  "reforma.com → Reforma",
  publisherFromUrl("https://www.reforma.com/portada/nota/2") === "Reforma"
);

// GDELT seendate conversion
check(
  "gdelt seendate converts to ISO",
  gdeltDateToIso("20260214T153000Z") === "2026-02-14T15:30:00Z"
);
check("gdelt invalid seendate → null", gdeltDateToIso("bogus") === null);
