/**
 * Blog helper tests — run with `npm test`.
 * Covers slug generation and the commentary → homepage article sync shape.
 */

import {
  commentaryArticleFromPost,
  commentaryUrl,
  slugify,
  uniqueSlug,
} from "../src/lib/blog";
import { isBlockedAggregatorUrl } from "../src/lib/scraper/normalize";

let pass = 0;
let fail = 0;
function check(name: string, cond: boolean) {
  if (cond) pass++;
  else fail++;
  console.log(cond ? "PASS" : "FAIL", name);
}

// ── slugify ──
check("slugify basic", slugify("Hello World!") === "hello-world");
check(
  "slugify strips accents",
  slugify("Asesinan a periodista en Culiacán, Sinaloa") === "asesinan-a-periodista-en-culiacan-sinaloa"
);
check("slugify empty → empty string", slugify("!!!") === "");

// ── uniqueSlug ──
{
  const existing = new Set(["hello-world", "hello-world-2"]);
  check("uniqueSlug keeps free slug", uniqueSlug("Hello World", new Set()) === "hello-world");
  check(
    "uniqueSlug appends -3 when taken",
    uniqueSlug("Hello World", existing) === "hello-world-3"
  );
}

// ── commentary → homepage article sync shape ──
{
  const post = {
    slug: "why-mexico-press-freedom-matters",
    title_en: "Why Mexico's press freedom matters",
    title_es: "Por qué importa la libertad de prensa en México",
    summary_en: "A short analysis.",
    summary_es: "Un análisis breve.",
    published_at: "2026-02-14T15:00:00Z",
  };
  const en = commentaryArticleFromPost(post, "en");
  check("commentary url is our own /commentary/<slug> page",
    en.url === commentaryUrl(post.slug) && en.url.startsWith("https://www.mexicopressmonitor.org/commentary/"));
  check("commentary url passes the aggregator blocklist", !isBlockedAggregatorUrl(en.url));
  check("commentary source label", en.source_name === "Mexico Press Monitor — Commentary");
  check("commentary EN title used", en.title === post.title_en);
  check("commentary summary + published_at carried", en.summary === post.summary_en && en.published_at === post.published_at);
  check("commentary tagged Nacional/general, not featured/hidden",
    en.state === "Nacional" && en.incident_type === "general" && !en.is_featured && !en.is_hidden);
  const es = commentaryArticleFromPost(post, "es");
  check("commentary ES variant uses title_es", es.title === post.title_es);
}

console.log(`\n${pass} passed, ${fail} failed`);
if (fail > 0) process.exit(1);
