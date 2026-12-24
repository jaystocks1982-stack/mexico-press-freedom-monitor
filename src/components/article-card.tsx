"use client";

import { useState } from "react";
import { ChevronDown, ChevronUp, ExternalLink } from "lucide-react";
import type { Article } from "@/lib/types";
import { useLang } from "./providers";
import { cn, formatDateTime, relativeTime } from "@/lib/utils";

import { resolveDisplayText } from "@/lib/display";

// 3px left accent bar per incident category: deep crimson for killings,
// amber/orange for violence, slate for censorship/surveillance, emerald for
// protection/policy, muted gray for general.
const ACCENT_BAR: Record<string, string> = {
  killing: "border-l-[#B91C1C] dark:border-l-red-500",
  violence_attack: "border-l-orange-500 dark:border-l-orange-400",
  judicial_harassment: "border-l-amber-600 dark:border-l-amber-500",
  censorship_surveillance: "border-l-slate-500 dark:border-l-slate-400",
  policy_protection: "border-l-emerald-600 dark:border-l-emerald-500",
  general: "border-l-neutral-300 dark:border-l-neutral-700",
};

const INCIDENT_STYLES: Record<string, string> = {
  killing: "border-red-300 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300",
  violence_attack:
    "border-orange-300 bg-orange-50 text-orange-700 dark:border-orange-900 dark:bg-orange-950 dark:text-orange-300",
  judicial_harassment:
    "border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-300",
  censorship_surveillance:
    "border-violet-300 bg-violet-50 text-violet-700 dark:border-violet-900 dark:bg-violet-950 dark:text-violet-300",
  policy_protection:
    "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-300",
  general: "",
};

function useDisplay(article: Article) {
  const { lang, dict } = useLang();
  const incident = article.incident_type ?? "general";
  const display = resolveDisplayText(article, lang);
  const blogSection = article.url.includes("/commentary/")
    ? (lang === "es" ? "Opinión" : "Commentary")
    : article.url.includes("/dev-blog/")
      ? (lang === "es" ? "Blog técnico" : "Dev Blog")
      : null;
  const hasSummary =
    !!display.summary &&
    display.summary.trim().length > 0 &&
    display.summary.trim() !== display.title.trim();
  return { lang, dict, incident, display, blogSection, hasSummary };
}

/** Metadata line shared by hero and story rows: only the topic/category
 *  (and blog-section) stay as colored pills; outlet/time/lang/translated/
 *  state render as clean muted uppercase text separated by middle dots. */
