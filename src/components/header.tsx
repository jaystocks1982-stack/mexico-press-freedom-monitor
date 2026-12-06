"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { BellRing, Menu, X } from "lucide-react";

import { useLang } from "./providers";

import { useAbout } from "./about";

import { ThemeToggle } from "./theme-toggle";

import { SubscribeModal } from "./subscribe-modal";

import { useEffect, useRef, useState } from "react";

import type { Lang } from "@/lib/types";

export function Header() {
  const { lang, setLang, dict } = useLang();
  const { openAbout } = useAbout();
  const [modalOpen, setModalOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const pathname = usePathname();
  const menuRef = useRef<HTMLDivElement>(null);

  // Close the mobile menu on any route change.
  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  // Close the mobile menu on outside click / Escape.
  useEffect(() => {
    if (!menuOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  const navLinkClass = (href: string) =>
    `flex min-h-[44px] items-center rounded-md px-3 py-2 text-sm font-medium transition-colors ${
      pathname === href
        ? "bg-neutral-100 text-ink dark:bg-neutral-800 dark:text-neutral-100"
        : "text-neutral-600 hover:bg-neutral-50 dark:text-neutral-300 dark:hover:bg-neutral-800/60"
    }`;

  const desktopLinkClass = (href: string) =>
    `btn hidden md:inline-flex ${pathname === href ? "!bg-neutral-200 dark:!bg-neutral-700" : ""}`;

  return (
    <header className="hairline sticky top-0 z-40 w-full max-w-full overflow-x-hidden bg-paper/90 backdrop-blur dark:bg-charcoal/90">
      <div className="mx-auto flex w-full max-w-editorial items-center gap-x-3 gap-y-2 px-4 py-3 sm:px-6">
        <Link href="/" className="min-w-0 flex-1" onClick={() => setMenuOpen(false)}>
          <h1 className="font-serif text-xl font-semibold leading-tight tracking-tight sm:text-2xl">
            {dict.siteTitle}
          </h1>
          <p className="hidden text-xs text-neutral-500 dark:text-neutral-400 md:block">
            {dict.tagline}
          </p>
        </Link>

        {/* Desktop nav (>= md) */}
        <nav className="hidden items-center gap-2 md:flex" aria-label="Main">
          <Link href="/" className={desktopLinkClass("/")}>
            {dict.navFeed}
          </Link>
          <Link href="/commentary" className={desktopLinkClass("/commentary")}>
            {dict.navCommentary}
          </Link>
          <Link href="/dev-blog" className={desktopLinkClass("/dev-blog")}>
            {dict.navDevBlog}
          </Link>
          <Link href="/analytics" className={desktopLinkClass("/analytics")}>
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
            <span className="hidden lg:inline">{dict.subscribe}</span>
          </button>

          <button type="button" onClick={openAbout} className="btn">
            {dict.aboutNav}
          </button>

          <Link href="/admin" className="btn">
            {dict.admin}
          </Link>
        </nav>

        {/* Mobile controls (< md): language, theme, menu button */}
        <div className="flex shrink-0 items-center gap-1.5 md:hidden">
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
                aria-label={l === "en" ? "English" : "Español"}
                className={`min-h-[36px] px-2 py-1 text-xs font-semibold uppercase tracking-wide first:rounded-l-md last:rounded-r-md ${
                  lang === l
                    ? "bg-ink text-paper dark:bg-neutral-200 dark:text-charcoal"
                    : "text-neutral-500 dark:text-neutral-400"
                }`}
              >
                {l === "en" ? "EN" : "ES"}
              </button>
            ))}
          </div>
          <ThemeToggle />
          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            aria-expanded={menuOpen}
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            className="btn !px-2.5"
          >
            {menuOpen ? <X size={18} /> : <Menu size={18} />}
          </button>
        </div>
      </div>

      {/* Mobile dropdown panel (< md) */}
      {menuOpen && (
        <div ref={menuRef} className="hairline border-t md:hidden">
          <nav className="mx-auto flex w-full max-w-editorial flex-col gap-1 px-4 py-3 sm:px-6" aria-label="Mobile">
            <Link href="/" className={navLinkClass("/")} onClick={() => setMenuOpen(false)}>
              {dict.navFeed}
            </Link>
            <Link href="/commentary" className={navLinkClass("/commentary")} onClick={() => setMenuOpen(false)}>
              {dict.navCommentary}
            </Link>
            <Link href="/dev-blog" className={navLinkClass("/dev-blog")} onClick={() => setMenuOpen(false)}>
              {dict.navDevBlog}
            </Link>
            <Link href="/analytics" className={navLinkClass("/analytics")} onClick={() => setMenuOpen(false)}>
              {dict.navAnalytics}
            </Link>
            <button
              type="button"
              className={`${navLinkClass("about")} w-full text-left`}
              onClick={() => {
                setMenuOpen(false);
                openAbout();
              }}
            >
              {dict.aboutNav}
            </button>
            <Link href="/admin" className={navLinkClass("/admin")} onClick={() => setMenuOpen(false)}>
              {dict.admin}
            </Link>
            <button
              type="button"
              className="btn btn-primary mt-1 min-h-[44px] justify-center"
              onClick={() => {
                setMenuOpen(false);
                setModalOpen(true);
              }}
            >
              <BellRing size={15} strokeWidth={1.75} /> {dict.subscribe}
            </button>
          </nav>
        </div>
      )}

      <SubscribeModal open={modalOpen} onClose={() => setModalOpen(false)} />
    </header>
  );
}
