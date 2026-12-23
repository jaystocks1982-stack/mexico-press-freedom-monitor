"use client";

import ReactMarkdown from "react-markdown";
import rehypeRaw from "rehype-raw";
import rehypeSanitize, { defaultSchema } from "rehype-sanitize";

import { standaloneEmbed } from "@/lib/embeds";

import { SocialEmbed } from "./embed";

// Allow raw HTML parsing but sanitize everything EXCEPT a whitelisted <u>
// tag — no <script>, event handlers, or arbitrary markup can survive.
const schema = {
  ...defaultSchema,
  tagNames: [...(defaultSchema.tagNames ?? []), "u"],
};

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

/**
 * The one Markdown renderer shared by the live blog pages and the /admin
 * Write/Preview toggle: social embeds, styled images, sanitized <u>, and
 * clean editorial typography via Tailwind prose.
 */
export function MarkdownBody({ children }: { children: string }) {
  return (
    <div className="prose prose-neutral max-w-none dark:prose-invert prose-headings:font-serif prose-headings:tracking-tight prose-h2:text-2xl prose-h3:text-xl prose-blockquote:border-l-2 prose-blockquote:border-accent/70 prose-blockquote:not-italic prose-blockquote:text-neutral-600 dark:prose-blockquote:text-neutral-300 prose-a:underline-offset-4 prose-a:hover:underline prose-img:my-0 prose-u:underline prose-hr:border-neutral-300 dark:prose-hr:border-neutral-700">
      <ReactMarkdown
        rehypePlugins={[rehypeRaw, [rehypeSanitize, schema]]}
        components={{
          // standalone social/video URL on its own line → responsive embed
          p({ children }) {
            const text = paragraphText(children);
            const emb = text ? standaloneEmbed(text) : null;
            if (emb) return <SocialEmbed info={emb} />;
            return <p>{children}</p>;
          },
          // inline images: responsive, bordered, optional caption from alt text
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
        {children}
      </ReactMarkdown>
    </div>
  );
}
