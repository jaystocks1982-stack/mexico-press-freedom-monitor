/**
 * Per-post OG/Twitter metadata helpers — run with `npm test`.
 */

import {
  headlineFontSize,
  postBadge,
  postExcerpt,
  postMetadata,
  postOgTitle,
  postPageUrl,
  stripMarkdown,
} from "../src/lib/postMeta";
import type { BlogPost } from "../src/lib/types";

let pass = 0;
let fail = 0;
function check(name: string, cond: boolean) {
  if (cond) pass++;
  else fail++;
  console.log(cond ? "PASS" : "FAIL", name);
}

const post = {
  id: "1",
  blog_type: "commentary" as const,
  slug: "why-mexico-press-freedom-matters",
  title_en: "Why Mexico's press freedom matters",
  title_es: "Por qué importa la libertad de prensa en México",
  summary_en: "A short analysis of the risks facing Mexican journalists.",
  summary_es: "Un análisis breve.",
  body_en: "## Heading\n\nSome **bold** text with a [link](https://example.com).",
  body_es: "",
  author: "Jan-Albert Hootsen",
  published: true,
  published_at: "2026-03-01T10:00:00.000Z",
  show_in_feed: true,
  featured: false,
  homepage_article_id: null,
  created_at: "2026-03-01T00:00:00.000Z",
  updated_at: "2026-03-01T00:00:00.000Z",
} as BlogPost;

// ── stripMarkdown / postExcerpt ─────────────────────────────────────────────
check("stripMarkdown removes headings, bold, links",
  stripMarkdown(post.body_en) === "Heading Some bold text with a link.");
check("postExcerpt prefers summary_en", postExcerpt(post) === post.summary_en);
{
  const noSummary = { ...post, summary_en: null, summary_es: null, body_en: "word ".repeat(40) };
  const ex = postExcerpt(noSummary, 50);
  check("falls back to body_en stripped, ≤ 51 chars + ellipsis", ex.length <= 51 && ex.endsWith("…"));
  const long = postExcerpt({ ...post, summary_en: null, body_en: "word ".repeat(100) }, 160);
  check("long excerpt cut at word boundary ≤ 161 chars", long.length <= 161 && long.endsWith("…"));
  check("empty everything → empty string", postExcerpt({ ...post, summary_en: null, body_en: "", summary_es: "", body_es: "" }) === "");
}

// ── postOgTitle / postPageUrl / postBadge ───────────────────────────────────
check("postOgTitle uses title_en", postOgTitle(post) === post.title_en);
check("postOgTitle falls back to title_es", postOgTitle({ ...post, title_en: "" }) === post.title_es);
check("commentary canonical url", postPageUrl("commentary", post.slug) === "https://www.mexicopressmonitor.org/commentary/why-mexico-press-freedom-matters");
check("dev canonical url", postPageUrl("dev", post.slug) === "https://www.mexicopressmonitor.org/dev-blog/why-mexico-press-freedom-matters");
check("commentary badge bilingual", postBadge("commentary") === "COMMENTARY · OPINIÓN");
check("dev badge bilingual", postBadge("dev") === "DEV BLOG · BLOG TÉCNICO");

// ── postMetadata shape ──────────────────────────────────────────────────────
{
  const md = postMetadata(post, "commentary");
  check("title has site suffix", md.title === "Why Mexico's press freedom matters — Mexico Press Freedom Monitor");
  check("description = summary", md.description === post.summary_en);
  const og = md.openGraph as Record<string, unknown>;
  check("OG type article + publishedTime + siteName + url",
    og.type === "article" && og.publishedTime === "2026-03-01T10:00:00.000Z" &&
    og.siteName === "Mexico Press Freedom Monitor" &&
    og.url === "https://www.mexicopressmonitor.org/commentary/why-mexico-press-freedom-matters");
  const ogImages = (md.openGraph as { images?: Array<{ url: string; width: number; height: number }> }).images;
  check("OG images point at static /og-logo.png 1200x630",
    Array.isArray(ogImages) && ogImages[0]?.url === "https://www.mexicopressmonitor.org/og-logo.png" &&
    ogImages[0]?.width === 1200 && ogImages[0]?.height === 630);
  const tw = md.twitter as Record<string, unknown>;
  check("twitter summary_large_image with title+description",
    tw.card === "summary_large_image" && tw.title === post.title_en && tw.description === post.summary_en);
  check("twitter images use static og-logo.png",
    Array.isArray(tw.images) && tw.images[0] === "https://www.mexicopressmonitor.org/og-logo.png");
  check("canonical alternates set", Boolean((md.alternates as { canonical?: string })?.canonical?.includes("/commentary/")));

  const dev = postMetadata({ ...post, blog_type: "dev" }, "dev");
  check("dev metadata url uses /dev-blog/", String((dev.openGraph as { url?: string }).url).includes("/dev-blog/"));
}

// ── headlineFontSize never clips ────────────────────────────────────────────
check("short headline large font", headlineFontSize("Short title") === 66);
check("medium headline", headlineFontSize("x".repeat(80)) === 54);
check("long headline smaller", headlineFontSize("x".repeat(120)) === 46);
check("very long headline smallest", headlineFontSize("x".repeat(200)) === 40);

console.log(`\n${pass} passed, ${fail} failed`);
if (fail > 0) process.exit(1);
