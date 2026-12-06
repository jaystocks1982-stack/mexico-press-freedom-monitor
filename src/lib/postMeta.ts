import type { Metadata } from "next";

import type { BlogPost, BlogType } from "./types";

import { SITE_URL } from "./blog";

/** Static, crawler-proof social card served from /public. */
export const OG_LOGO_IMAGE = {
  url: `${SITE_URL}/og-logo.png`,
  width: 1200,
  height: 630,
  alt: "MPFM — Mexico Press Freedom Monitor",
} as const;

/**
 * Shared, unit-tested helpers for per-post OpenGraph/Twitter metadata and
 * social-card text (used by /commentary/[slug] and /dev-blog/[slug]).
 */

/** Strip common Markdown syntax so body text can be used as an excerpt. */
export function stripMarkdown(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[#>*`_~|-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Best headline for social cards: English title, falling back to Spanish. */
export function postOgTitle(post: Pick<BlogPost, "title_en" | "title_es">): string {
  return post.title_en?.trim() || post.title_es.trim();
}

/**
 * Best excerpt (≤ max chars, cut at a word boundary): English summary →
 * first ~max chars of the English body → Spanish summary → Spanish body.
 */
export function postExcerpt(
  post: Pick<BlogPost, "summary_en" | "body_en" | "summary_es" | "body_es">,
  max = 160
): string {
  const candidates = [
    post.summary_en?.trim(),
    stripMarkdown(post.body_en ?? ""),
    post.summary_es?.trim(),
    stripMarkdown(post.body_es ?? ""),
  ];
  for (const c of candidates) {
    if (!c) continue;
    if (c.length <= max) return c;
    const cut = c.slice(0, max);
    const lastSpace = cut.lastIndexOf(" ");
    return (lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut).trimEnd() + "…";
  }
  return "";
}

/** Canonical URL of a post page. */
export function postPageUrl(blogType: BlogType, slug: string): string {
  return `${SITE_URL}/${blogType === "dev" ? "dev-blog" : "commentary"}/${slug}`;
}

/** Full Next.js Metadata object for a blog post page (OG article + Twitter). */
export function postMetadata(post: BlogPost, blogType: BlogType): Metadata {
  const title = postOgTitle(post);
  const description = postExcerpt(post) || "Mexico Press Freedom Monitor";
  const url = postPageUrl(blogType, post.slug);
  return {
    title: `${title} — Mexico Press Freedom Monitor`,
    description,
    alternates: { canonical: url },
    openGraph: {
      title,
      description,
      type: "article",
      publishedTime: post.published_at ?? undefined,
      siteName: "Mexico Press Freedom Monitor",
      url,
      locale: "en_US",
      images: [OG_LOGO_IMAGE],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [OG_LOGO_IMAGE.url],
    },
  };
}

/** Badge label for the social card, per blog type (bilingual). */
export function postBadge(blogType: BlogType): string {
  return blogType === "dev" ? "DEV BLOG · BLOG TÉCNICO" : "COMMENTARY · OPINIÓN";
}

/** Headline font size that keeps 1–3 lines inside the card without clipping. */
export function headlineFontSize(title: string): number {
  const len = title.length;
  if (len <= 55) return 66;
  if (len <= 100) return 54;
  if (len <= 150) return 46;
  return 40;
}
