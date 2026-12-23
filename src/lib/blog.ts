import type { SupabaseClient } from "@supabase/supabase-js";

import type { Article, BlogPost, BlogType } from "./types";

/**
 * Blog helpers: bilingual posts (dev blog + press-freedom commentary) with
 * automatic homepage integration for published commentary posts.
 */

export const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.mexicopressmonitor.org";

export const COMMENTARY_SOURCE_NAME = "Mexico Press Monitor — Commentary";
export const DEVBLOG_SOURCE_NAME = "Mexico Press Monitor — Dev Blog";

/** URL-safe slug from a title (EN or ES). */
export function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

/** Ensure a slug is unique among existing slugs (append -2, -3, …). */
export function uniqueSlug(base: string, existing: Set<string>): string {
  const clean = slugify(base) || "post";
  if (!existing.has(clean)) return clean;
  let i = 2;
  while (existing.has(`${clean}-${i}`)) i++;
  return `${clean}-${i}`;
}

export function commentaryUrl(slug: string): string {
  return `${SITE_URL}/commentary/${slug}`;
}

export function devBlogUrl(slug: string): string {
  return `${SITE_URL}/dev-blog/${slug}`;
}

export function postUrl(post: Pick<BlogPost, "blog_type" | "slug">): string {
  return post.blog_type === "dev" ? devBlogUrl(post.slug) : commentaryUrl(post.slug);
}

export function postSourceName(blogType: BlogType): string {
  return blogType === "dev" ? DEVBLOG_SOURCE_NAME : COMMENTARY_SOURCE_NAME;
}

/**
 * Build the homepage `articles` row for a published blog post (commentary or
 * dev blog). Pure function (unit-tested): the URL is our own post page, which
 * passes the aggregator blocklist, and upserts dedupe on `url`.
 */
export function postArticleFromPost(
  post: Pick<
    BlogPost,
    | "blog_type"
    | "slug"
    | "title_en"
    | "title_es"
    | "summary_en"
    | "summary_es"
    | "published_at"
    | "featured"
  >,
  language: "en" | "es" = "en"
): Omit<Article, "id" | "created_at"> {
  const title = language === "es" ? post.title_es || post.title_en : post.title_en;
  const summary = language === "es" ? post.summary_es ?? post.summary_en : post.summary_en;
  return {
    title,
    url: postUrl(post),
    source_name: postSourceName(post.blog_type),
    source_type: "national",
    language,
    published_at: post.published_at ?? new Date().toISOString(),
    summary: summary ?? null,
    image_url: null,
    state: "Nacional",
    incident_type: "general",
    is_featured: post.featured === true,
    is_hidden: false,
  };
}

/**
 * Parse a PostgREST schema-cache error (42703 / PGRST204, e.g. "Could not
 * find the 'featured' column of 'blog_posts' in the schema cache") and
 * return the missing column name — or null for unrelated errors. Pure.
 */
