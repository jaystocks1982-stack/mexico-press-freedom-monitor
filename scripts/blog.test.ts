/**
 * Blog helper tests — run with `npm test`.
 * Covers slug generation and the commentary → homepage article sync shape.
 */

import {
  commentaryArticleFromPost,
  commentaryUrl,
  devBlogUrl,
  missingColumnFromError,
  mutateBlogPosts,
  postArticleFromPost,
  singleFeaturedPost,
  slugify,
  uniqueSlug,
  withoutColumn,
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

// ── postArticleFromPost: both blog types map to the homepage feed ──
{
  const base = {
    slug: "my-post",
    title_en: "My Post",
    title_es: "Mi publicación",
    summary_en: "EN summary",
    summary_es: "Resumen ES",
    published_at: "2026-03-01T10:00:00Z",
  };
  const com = postArticleFromPost({ ...base, blog_type: "commentary", featured: false });
  check("commentary post maps to /commentary/<slug> url", com.url === commentaryUrl("my-post"));
  check("commentary post source label", com.source_name === "Mexico Press Monitor — Commentary");
  check("commentary post not featured by default", com.is_featured === false);

  const dev = postArticleFromPost({ ...base, blog_type: "dev", featured: true });
  check("dev post maps to /dev-blog/<slug> url", dev.url === devBlogUrl("my-post"));
  check("dev post source label", dev.source_name === "Mexico Press Monitor — Dev Blog");
  check("dev post featured flag maps to is_featured", dev.is_featured === true);
  check("dev post url passes the aggregator blocklist", !isBlockedAggregatorUrl(dev.url));
}

// ── singleFeaturedPost: featured precedence (single hero lead) ──
{
  const posts = [
    { id: "a", featured: true, published: true, published_at: "2026-01-01T00:00:00Z" },
    { id: "b", featured: true, published: true, published_at: "2026-03-01T00:00:00Z" },
    { id: "c", featured: false, published: true, published_at: "2026-04-01T00:00:00Z" },
    { id: "d", featured: true, published: false, published_at: null },
  ];
  check("singleFeaturedPost picks newest featured+published", singleFeaturedPost(posts) === "b");
  check("singleFeaturedPost ignores unpublished featured", singleFeaturedPost([posts[3]]) === null);
  check("singleFeaturedPost null when none featured", singleFeaturedPost([posts[2]]) === null);
}

// ── missingColumnFromError / withoutColumn / mutateBlogPosts ─────────────
const asyncPart = (async () => {
  const schemaErr = {
    code: "PGRST204",
    message: "Could not find the 'featured' column of 'blog_posts' in the schema cache",
  };
  check("missingColumnFromError parses the exact reported error",
    missingColumnFromError(schemaErr) === "featured");
  check("missingColumnFromError handles 42703",
    missingColumnFromError({ code: "42703", message: `column "show_in_feed" does not exist` }) === "show_in_feed");
  check("missingColumnFromError null for unrelated errors",
    missingColumnFromError({ code: "23505", message: "duplicate key" }) === null &&
    missingColumnFromError(null) === null &&
    missingColumnFromError({ code: "PGRST204", message: "no column here" }) === null);

  const row = { title_en: "T", featured: true, show_in_feed: true };
  const stripped = withoutColumn(row, "featured");
  check("withoutColumn drops only the named key",
    !Object.prototype.hasOwnProperty.call(stripped, "featured") &&
      (stripped as typeof row).title_en === "T" &&
      (stripped as typeof row).show_in_feed === true);
  check("withoutColumn returns same object when key absent",
    withoutColumn(row, "nope") === row);
  check("withoutColumn does not mutate the input", "featured" in row);

  // mutateBlogPosts: first attempt fails on 'featured', retry strips it and succeeds
  const attempts: any[] = [];
  const res = await mutateBlogPosts(
    async (r) => {
      attempts.push(r);
      if ("featured" in r) {
        return { data: null, error: { code: "PGRST204", message: "Could not find the 'featured' column of 'blog_posts' in the schema cache" } };
      }
      return { data: { id: "1", ...r }, error: null };
    },
    { title_en: "Hello", featured: true, show_in_feed: false }
  );
  check("mutateBlogPosts strips missing column and retries successfully",
    res.error === null && attempts.length === 2 && !("featured" in attempts[1]));
  check("mutateBlogPosts keeps other columns in the retry",
    attempts[1].title_en === "Hello" && attempts[1].show_in_feed === false);

  // non-column errors are returned untouched, no infinite loop
  const res2 = await mutateBlogPosts(
    async () => ({ data: null, error: { code: "23505", message: "duplicate key value" } }),
    { title_en: "X", featured: true }
  );
  check("mutateBlogPosts passes through non-schema errors without retry",
    res2.error?.code === "23505");

  // multiple missing columns stripped one by one
  const attempts3: any[] = [];
  const res3 = await mutateBlogPosts(
    async (r) => {
      attempts3.push(r);
      const missing = ["featured", "homepage_article_id"].find((c) => c in r);
      if (missing) {
        return { data: null, error: { code: "PGRST204", message: `Could not find the '${missing}' column of 'blog_posts' in the schema cache` } };
      }
      return { data: { ok: true }, error: null };
    },
    { title_en: "Y", featured: true, homepage_article_id: "abc" }
  );
  check("mutateBlogPosts strips multiple missing columns across retries",
    res3.error === null && attempts3.length === 3 && !("featured" in attempts3[2]) && !("homepage_article_id" in attempts3[2]));
})();

asyncPart.then(() => {
  console.log(`\n${pass} passed, ${fail} failed`);
  if (fail > 0) process.exit(1);
});
