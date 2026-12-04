import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getPostBySlug } from "@/lib/blog";
import { BlogPostView } from "@/components/blog-post-view";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const supabase = await createServerSupabaseClient();
  const post = await getPostBySlug(supabase, "dev", slug);
  if (!post) return {};
  return { title: post.title_en, description: post.summary_en ?? undefined };
}

export default async function DevBlogPostPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const supabase = await createServerSupabaseClient();
  const post = await getPostBySlug(supabase, "dev", slug);
  if (!post) notFound();
  return <BlogPostView post={post} basePath="/dev-blog" section="devBlog" />;
}