export function missingColumnFromError(
  error: { code?: string; message?: string } | null | undefined
): string | null {
  if (!error) return null;
  if (error.code !== "42703" && error.code !== "PGRST204") return null;
  const msg = error.message ?? "";
  // PGRST204: "Could not find the 'featured' column of 'blog_posts' …"
  // 42703:    'column "show_in_feed" does not exist'
  const m =
    /['"]([a-z0-9_]+)['"]\s+column\b/i.exec(msg) ??
    /column\s+['"]([a-z0-9_]+)['"]/i.exec(msg);
  return m ? m[1] : null;
}

/** Copy of `row` without the given key (returns `row` unchanged if absent). Pure. */
export function withoutColumn<T extends Record<string, unknown>>(row: T, column: string): T {
  if (!(column in row)) return row;
  const out = { ...row };
  delete out[column];
  return out;
}

/**
 * Run a blog_posts mutation, transparently stripping any column the live
 * schema cache doesn't know yet (42703/PGRST204) and retrying — publishing
 * must never fail just because an optional flag column (featured,
 * show_in_feed, homepage_article_id) isn't migrated yet.
 */
type MutateResult = { data: unknown; error: { code?: string; message?: string } | null };

export async function mutateBlogPosts(
  start: (row: Record<string, unknown>) => PromiseLike<MutateResult>,
  row: Record<string, unknown>
): Promise<MutateResult> {
  let payload = { ...row };
  let result: MutateResult = await start(payload);
  for (let i = 0; i < 5 && result.error; i++) {
    const col = missingColumnFromError(result.error);
    if (!col || !(col in payload)) break;
    payload = withoutColumn(payload, col);
    result = await start(payload);
  }
  return result;
}

/** Backward-compatible wrapper for commentary posts. */
export function commentaryArticleFromPost(
  post: Pick<BlogPost, "slug" | "title_en" | "title_es" | "summary_en" | "summary_es" | "published_at"> & {
    featured?: boolean;
  },
  language: "en" | "es" = "en"
): Omit<Article, "id" | "created_at"> {
  return postArticleFromPost({ blog_type: "commentary", featured: false, ...post }, language);
}

/**
 * Featured precedence (pure, unit-tested): given a list of posts, return the
 * single post that should be pinned as the hero lead — the featured one with
 * the newest published_at; null when none is featured.
 */
export function singleFeaturedPost(
  posts: Pick<BlogPost, "id" | "featured" | "published" | "published_at">[]
): string | null {
  const featured = posts
    .filter((p) => p.featured && p.published)
    .sort((a, b) => (b.published_at ?? "").localeCompare(a.published_at ?? ""));
  return featured[0]?.id ?? null;
}

/** Public read: published posts of one blog, newest first. */
export async function getPublishedPosts(
  supabase: SupabaseClient,
  blogType: BlogType
): Promise<BlogPost[]> {
  const { data, error } = await supabase
    .from("blog_posts")
    .select("*")
    .eq("blog_type", blogType)
    .eq("published", true)
    .order("published_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []) as BlogPost[];
}

export async function getPostBySlug(
  supabase: SupabaseClient,
  blogType: BlogType,
  slug: string
): Promise<BlogPost | null> {
  const { data, error } = await supabase
    .from("blog_posts")
    .select("*")
    .eq("blog_type", blogType)
    .eq("slug", slug)
    .eq("published", true)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return (data as BlogPost | null) ?? null;
}

/**
 * Sync a blog post to the homepage feed (works for both commentary and dev).
 *
 *  - published=true AND show_in_feed=true: upsert the articles row (keyed by
 *    the post's own URL) with is_featured = post.featured, and store its id in
 *    homepage_article_id.
 *  - featured=true additionally unpins every other post/article first, so only
 *    one story is ever the hero lead.
 *  - published=false OR show_in_feed=false: delete the linked articles row
 *    (if any) and clear homepage_article_id.
 */
export async function syncPostToHomepage(
  supabase: SupabaseClient,
  post: BlogPost
): Promise<void> {
  const inFeed = post.published && post.show_in_feed !== false;

  if (inFeed && post.featured) {
    // Single hero lead: unpin every other blog post and article card.
    await mutateBlogPosts(
      (row) => supabase.from("blog_posts").update(row).neq("id", post.id),
      { featured: false }
    );
    await supabase.from("articles").update({ is_featured: false }).eq("is_featured", true);
  }

  if (inFeed) {
    const article = postArticleFromPost(post);
    const { data, error } = await supabase
      .from("articles")
      .upsert(article, { onConflict: "url" })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    if (data?.id && data.id !== post.homepage_article_id) {
      await mutateBlogPosts(
        (row) => supabase.from("blog_posts").update(row).eq("id", post.id),
        { homepage_article_id: data.id }
      );
    }
  } else if (post.homepage_article_id) {
    await supabase.from("articles").delete().eq("id", post.homepage_article_id);
    await mutateBlogPosts(
      (row) => supabase.from("blog_posts").update(row).eq("id", post.id),
      { homepage_article_id: null }
    );
  }
}

/** Backward-compatible alias. */
export const syncCommentaryToHomepage = syncPostToHomepage;

/** Delete a post and its homepage card (if any). */
export async function deletePostWithHomepageSync(
  supabase: SupabaseClient,
  post: BlogPost
): Promise<void> {
  if (post.homepage_article_id) {
    await supabase.from("articles").delete().eq("id", post.homepage_article_id);
  }
  const { error } = await supabase.from("blog_posts").delete().eq("id", post.id);
  if (error) throw new Error(error.message);
}
