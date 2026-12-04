"use client";

import Link from "next/link";
import { BellRing } from "lucide-react";
import { useLang } from "./providers";
import { useAbout } from "./about";
import { ThemeToggle } from "./theme-toggle";
import { SubscribeModal } from "./subscribe-modal";
import { useState } from "react";
import type { Lang } from "@/lib/types";

export function Header() {
  const { lang, setLang, dict } = useLang();
  const { openAbout } = useAbout();
  const [modalOpen, setModalOpen] = useState(false);

  return (
    <header className="hairline sticky top-0 z-40 bg-paper/90 backdrop-blur dark:bg-charcoal/90">
      <div className="mx-auto flex w-full max-w-editorial flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 sm:px-6">
        <Link href="/" className="min-w-0 flex-1">
          <h1 className="truncate font-serif text-xl font-semibold leading-tight tracking-tight sm:text-2xl">
            {dict.siteTitle}
          </h1>
          <p className="hidden text-xs text-neutral-500 dark:text-neutral-400 md:block">
            {dict.tagline}
          </p>
        </Link>

        <nav className="flex items-center gap-2">
          <Link href="/commentary" className="btn hidden sm:inline-flex">
            {dict.navCommentary}
          </Link>
          <Link href="/dev-blog" className="btn hidden sm:inline-flex">
            {dict.navDevBlog}
          </Link>
          <Link href="/analytics" className="btn hidden sm:inline-flex">
            {dict.navAnalytics}
          </Link>
          <div
            role="group"
            aria-label="Language"
            className="flex items-center rounded-md border border-neutral-300 dark:border-neutral-700"
          >
            {(["en", "es"] as Lang[]).map((l) => (
              <button
                key={l}
                type="button"
                onClick={() => setLang(l)}
                className={`px-2.5 py-1.5 text-xs font-semibold uppercase tracking-wide transition-colors first:rounded-l-md last:rounded-r-md ${
                  lang === l
                    ? "bg-ink text-paper dark:bg-neutral-200 dark:text-charcoal"
                    : "text-neutral-500 hover:bg-neutral-100 dark:text-neutral-400 dark:hover:bg-neutral-800"
                }`}
              >
                {l === "en" ? "EN" : "ES"}
              </button>
            ))}
          </div>

          <ThemeToggle />

          <button type="button" onClick={() => setModalOpen(true)} className="btn btn-primary">
            <BellRing size={15} strokeWidth={1.75} />
            <span className="hidden sm:inline">{dict.subscribe}</span>
          </button>

          <button type="button" onClick={openAbout} className="btn">
            {dict.aboutNav}
          </button>

          <Link href="/admin" className="btn">
            {dict.admin}
          </Link>
        </nav>
      </div>
      <SubscribeModal open={modalOpen} onClose={() => setModalOpen(false)} />
    </header>
  );
}
