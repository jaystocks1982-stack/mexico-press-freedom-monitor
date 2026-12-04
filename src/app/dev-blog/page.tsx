import type { Metadata } from "next";

import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getPublishedPosts } from "@/lib/blog";
import { BlogList } from "@/components/blog-list";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Development Blog — Mexico Press Freedom Monitor",
  description: "Technical notes and changelog for the Mexico Press Freedom Monitor.",
};

export default async function DevBlogPage() {
  const supabase = await createServerSupabaseClient();
  const posts = await getPublishedPosts(supabase, "dev");
  return (
    <main className="mx-auto w-full max-w-editorial px-4 pb-24 sm:px-6">
      <BlogList posts={posts} basePath="/dev-blog" section="devBlog" />
    </main>
  );
}
