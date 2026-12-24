"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { BellRing, Filter, Menu, Search, Smartphone, X } from "lucide-react";

import { useLang } from "./providers";

import { useAbout } from "./about";

import { ThemeToggle } from "./theme-toggle";

import { SubscribeModal } from "./subscribe-modal";

import { GetAppModal } from "./get-app-modal";

import { FilterTray } from "./filter-bar";

import { useFilters } from "./filter-context";

import { useEffect, useRef, useState } from "react";

import type { Lang } from "@/lib/types";

import { cn, relativeTime } from "@/lib/utils";
import { shouldHideAdmin } from "@/lib/capacitor";

export function Header() {
  const { lang, setLang, dict } = useLang();
  const hideAdmin = shouldHideAdmin();
  const { openAbout } = useAbout();
  const { filters, setFilters, drawerOpen, setDrawerOpen, hasActiveFilters } = useFilters();
  const [modalOpen, setModalOpen] = useState(false);
  const [appModalOpen, setAppModalOpen] = useState(false);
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

  // Tier-2 nav: light editorial text links with a crisp red active underline.
  const navLinkClass = (href: string) =>
    cn("nav-link whitespace-nowrap shrink-0", pathname === href && "nav-link-active");

  const langToggle = (fixedH?: "h-8" | "h-9") => (
    <div
      role="group"
      aria-label="Language"
      className={cn(
        "flex items-center rounded-md border border-neutral-300 dark:border-neutral-700",
        fixedH
      )}
    >
      {(["en", "es"] as Lang[]).map((l) => (
        <button
          key={l}
          type="button"
          onClick={() => setLang(l)}
          aria-label={l === "en" ? "English" : "Español"}
          className={cn(
            fixedH ? "h-full px-2.5" : "min-h-[36px] px-2 py-1",
            "text-xs font-semibold uppercase tracking-wide transition-colors first:rounded-l-md last:rounded-r-md",
            lang === l
              ? "bg-ink text-paper dark:bg-neutral-200 dark:text-charcoal"
              : "text-neutral-500 hover:bg-neutral-100 dark:text-neutral-400 dark:hover:bg-neutral-800"
          )}
        >
          {l === "en" ? "EN" : "ES"}
        </button>
      ))}
    </div>
  );

  const getAppButton = (className?: string) =>
    hideAdmin ? null : (
      <button
        type="button"
        onClick={() => setAppModalOpen(true)}
        className={cn(
          "inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-neutral-300 bg-transparent px-3.5 text-sm font-semibold text-ink transition-colors hover:bg-neutral-100 dark:border-neutral-700 dark:text-neutral-100 dark:hover:bg-neutral-800",
          className
        )}
      >
        <Smartphone size={15} strokeWidth={2} />
        {lang === "es" ? "Descargar app" : "Get the app"}
      </button>
    );

  const alertsButton = (className?: string) => (
    <button
      type="button"
      onClick={() => setModalOpen(true)}
      className={cn(
        "inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-accent px-4 text-sm font-semibold text-white transition-colors hover:bg-accent-deep",
        className
      )}
    >
      <BellRing size={15} strokeWidth={2} />
      {dict.alerts}
    </button>
  );

  const livePill = (
    <span className="inline-flex shrink-0 items-center gap-1.5">
      <span className="relative flex h-1.5 w-1.5" aria-hidden>
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 opacity-75" />
        <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-600 dark:bg-emerald-400" />
      </span>
      <span className="font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
        {dict.live}
      </span>
      {lastUpdated && (
        <>
          <span aria-hidden className="text-neutral-400 dark:text-neutral-500">·</span>
          <time dateTime={lastUpdated} className="tabular-nums">
            {relativeTime(lastUpdated, lang)}
          </time>
        </>
      )}
    </span>
  );

  // Compact inline search for the Tier-2 bar (writes shared filter state).
  const searchBox = (
    <div className="relative min-w-0 flex-1 sm:w-56 sm:flex-none">
      <Search
        size={14}
        className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-neutral-400"
      />
      <input
        type="search"
        className="input !h-8 !py-0 !pl-8 !text-xs"
        placeholder={dict.searchPlaceholder}
        value={filters.q}
        onChange={(e) => setFilters({ ...filters, q: e.target.value })}
        onFocus={() => setDrawerOpen(true)}
        aria-label={dict.searchPlaceholder}
      />
    </div>
  );

  const filterToggle = (
    <button
      type="button"
      onClick={() => setDrawerOpen(!drawerOpen)}
      aria-expanded={drawerOpen}
      aria-label={dict.filtersToggle}
      title={dict.filtersToggle}
      className={cn(
        "relative inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors",
        drawerOpen
          ? "border-ink bg-ink text-paper dark:border-neutral-200 dark:bg-neutral-200 dark:text-charcoal"
          : "border-neutral-300 text-neutral-600 hover:bg-neutral-100 dark:border-neutral-700 dark:text-neutral-300 dark:hover:bg-neutral-800"
      )}
    >
      <Filter size={13} />
      <span className="hidden sm:inline">{dict.filtersToggle}</span>
      {hasActiveFilters && !drawerOpen && (
        <span
          className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-accent ring-2 ring-paper dark:ring-charcoal"
          aria-hidden
        />
      )}
    </button>
  );

  const menuButton = (cls: string, iconSize: number) => (
    <button
      type="button"
      onClick={() => setMenuOpen((v) => !v)}
      aria-expanded={menuOpen}
      aria-label={menuOpen ? "Close menu" : "Open menu"}
      className={cls}
    >
      {menuOpen ? <X size={iconSize} /> : <Menu size={iconSize} />}
    </button>
  );

  return (
    <header className="safe-top w-full max-w-full overflow-x-hidden bg-paper dark:bg-charcoal">
      {/* ── Tier 1 (desktop md+): compact masthead row ───────────────── */}
      <div className="mx-auto hidden w-full max-w-editorial items-center justify-between gap-4 px-4 pb-5 pt-6 sm:px-6 md:flex md:pb-6 md:pt-7">
        <Link href="/" className="min-w-0" onClick={() => setMenuOpen(false)}>
          <h1 className="font-serif text-3xl font-bold leading-none tracking-tight md:text-4xl lg:text-5xl">
            {dict.siteTitle}
          </h1>
          {/* baseline row: red stripe + subtitle side by side */}
          <div className="mt-2 flex items-center gap-3">
            <span className="h-[2px] w-20 shrink-0 bg-accent" aria-hidden />
            <span className="text-xs leading-snug text-neutral-500 dark:text-neutral-400">
              {dict.subtitle}
            </span>
          </div>
        </Link>
        <div className="flex items-center gap-2">
          {getAppButton()}
          {alertsButton()}
        </div>
      </div>

      {/* ── Tier 1 (mobile < md): stacked masthead ───────────────────── */}
      <div className="mx-auto w-full max-w-editorial px-4 pb-4 pt-5 sm:px-6 md:hidden">
        <div className="flex items-center justify-between gap-3">
          <Link href="/" className="min-w-0" onClick={() => setMenuOpen(false)}>
            <h1 className="font-serif text-3xl font-bold leading-none tracking-tight">
              {dict.siteTitle}
            </h1>
          </Link>
          <div className="flex items-center gap-1.5">
            {getAppButton("!h-9 !px-2.5 !text-xs")}
            {alertsButton("!h-9 !px-3 !text-xs")}
          </div>
        </div>
        <div className="mt-2.5 flex items-center gap-2">
          {langToggle()}
          <ThemeToggle />
          {menuButton("btn !h-9 !px-2.5", 18)}
        </div>
        <p className="mt-2 text-xs leading-snug text-neutral-500 dark:text-neutral-400">
          <span className="mr-2 inline-flex items-center">{livePill}</span>
          {dict.subtitle}
        </p>
      </div>

      {/* ── Tier 2: single nav row + search/filters ──────────────────── */}
      <div className="border-y border-neutral-200 dark:border-neutral-800">
        <div className="mx-auto flex w-full max-w-editorial items-center gap-1.5 px-4 py-2 sm:gap-2 sm:px-6">
          <nav className="hidden items-center gap-0.5 md:flex" aria-label="Main">
            <Link href="/" className={navLinkClass("/")}>
              {dict.navFeed}
            </Link>
            <Link href="/commentary" className={navLinkClass("/commentary")}>
              {dict.navCommentary}
            </Link>
            <Link href="/dev-blog" className={navLinkClass("/dev-blog")}>
              {dict.navDevBlog}
            </Link>
            <Link href="/analytics" className={navLinkClass("/analytics")}>
              {dict.navAnalytics}
            </Link>
            <button type="button" onClick={openAbout} className={navLinkClass("about")}>
              {dict.aboutNav}
            </button>
            {!hideAdmin && (
              <Link href="/admin" className={navLinkClass("/admin")}>
                {dict.admin}
              </Link>
            )}
            <span className="mx-2 h-4 w-px shrink-0 bg-neutral-300 dark:bg-neutral-700" aria-hidden />
            {langToggle("h-8")}
            <ThemeToggle />
            <span className="mx-2 h-4 w-px shrink-0 bg-neutral-300 dark:bg-neutral-700" aria-hidden />
            <span className="flex shrink-0 items-center whitespace-nowrap text-xs text-neutral-500 dark:text-neutral-400">
              {livePill}
            </span>
          </nav>
          <div className="ml-auto flex items-center gap-1.5">
            {searchBox}
            {filterToggle}
          </div>
        </div>

        {/* Collapsible filter tray */}
        {drawerOpen && <FilterTray />}
      </div>

      {/* Mobile dropdown panel (< md) */}
      {menuOpen && (
        <div ref={menuRef} className="hairline border-t md:hidden">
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
            {!hideAdmin && (
              <Link href="/admin" className={mobileLinkClass("/admin")} onClick={() => setMenuOpen(false)}>
                {dict.admin}
              </Link>
            )}
          </nav>
        </div>
      )}

      <SubscribeModal open={modalOpen} onClose={() => setModalOpen(false)} />
      <GetAppModal open={appModalOpen} onClose={() => setAppModalOpen(false)} lang={lang} />
    </header>
  );
}