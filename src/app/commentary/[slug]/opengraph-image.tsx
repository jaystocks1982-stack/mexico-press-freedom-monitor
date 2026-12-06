import { createServerSupabaseClient } from "@/lib/supabase/server";

import { getPostBySlug } from "@/lib/blog";

import { OG_SIZE, renderPostOgCard } from "@/lib/postOgCard";

export const runtime = "nodejs";
export const alt = "Mexico Press Freedom Monitor — Commentary";
export const size = OG_SIZE;
export const contentType = "image/png";

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  try {
    const supabase = await createServerSupabaseClient();
    const post = await getPostBySlug(supabase, "commentary", slug);
    if (post) return renderPostOgCard(post, "commentary");
  } catch {
    // fall through to a generic card
  }
  return renderPostOgCard(
    {
      id: "",
      blog_type: "commentary",
      slug,
      title_en: "Mexico Press Freedom Monitor",
      title_es: "Monitor de Libertad de Prensa en México",
      summary_en: "Commentary on press freedom, attacks and censorship in Mexico.",
      summary_es: null,
      body_en: "",
      body_es: "",
      author: "Jan-Albert Hootsen",
      published: true,
      published_at: null,
      show_in_feed: true,
      featured: false,
      homepage_article_id: null,
      created_at: "",
      updated_at: "",
    },
    "commentary"
  );
}
