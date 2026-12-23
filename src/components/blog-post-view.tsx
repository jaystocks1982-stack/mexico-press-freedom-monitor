"use client";

import Link from "next/link";
import ReactMarkdown from "react-markdown";

import type { BlogPost } from "@/lib/types";
import { standaloneEmbed } from "@/lib/embeds";
import { SocialEmbed } from "./embed";
import { useLang } from "./providers";
import { formatDateTime } from "@/lib/utils";

/** If a paragraph is exactly one standalone URL, return that URL text. */
function paragraphText(children: React.ReactNode): string | null {
  if (typeof children === "string") return children;
  if (Array.isArray(children)) {
    if (children.every((c) => typeof c === "string")) return children.join("");
    if (children.length === 1) {
      const el = children[0] as { type?: unknown; props?: { href?: string; children?: unknown } } | string;
      if (el && typeof el === "object" && el.type === "a") {
        const href = el.props?.href ?? "";
        const text = el.props?.children;
        if (typeof text === "string" && text === href) return text;
      }
    }
  }
  return null;
}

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
        <ReactMarkdown
          components={{
            p({ children }) {
              const text = paragraphText(children);
              const emb = text ? standaloneEmbed(text) : null;
              if (emb) return <SocialEmbed info={emb} />;
              return <p>{children}</p>;
            },
            img({ alt, src }) {
              if (!src) return null;
              return (
                <figure className="my-6">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={src}
                    alt={alt ?? ""}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    className="mx-auto h-auto max-w-full rounded-sm border border-black/10 dark:border-white/10"
                  />
                  {alt ? (
                    <figcaption className="mt-2 text-center text-xs italic text-neutral-500 dark:text-neutral-400">
                      {alt}
                    </figcaption>
                  ) : null}
                </figure>
              );
            },
          }}
        >
          {body}
        </ReactMarkdown>
      </div>
    </article>
  );
}
