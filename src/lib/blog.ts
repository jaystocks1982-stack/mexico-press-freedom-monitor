import type { SupabaseClient } from "@supabase/supabase-js";

import type { Article, BlogPost, BlogType } from "./types";

/**
 * Blog helpers: bilingual posts (dev blog + press-freedom commentary) with
 * automatic homepage integration for published commentary posts.
 */

export const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.mexicopressmonitor.org";

export const COMMENTARY_SOURCE_NAME = "Mexico Press Monitor — Commentary";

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

/**
 * Build the homepage `articles` row for a published commentary post.
 * Pure function (unit-tested): the URL is our own /commentary/<slug> page,
 * which passes the aggregator blocklist, and upserts dedupe on `url`.
 */
export function commentaryArticleFromPost(
  post: Pick<BlogPost, "slug" | "title_en" | "title_es" | "summary_en" | "summary_es" | "published_at">,
  language: "en" | "es" = "en"
): Omit<Article, "id" | "created_at"> {
  const title = language === "es" ? post.title_es || post.title_en : post.title_en;
  const summary = language === "es" ? post.summary_es ?? post.summary_en : post.summary_en;
  return {
    title,
    url: commentaryUrl(post.slug),
    source_name: COMMENTARY_SOURCE_NAME,
    source_type: "national",
    language,
    published_at: post.published_at ?? new Date().toISOString(),
    summary: summary ?? null,
    image_url: null,
    state: "Nacional",
    incident_type: "general",
    is_featured: false,
    is_hidden: false,
  };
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
 * Sync a commentary post to the homepage feed.
 *  - published=true  → upsert the articles row (keyed by /commentary/<slug>
 *    URL) and store its id in homepage_article_id.
 *  - published=false → delete the linked articles row and clear the field.
 * dev posts are never synced.
 */
export async function syncCommentaryToHomepage(
  supabase: SupabaseClient,
  post: BlogPost
): Promise<void> {
  if (post.blog_type !== "commentary") return;

  if (post.published) {
    const article = commentaryArticleFromPost(post);
    const { data, error } = await supabase
      .from("articles")
      .upsert(article, { onConflict: "url" })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    if (data?.id && data.id !== post.homepage_article_id) {
      await supabase
        .from("blog_posts")
        .update({ homepage_article_id: data.id })
        .eq("id", post.id);
    }
  } else if (post.homepage_article_id) {
    await supabase.from("articles").delete().eq("id", post.homepage_article_id);
    await supabase
      .from("blog_posts")
      .update({ homepage_article_id: null })
      .eq("id", post.id);
  }
}

/** Delete a post and its homepage card (if any). */
export async function deletePostWithHomepageSync(
  supabase: SupabaseClient,
  post: BlogPost
): Promise<void> {
  if (post.blog_type === "commentary" && post.homepage_article_id) {
    await supabase.from("articles").delete().eq("id", post.homepage_article_id);
  }
  const { error } = await supabase.from("blog_posts").delete().eq("id", post.id);
  if (error) throw new Error(error.message);
}
