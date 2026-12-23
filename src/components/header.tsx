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

import { cn, relativeTime } from "@/lib/utils";

export function Header() {
  const { lang, setLang, dict } = useLang();
  const { openAbout } = useAbout();
  const [modalOpen, setModalOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);
  const pathname = usePathname();
  const menuRef = useRef<HTMLDivElement>(null);

  // Close the mobile menu on any route change.
  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  // Fetch the freshness marker once (newest visible article) for the LIVE pill.
  useEffect(() => {
    let cancelled = false;
    fetch("/api/articles?limit=1")
      .then((r) => r.json())
      .then((d) => {
        if (cancelled) return;
        const lu: string | null =
          d.lastUpdated ?? d.articles?.[0]?.published_at ?? d.featured?.published_at ?? null;
        if (lu) setLastUpdated(lu);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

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

  // Mobile dropdown rows keep comfortable thumb-sized pills.
  const mobileLinkClass = (href: string) =>
    `flex min-h-[44px] items-center rounded-md px-3 py-2 text-sm font-medium transition-colors ${
      pathname === href
        ? "bg-neutral-100 text-ink dark:bg-neutral-800 dark:text-neutral-100"
        : "text-neutral-600 hover:bg-neutral-50 dark:text-neutral-300 dark:hover:bg-neutral-800/60"
    }`;

  // Desktop nav: light editorial text links with a crisp red active underline.
  const desktopLinkClass = (href: string) =>
    cn("nav-link whitespace-nowrap shrink-0", pathname === href && "nav-link-active");

  const langToggle = (compact: boolean) => (
    <div
      role="group"
      aria-label="Language"
      className={`flex items-center rounded-md border border-neutral-300 dark:border-neutral-700 ${compact ? "" : "h-8"}`}
    >
      {(["en", "es"] as Lang[]).map((l) => (
        <button
          key={l}
          type="button"
          onClick={() => setLang(l)}
          aria-label={l === "en" ? "English" : "Español"}
          className={`${compact ? "min-h-[36px] px-2 py-1" : "h-full px-2.5"} text-xs font-semibold uppercase tracking-wide transition-colors first:rounded-l-md last:rounded-r-md ${
            lang === l
              ? "bg-ink text-paper dark:bg-neutral-200 dark:text-charcoal"
              : "text-neutral-500 hover:bg-neutral-100 dark:text-neutral-400 dark:hover:bg-neutral-800"
          }`}
        >
          {l === "en" ? "EN" : "ES"}
        </button>
      ))}
    </div>
  );

  return (
    <header className="hairline sticky top-0 z-40 w-full max-w-full overflow-x-hidden border-t-2 border-accent bg-paper/90 backdrop-blur dark:bg-charcoal/90">
      <div className="mx-auto flex w-full max-w-editorial items-center gap-x-3 gap-y-2 px-4 py-3 sm:px-6">
        <Link href="/" className="min-w-0 flex-1 lg:flex-none" onClick={() => setMenuOpen(false)}>
          <h1 className="font-serif text-xl font-semibold leading-tight tracking-tight sm:text-2xl lg:whitespace-nowrap lg:text-[1.35rem] xl:text-2xl">
            {dict.siteTitle}
          </h1>
          <p className="mt-0.5 hidden items-center gap-1.5 text-xs text-neutral-500 dark:text-neutral-400 lg:flex">
            <span className="relative flex h-1.5 w-1.5 shrink-0" aria-hidden>
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 opacity-75" />
              <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-600 dark:bg-emerald-400" />
            </span>
            <span className="font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
              {dict.live}
            </span>
            {lastUpdated && (
              <>
                <span aria-hidden>·</span>
                <time dateTime={lastUpdated}>{relativeTime(lastUpdated, lang)}</time>
              </>
            )}
            <span aria-hidden>·</span>
            <span className="truncate">{dict.headerTagline}</span>
          </p>
        </Link>

        {/* Desktop nav (>= lg): editorial text links + single CTA */}
        <nav className="hidden items-center gap-0.5 lg:flex" aria-label="Main">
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
          <button type="button" onClick={openAbout} className={desktopLinkClass("about")}>
            {dict.aboutNav}
          </button>
          <Link href="/admin" className={desktopLinkClass("/admin")}>
            {dict.admin}
          </Link>
          <div className="mx-1 h-5 w-px bg-neutral-300 dark:bg-neutral-700" aria-hidden />
          {langToggle(false)}
          <ThemeToggle />
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="btn btn-primary ml-1 inline-flex h-8 items-center gap-1.5 whitespace-nowrap px-3 text-xs font-medium"
          >
            <BellRing size={14} strokeWidth={1.75} />
            {dict.alerts}
          </button>
        </nav>

        {/* Mobile controls (< lg): language, theme, menu button */}
        <div className="flex shrink-0 items-center gap-1.5 lg:hidden">
          {langToggle(true)}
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

      {/* Mobile dropdown panel (< lg) */}
      {menuOpen && (
        <div ref={menuRef} className="hairline border-t lg:hidden">
          <nav className="mx-auto flex w-full max-w-editorial flex-col gap-1 px-4 py-3 sm:px-6" aria-label="Mobile">
            <Link href="/" className={mobileLinkClass("/")} onClick={() => setMenuOpen(false)}>
              {dict.navFeed}
            </Link>
            <Link href="/commentary" className={mobileLinkClass("/commentary")} onClick={() => setMenuOpen(false)}>
              {dict.navCommentary}
            </Link>
            <Link href="/dev-blog" className={mobileLinkClass("/dev-blog")} onClick={() => setMenuOpen(false)}>
              {dict.navDevBlog}
            </Link>
            <Link href="/analytics" className={mobileLinkClass("/analytics")} onClick={() => setMenuOpen(false)}>
              {dict.navAnalytics}
            </Link>
            <button
              type="button"
              className={`${mobileLinkClass("about")} w-full text-left`}
              onClick={() => {
                setMenuOpen(false);
                openAbout();
              }}
            >
              {dict.aboutNav}
            </button>
            <Link href="/admin" className={mobileLinkClass("/admin")} onClick={() => setMenuOpen(false)}>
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
