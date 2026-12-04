"use client";

import Link from "next/link";
import ReactMarkdown from "react-markdown";

import type { BlogPost } from "@/lib/types";
import { useLang } from "./providers";
import { formatDateTime } from "@/lib/utils";

/** Full bilingual blog post view with safe Markdown rendering. */
export function BlogPostView({
  post,
  basePath,
  section,
}: {
  post: BlogPost;
  basePath: "/commentary" | "/dev-blog";
  section: "commentary" | "devBlog";
}) {
  const { lang, dict } = useLang();
  const backText = dict[section].back;
  const title = lang === "es" ? post.title_es || post.title_en : post.title_en;
  const body = lang === "es" ? post.body_es || post.body_en : post.body_en;

  return (
    <article className="mx-auto w-full max-w-editorial px-4 py-8 sm:px-6">
      <Link
        href={basePath}
        className="text-xs font-semibold text-neutral-500 underline-offset-4 hover:underline dark:text-neutral-400"
      >
        {backText}
      </Link>
      <h1 className="mt-4 font-serif text-2xl font-semibold leading-tight sm:text-3xl">{title}</h1>
      <p className="mt-2 text-xs text-neutral-500 dark:text-neutral-400">
        {post.published_at ? formatDateTime(post.published_at, lang) : "—"} · {post.author}
      </p>
      <div className="prose prose-neutral mt-6 max-w-none dark:prose-invert prose-headings:font-serif prose-a:underline-offset-4 prose-a:hover:underline">
        <ReactMarkdown>{body}</ReactMarkdown>
      </div>
    </article>
  );
}
