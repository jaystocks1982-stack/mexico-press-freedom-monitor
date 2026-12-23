/**
 * Article thumbnail pipeline tests — run with `npm test`.
 * Covers sanitizeImageUrl, the RSS image cascade (media:content →
 * media:thumbnail → enclosure → first <img>), and the og:image fallback.
 */

import {
  extractImagesFromFeedXml,
  ogImageFromHtml,
  sanitizeImageUrl,
} from "../src/lib/scraper/fetch";

import { BACKFILL_LIMIT, isMissingColumnError, summarizeBackfill } from "../src/lib/backfillImages";

let pass = 0;
let fail = 0;
function check(name: string, cond: boolean) {
  if (cond) pass++;
  else fail++;
  console.log(cond ? "PASS" : "FAIL", name);
}

function feedXml(itemInner: string, link = "https://example.com/a"): string {
  return `<?xml version="1.0"?>
<rss version="2.0" xmlns:media="http://search.yahoo.com/mrss/" xmlns:content="http://purl.org/rss/1.0/modules/content/">
  <channel><title>t</title>
    <item><title>x</title><link>${link}</link>${itemInner}</item>
  </channel>
</rss>`;
}

function main() {
  // ── sanitizeImageUrl ────────────────────────────────────────────────────
  check("https URL passes through", sanitizeImageUrl("https://cdn.example.com/img.jpg") === "https://cdn.example.com/img.jpg");
  check("http is upgraded to https", sanitizeImageUrl("http://cdn.example.com/img.jpg") === "https://cdn.example.com/img.jpg");
  check("protocol-relative upgraded via base",
    sanitizeImageUrl("//cdn.example.com/img.png", "https://example.com/a") === "https://cdn.example.com/img.png");
  check("data: URI rejected", sanitizeImageUrl("data:image/png;base64,AAAA") === null);
  check("1x1 tracking pixel rejected", sanitizeImageUrl("https://cdn.example.com/1x1.gif") === null);
  check("tracker path rejected", sanitizeImageUrl("https://tracker.example.com/pixel.gif") === null);
  check("generic logo path rejected", sanitizeImageUrl("https://example.com/assets/logo.png") === null);
  check("doubleclick host rejected", sanitizeImageUrl("https://ad.doubleclick.net/x.png") === null);
  check("garbage rejected", sanitizeImageUrl("not a url") === null);
  check("null/empty rejected", sanitizeImageUrl(null) === null && sanitizeImageUrl("") === null);

  // ── RSS cascade: media:content wins ─────────────────────────────────────
  {
    const xml = feedXml(`
      <media:content url="https://cdn.example.com/big.jpg" width="800" height="450" medium="image"/>
      <media:thumbnail url="https://cdn.example.com/thumb.jpg"/>
      <enclosure url="https://cdn.example.com/enc.jpg" type="image/jpeg"/>
      <content:encoded><![CDATA[<p><img src="https://cdn.example.com/inline.jpg"/></p>]]></content:encoded>`);
    const m = extractImagesFromFeedXml(xml);
    check("media:content beats thumbnail/enclosure/img",
      m.get("https://example.com/a") === "https://cdn.example.com/big.jpg");
  }

  // ── media:thumbnail when no media:content ───────────────────────────────
  {
    const xml = feedXml(`
      <media:thumbnail url="https://cdn.example.com/thumb.webp"/>
      <enclosure url="https://cdn.example.com/enc.jpg" type="image/jpeg"/>`);
    check("media:thumbnail beats enclosure",
      extractImagesFromFeedXml(xml).get("https://example.com/a") === "https://cdn.example.com/thumb.webp");
  }

  // ── enclosure by type and by extension ──────────────────────────────────
  {
    const a = extractImagesFromFeedXml(feedXml(`<enclosure url="https://cdn.example.com/e1.jpg" type="image/jpeg"/>`, "https://example.com/1"));
    check("enclosure type=image/* accepted", a.get("https://example.com/1") === "https://cdn.example.com/e1.jpg");
    const b = extractImagesFromFeedXml(feedXml(`<enclosure url="https://cdn.example.com/e2.png?w=600" type="application/octet-stream"/>`, "https://example.com/2"));
    check("enclosure accepted by .png extension even with non-image type",
      b.get("https://example.com/2") === "https://cdn.example.com/e2.png?w=600");
  }

  // ── first <img> in content:encoded, incl. data-src ──────────────────────
  {
    const a = extractImagesFromFeedXml(feedXml(
      `<content:encoded><![CDATA[<img src="https://cdn.example.com/first.jpg" width="600"/> <img src="https://cdn.example.com/second.jpg"/>]]></content:encoded>`,
      "https://example.com/3"));
    check("first <img> in content:encoded used", a.get("https://example.com/3") === "https://cdn.example.com/first.jpg");
    const b = extractImagesFromFeedXml(feedXml(
      `<description><![CDATA[<img data-src="https://cdn.example.com/lazy.jpg"/>]]></description>`,
      "https://example.com/4"));
    check("data-src used when src missing", b.get("https://example.com/4") === "https://cdn.example.com/lazy.jpg");
  }

  // ── invalid images yield null ───────────────────────────────────────────
  {
    const a = extractImagesFromFeedXml(feedXml(
      `<media:thumbnail url="https://cdn.example.com/1x1.gif"/>`, "https://example.com/5"));
    check("pixel-only item → null", a.get("https://example.com/5") === null);
    const b = extractImagesFromFeedXml(feedXml(`<description>no image here</description>`, "https://example.com/6"));
    check("no image fields → null", b.get("https://example.com/6") === null);
  }

  // ── og:image / twitter:image fallback parsing ───────────────────────────
  {
    const html = `<html><head>
      <meta property="og:image" content="https://cdn.example.com/og.jpg"/>
      <meta name="twitter:image" content="https://cdn.example.com/tw.jpg"/>
    </head></html>`;
    check("og:image preferred", ogImageFromHtml(html, "https://example.com/a") === "https://cdn.example.com/og.jpg");
    const twOnly = `<html><head><meta name="twitter:image" content="https://cdn.example.com/tw.jpg"/></head></html>`;
    check("twitter:image fallback", ogImageFromHtml(twOnly, "https://example.com/a") === "https://cdn.example.com/tw.jpg");
    const rel = `<html><head><meta property="og:image" content="//cdn.example.com/rel.jpg"/></head></html>`;
    check("protocol-relative og:image upgraded",
      ogImageFromHtml(rel, "https://example.com/a") === "https://cdn.example.com/rel.jpg");
    const bad = `<html><head><meta property="og:image" content="data:image/png;base64,AA"/></head></html>`;
    check("data: og:image rejected → null", ogImageFromHtml(bad, "https://example.com/a") === null);
    check("no meta → null", ogImageFromHtml("<html><head></head></html>") === null);
  }

  // ── backfill-images summary helpers ─────────────────────────────────────
  {
    const r = summarizeBackfill({ checked: 25, updated: 18, remaining: 142, sampleErrors: ["a", "b"] });
    check("summarizeBackfill passes counts through",
      r.checked === 25 && r.updated === 18 && r.remaining === 142);
    check("summarizeBackfill caps sampleErrors at 5",
      summarizeBackfill({ checked: 1, updated: 0, remaining: 9, sampleErrors: ["1","2","3","4","5","6","7"] }).sampleErrors.length === 5);
    check("summarizeBackfill clamps updated <= checked",
      summarizeBackfill({ checked: 3, updated: 99, remaining: 0 }).updated === 3);
    check("summarizeBackfill falls back to checked-updated when remaining is -1",
      summarizeBackfill({ checked: 10, updated: 4, remaining: -1 }).remaining === 6);
    check("BACKFILL_LIMIT is 25 (per spec)", BACKFILL_LIMIT === 25);
    check("isMissingColumnError true for 42703/image_url", isMissingColumnError("42703 column articles.image_url does not exist") === true);
    check("isMissingColumnError true for PGRST204 image_url", isMissingColumnError("PGRST204 image_url") === true);
    check("isMissingColumnError false for unrelated errors", isMissingColumnError("connection timeout") === false);
  }

  console.log(`\n${pass} passed, ${fail} failed`);
  if (fail > 0) process.exit(1);
}

main();
