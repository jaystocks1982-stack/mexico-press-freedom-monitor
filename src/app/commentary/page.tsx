import type { Metadata } from "next";

import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getPublishedPosts } from "@/lib/blog";
import { BlogList } from "@/components/blog-list";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Press Freedom Commentary — Mexico Press Freedom Monitor",
  description:
    "Analysis and opinion on press freedom, attacks on journalists, censorship and media safety in Mexico.",
};

export default async function CommentaryPage() {
  const supabase = await createServerSupabaseClient();
  let posts: Awaited<ReturnType<typeof getPublishedPosts>> = [];
  try {
    posts = await getPublishedPosts(supabase, "commentary");
  } catch {
    posts = []; // blog_posts table not migrated yet
  }
  return (
    <main className="mx-auto w-full max-w-editorial px-4 pb-24 sm:px-6">
      <BlogList posts={posts} basePath="/commentary" section="commentary" />
    </main>
  );
}
