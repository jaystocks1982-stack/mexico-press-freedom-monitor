import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";

import { createAdminClient } from "@/lib/supabase/admin";
import { isAdminSession } from "@/lib/supabase/server";
import {
  deletePostWithHomepageSync,
  mutateBlogPosts,
  slugify,
  syncPostToHomepage,
  uniqueSlug,
} from "@/lib/blog";
import type { BlogPost, BlogType } from "@/lib/types";

export const dynamic = "force-dynamic";

function revalidateBlog(post?: BlogPost | null) {
  revalidatePath("/");
  revalidatePath("/commentary");
  revalidatePath("/dev-blog");
  if (post) {
    revalidatePath(`/${post.blog_type === "dev" ? "dev-blog" : "commentary"}/${post.slug}`);
  }
}

/** GET: list all blog posts (admin sees drafts too). */
export async function GET() {
  if (!(await isAdminSession())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("blog_posts")
    .select("*")
    .order("created_at", { ascending: false });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ posts: data ?? [] });
}

interface PostBody {
  blog_type: BlogType;
  slug: string;
  title_en: string;
  title_es: string;
  summary_en?: string | null;
  summary_es?: string | null;
  body_en?: string;
  body_es?: string;
  author?: string;
  published?: boolean;
  show_in_feed?: boolean;
  featured?: boolean;
}

function validate(body: PostBody): string | null {
  if (body.blog_type !== "dev" && body.blog_type !== "commentary") return "blog_type must be 'dev' or 'commentary'";
  if (!body.title_en?.trim() || !body.title_es?.trim()) return "title_en and title_es are required";
  return null;
}

