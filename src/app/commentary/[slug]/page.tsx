import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getPostBySlug } from "@/lib/blog";
import { postMetadata } from "@/lib/postMeta";
import { BlogPostView } from "@/components/blog-post-view";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const supabase = await createServerSupabaseClient();
  try {
    const post = await getPostBySlug(supabase, "commentary", slug);
    if (!post) return {};
    return postMetadata(post, "commentary");
  } catch {
    return {};
  }
}

export default async function CommentaryPostPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const supabase = await createServerSupabaseClient();
  let post: Awaited<ReturnType<typeof getPostBySlug>> = null;
  try {
    post = await getPostBySlug(supabase, "commentary", slug);
  } catch {
    post = null;
  }
  if (!post) notFound();
  return <BlogPostView post={post} basePath="/commentary" section="commentary" />;
}
