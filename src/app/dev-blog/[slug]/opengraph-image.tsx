import { createServerSupabaseClient } from "@/lib/supabase/server";

import { getPostBySlug } from "@/lib/blog";

import { OG_SIZE, renderPostOgCard } from "@/lib/postOgCard";

export const runtime = "nodejs";
export const alt = "Mexico Press Freedom Monitor — Dev Blog";
export const size = OG_SIZE;
export const contentType = "image/png";

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  try {
    const supabase = await createServerSupabaseClient();
    const post = await getPostBySlug(supabase, "dev", slug);
    if (post) return renderPostOgCard(post, "dev");
  } catch {
    // fall through to a generic card
  }
  return renderPostOgCard(
    {
      id: "",
      blog_type: "dev",
      slug,
      title_en: "Mexico Press Freedom Monitor — Dev Blog",
      title_es: "Monitor de Libertad de Prensa en México — Blog Dev",
      summary_en: "Development notes and changelog for the Mexico Press Freedom Monitor.",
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
    "dev"
  );
}