/** POST: create a post (auto-slug, publish sync if published). */
export async function POST(request: NextRequest) {
  if (!(await isAdminSession())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const body = (await request.json()) as PostBody;
  const err = validate(body);
  if (err) return NextResponse.json({ error: err }, { status: 400 });

  const supabase = createAdminClient();
  const { data: existing } = await supabase.from("blog_posts").select("blog_type,slug");
  const slug = uniqueSlug(
    body.slug?.trim() || body.title_en,
    new Set((existing ?? []).filter((r) => r.blog_type === body.blog_type).map((r) => r.slug))
  );
  // If the caller supplied an explicit slug that already exists, refuse with
  // 409 instead of silently uniquifying (prevents rapid double-submit dupes).
  if (body.slug?.trim()) {
    const taken = (existing ?? []).some(
      (r) => r.blog_type === body.blog_type && r.slug === slugify(body.slug)
    );
    if (taken) {
      return NextResponse.json(
        { error: `A post with slug "${slugify(body.slug)}" already exists in this blog` },
        { status: 409 }
      );
    }
  }
  const published = body.published === true;
  // Defaults: commentary shows in the feed, dev blog does not (both toggleable).
  const showInFeed = typeof body.show_in_feed === "boolean" ? body.show_in_feed : body.blog_type === "commentary";
  const featured = body.featured === true && published && showInFeed;
  const row: Record<string, unknown> = {
    blog_type: body.blog_type,
    slug,
    title_en: body.title_en.trim(),
    title_es: body.title_es.trim(),
    summary_en: body.summary_en?.trim() || null,
    summary_es: body.summary_es?.trim() || null,
    body_en: body.body_en ?? "",
    body_es: body.body_es ?? "",
    author: body.author?.trim() || "Jan-Albert Hootsen",
    published,
    published_at: published ? new Date().toISOString() : null,
    show_in_feed: showInFeed,
    featured,
  };
  // Strip-and-retry: if the live schema cache doesn't know an optional column
  // yet (featured / show_in_feed / homepage_article_id → 42703/PGRST204),
  // drop it and insert again so publishing never fails on a flag column.
  const { data, error } = await mutateBlogPosts(
    (r) => supabase.from("blog_posts").insert(r).select().single(),
    row
  );
  if (error) {
    if (error.code === "23505") {
      return NextResponse.json(
        { error: `A post with slug "${row.slug}" already exists in this blog` },
        { status: 409 }
      );
    }
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  // Coalesce defaults for any flag column that was stripped (not migrated).
  const post = {
    featured: false,
    show_in_feed: showInFeed,
    homepage_article_id: null,
    ...(data as Record<string, unknown>),
  } as BlogPost;
  await syncPostToHomepage(supabase, post);
  revalidateBlog(post);
  return NextResponse.json({ ok: true, post });
}

/** PATCH: update fields / toggle publish (syncs homepage card). */
export async function PATCH(request: NextRequest) {
  if (!(await isAdminSession())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const body = (await request.json()) as { id?: string } & Partial<PostBody>;
  const id = String(body.id ?? "");
  if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });

  const supabase = createAdminClient();
  const { data: current, error: curErr } = await supabase
    .from("blog_posts")
    .select("*")
    .eq("id", id)
    .single();
  if (curErr || !current) return NextResponse.json({ error: "not found" }, { status: 404 });
  const post = current as BlogPost;

  const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (body.blog_type === "dev" || body.blog_type === "commentary") updates.blog_type = body.blog_type;
  if (typeof body.slug === "string" && body.slug.trim()) {
    const newSlug = slugify(body.slug);
    const { data: clash } = await supabase
      .from("blog_posts")
      .select("id")
      .eq("blog_type", updates.blog_type ?? post.blog_type)
      .eq("slug", newSlug)
      .neq("id", id)
      .maybeSingle();
    if (clash) {
      return NextResponse.json(
        { error: `A post with slug "${newSlug}" already exists in this blog` },
        { status: 409 }
      );
    }
    updates.slug = newSlug;
  }
  if (typeof body.title_en === "string") updates.title_en = body.title_en.trim();
  if (typeof body.title_es === "string") updates.title_es = body.title_es.trim();
  if (typeof body.summary_en === "string") updates.summary_en = body.summary_en.trim() || null;
  if (typeof body.summary_es === "string") updates.summary_es = body.summary_es.trim() || null;
  if (typeof body.body_en === "string") updates.body_en = body.body_en;
  if (typeof body.body_es === "string") updates.body_es = body.body_es;
  if (typeof body.author === "string") updates.author = body.author.trim() || "Jan-Albert Hootsen";
  if (typeof body.published === "boolean") {
    updates.published = body.published;
    updates.published_at = body.published
      ? (post.published_at ?? new Date().toISOString())
      : null;
  }
  if (typeof body.show_in_feed === "boolean") updates.show_in_feed = body.show_in_feed;
  if (typeof body.featured === "boolean") {
    // Featured implies published + in-feed; unfeaturing is always allowed.
    const published = (updates.published as boolean | undefined) ?? post.published;
    const inFeed = (updates.show_in_feed as boolean | undefined) ?? post.show_in_feed;
    updates.featured = body.featured === true && published && inFeed;
    if (updates.featured === true) {
      updates.published = true;
      updates.show_in_feed = true;
      updates.published_at = post.published_at ?? new Date().toISOString();
    }
  }

  const { data, error } = await mutateBlogPosts(
    (r) => supabase.from("blog_posts").update(r).eq("id", id).select().single(),
    updates
  );
  if (error) {
    if (error.code === "23505") {
      return NextResponse.json(
        { error: `A post with slug "${String(updates.slug ?? "")}" already exists in this blog` },
        { status: 409 }
      );
    }
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  const saved = {
    featured: post.featured ?? false,
    show_in_feed: post.show_in_feed ?? true,
    homepage_article_id: post.homepage_article_id ?? null,
    ...(data as Record<string, unknown>),
  } as BlogPost;
  await syncPostToHomepage(supabase, saved);
  revalidateBlog(saved);
  return NextResponse.json({ ok: true, post: saved });
}

/** DELETE: remove post + linked homepage card. */
export async function DELETE(request: NextRequest) {
  if (!(await isAdminSession())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const id = request.nextUrl.searchParams.get("id") ?? "";
  if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });
  const supabase = createAdminClient();
  const { data: current } = await supabase
    .from("blog_posts")
    .select("*")
    .eq("id", id)
    .single();
  if (!current) return NextResponse.json({ error: "not found" }, { status: 404 });
  const post = current as BlogPost;
  await deletePostWithHomepageSync(supabase, post);
  revalidateBlog(post);
  return NextResponse.json({ ok: true });
}