function MetaLine({
  article,
  incident,
  display,
  blogSection,
  eyebrow,
}: {
  article: Article;
  incident: string;
  display: ReturnType<typeof resolveDisplayText>;
  blogSection: string | null;
  eyebrow?: React.ReactNode;
}) {
  const { lang, dict } = useLang();
  const incidentLabel = dict.incidents[incident as keyof typeof dict.incidents] ?? incident;
  const langBadge = dict.languageBadge[article.language];
  return (
    <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[10px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
      {eyebrow}
      <span className="text-neutral-700 dark:text-neutral-300">{article.source_name}</span>
      <span aria-hidden>·</span>
      <time dateTime={article.published_at} title={formatDateTime(article.published_at, lang)}>
        {relativeTime(article.published_at, lang)}
      </time>
      <span aria-hidden>·</span>
      <span title={article.language === "en" ? "English article" : "Artículo en español"}>{langBadge}</span>
      {display.translated && (
        <>
          <span aria-hidden>·</span>
          <span className="text-sky-600 dark:text-sky-400">{dict.translatedPill}</span>
        </>
      )}
      {article.state && (
        <>
          <span aria-hidden>·</span>
          <span>{article.state === "Nacional" ? dict.stateNacional : article.state}</span>
        </>
      )}
      <span className={cn("chip border ml-1", INCIDENT_STYLES[incident])}>{incidentLabel}</span>
      {blogSection && (
        <span className="chip border border-indigo-300 bg-indigo-50 font-semibold text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950 dark:text-indigo-300">
          {blogSection}
        </span>
      )}
    </div>
  );
}

/** ProPublica-style Lead Hero for the featured story. */
export function LeadHero({ article }: { article: Article }) {
  const { dict } = useLang();
  const [imgOk, setImgOk] = useState(true);
  const { incident, display, blogSection, hasSummary } = useDisplay(article);
  const showImg = !!article.image_url && imgOk;

  return (
    <section
      className="grid grid-cols-1 items-stretch gap-6 border-b border-black/15 pb-8 dark:border-white/15 lg:grid-cols-12 lg:gap-8"
    >
      {/* Text column */}
      <div className={cn("flex min-w-0 flex-col justify-center", showImg ? "lg:col-span-5" : "lg:col-span-12")}>
        <MetaLine
          article={article}
          incident={incident}
          display={display}
          blogSection={blogSection}
          eyebrow={
            <span className="text-[11px] font-bold uppercase tracking-widest text-accent">{dict.featured}</span>
          }
        />
        <h2
          className={cn(
            "mt-2.5 font-serif font-bold leading-[1.1] tracking-tight",
            showImg ? "text-2xl md:text-3xl lg:text-[2.35rem]" : "text-3xl md:text-4xl"
          )}
        >
          <a
            href={article.url}
            target="_blank"
            rel="noopener noreferrer"
            className="underline-offset-4 hover:underline"
          >
            {display.title}
          </a>{" "}
          <ExternalLink size={18} className="inline text-neutral-400" aria-hidden />
        </h2>
        {display.translated && display.originalTitle && (
          <p className="mt-1.5 text-sm italic text-neutral-500 dark:text-neutral-400">
            {display.originalTitle}
          </p>
        )}
        {hasSummary && (
          <p className="mt-3 line-clamp-4 text-sm leading-relaxed text-zinc-700 dark:text-zinc-300 md:text-base">
            {display.summary}
          </p>
        )}
      </div>

      {/* Lead photograph — collapses to the full-width hero when missing/broken */}
      {showImg && (
        <figure className="flex h-full min-w-0 flex-col lg:col-span-7">
          <a
            href={article.url}
            target="_blank"
            rel="noopener noreferrer"
            tabIndex={-1}
            aria-hidden
            className="relative block aspect-[16/9] w-full min-h-[260px] flex-1 overflow-hidden rounded-sm border border-black/10 dark:border-white/10 lg:aspect-auto lg:min-h-[320px]"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={article.image_url!}
              alt=""
              loading="eager"
              referrerPolicy="no-referrer"
              onError={() => setImgOk(false)}
              className="absolute inset-0 h-full w-full object-cover object-center"
            />
          </a>
          <figcaption className="mt-2 shrink-0 text-[10px] font-semibold uppercase tracking-wider text-neutral-400 dark:text-neutral-500">
            {dict.sourceLabel}: {article.source_name}
          </figcaption>
        </figure>
      )}
    </section>
  );
}

/** Spacious editorial story row with an optional large thumbnail. */
export function ArticleCard({ article }: { article: Article }) {
  const { dict } = useLang();
  const [expanded, setExpanded] = useState(false);
  const [imgOk, setImgOk] = useState(true);
  const { incident, display, blogSection, hasSummary } = useDisplay(article);
  const showImg = !!article.image_url && imgOk;

  const textBlock = (
    <>
      <MetaLine article={article} incident={incident} display={display} blogSection={blogSection} />
      <h2 className="mt-2 font-serif text-xl font-bold leading-snug tracking-tight md:text-2xl">
        <a
          href={article.url}
          target="_blank"
          rel="noopener noreferrer"
          className="underline-offset-4 decoration-accent/0 transition group-hover:decoration-accent hover:underline"
        >
          {display.title}
        </a>{" "}
        <ExternalLink size={15} className="inline text-neutral-400" aria-hidden />
      </h2>
      {display.translated && display.originalTitle && (
        <p className="mt-0.5 text-xs italic text-neutral-400 dark:text-neutral-500">
          {display.originalTitle}
        </p>
      )}
      {hasSummary && (
        <div className="mt-1.5">
          <p
            className={cn(
              "text-sm leading-relaxed text-neutral-600 dark:text-neutral-300",
              !expanded && "line-clamp-2"
            )}
          >
            {display.summary}
          </p>
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-neutral-500 hover:text-ink dark:hover:text-neutral-200"
          >
            {expanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
            {dict.summary}
          </button>
        </div>
      )}
    </>
  );

  return (
    <article
      className={cn(
        "group border-b border-l-[3px] border-black/10 py-7 pl-3 pr-1 transition-colors duration-150 hover:bg-neutral-50 dark:border-white/10 dark:hover:bg-neutral-900/50",
        ACCENT_BAR[incident] ?? ACCENT_BAR.general
      )}
    >
      {showImg ? (
        <div className="grid grid-cols-1 items-start gap-5 md:grid-cols-12">
          <div className="min-w-0 md:col-span-7">{textBlock}</div>
          <a
            href={article.url}
            target="_blank"
            rel="noopener noreferrer"
            tabIndex={-1}
            aria-hidden
            className="block aspect-[16/10] w-full overflow-hidden rounded-sm border border-black/10 dark:border-white/10 md:col-span-5"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={article.image_url!}
              alt=""
              loading="lazy"
              referrerPolicy="no-referrer"
              onError={() => setImgOk(false)}
              className="h-full w-full object-cover object-top"
            />
          </a>
        </div>
      ) : (
        <div className="min-w-0">{textBlock}</div>
      )}
    </article>
  );
}


/** Tier-B 2×2 editorial grid card: vertical magazine layout, image on top. */
export function GridCard({ article, className }: { article: Article; className?: string }) {
  const { dict } = useLang();
  const [imgOk, setImgOk] = useState(true);
  const { incident, display, blogSection, hasSummary } = useDisplay(article);
  const showImg = !!article.image_url && imgOk;

  return (
    <article className={cn("min-w-0", className)}>
      {showImg && (
        <a
          href={article.url}
          target="_blank"
          rel="noopener noreferrer"
          tabIndex={-1}
          aria-hidden
          className="mb-3 block aspect-[16/10] w-full overflow-hidden rounded-sm border border-black/10 dark:border-white/10"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={article.image_url!}
            alt=""
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setImgOk(false)}
            className="h-full w-full object-cover object-top"
          />
        </a>
      )}
      <MetaLine article={article} incident={incident} display={display} blogSection={blogSection} />
      <h3 className="mt-2 font-serif text-xl font-bold leading-snug tracking-tight">
        <a
          href={article.url}
          target="_blank"
          rel="noopener noreferrer"
          className="underline-offset-4 hover:underline"
        >
          {display.title}
        </a>{" "}
        <ExternalLink size={14} className="inline text-neutral-400" aria-hidden />
      </h3>
      {display.translated && display.originalTitle && (
        <p className="mt-0.5 text-xs italic text-neutral-400 dark:text-neutral-500">
          {display.originalTitle}
        </p>
      )}
      {hasSummary && (
        <p className="mt-1.5 line-clamp-3 text-sm leading-relaxed text-neutral-600 dark:text-neutral-300">
          {display.summary}
        </p>
      )}
    </article>
  );
}
