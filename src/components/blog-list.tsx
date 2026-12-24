"use client";

import Link from "next/link";

import type { BlogPost } from "@/lib/types";
import { useLang } from "./providers";
import { formatDateTime } from "@/lib/utils";

/** Bilingual list of published blog posts (newest first). */
export function BlogList({
  posts,
  basePath,
  section,
}: {
  posts: BlogPost[];
  basePath: "/commentary" | "/dev-blog";
  section: "commentary" | "devBlog";
}) {
  const { lang, dict } = useLang();
  const sec = dict[section];

  if (posts.length === 0) {
    return (
      <div className="pb-24">
        <h1 className="pt-8 font-serif text-2xl font-semibold sm:text-3xl">{sec.title}</h1>
        <p className="mt-2 text-sm text-neutral-500 dark:text-neutral-400">{sec.desc}</p>
        <div className="mt-10 rounded-md border border-black/10 bg-white px-6 py-16 text-center dark:border-white/10 dark:bg-[#16191f]">
          <p className="font-serif text-4xl font-bold tracking-tight text-ink dark:text-white">MPFM</p>
          <div className="mx-auto mt-2 h-[3px] w-16 bg-accent" aria-hidden />
          <p className="mt-4 text-sm text-neutral-500 dark:text-neutral-400">{sec.empty}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="pb-24">
      <h1 className="pt-8 font-serif text-2xl font-semibold sm:text-3xl">{sec.title}</h1>
      <p className="mt-2 text-sm text-neutral-500 dark:text-neutral-400">{sec.desc}</p>
      <ul className="mt-6 divide-y divide-neutral-200 dark:divide-neutral-800">
        {posts.map((p) => {
          const title = lang === "es" ? p.title_es || p.title_en : p.title_en;
          const summary = lang === "es" ? p.summary_es ?? p.summary_en : p.summary_en;
          return (
            <li key={p.id} className="py-5">
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                {p.published_at ? formatDateTime(p.published_at, lang) : "—"} · {p.author}
              </p>
              <h2 className="mt-1 font-serif text-lg font-semibold leading-snug sm:text-xl">
                <Link href={`${basePath}/${p.slug}`} className="underline-offset-4 hover:underline">
                  {title}
                </Link>
              </h2>
              {summary && (
                <p className="mt-1 line-clamp-3 text-sm leading-relaxed text-neutral-600 dark:text-neutral-300">
                  {summary}
                </p>
              )}
              <Link
                href={`${basePath}/${p.slug}`}
                className="mt-1 inline-block text-xs font-semibold text-neutral-500 underline-offset-4 hover:underline dark:text-neutral-400"
              >
                {dict.readMore} →
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
