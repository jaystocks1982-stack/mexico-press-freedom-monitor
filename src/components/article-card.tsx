"use client";

import { useState } from "react";
import { ChevronDown, ChevronUp, ExternalLink, Pin } from "lucide-react";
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

export function ArticleCard({ article, featured = false }: { article: Article; featured?: boolean }) {
  const { lang, dict } = useLang();
  const [expanded, setExpanded] = useState(false);
  const [imgOk, setImgOk] = useState(true);

  const incident = article.incident_type ?? "general";
  const incidentLabel = dict.incidents[incident];
  const langBadge = dict.languageBadge[article.language];

  // EN visitors get the English translation of Spanish articles (when
  // available); ES visitors always see the original Spanish text.
  const display = resolveDisplayText(article, lang);

  // Original posts (commentary / dev blog) get a distinct section pill.
  const blogSection = article.url.includes("/commentary/")
    ? (lang === "es" ? "Opinión" : "Commentary")
    : article.url.includes("/dev-blog/")
      ? (lang === "es" ? "Blog técnico" : "Dev Blog")
      : null;

  // Only show the summary toggle when there is a real summary (not empty and
  // not just a duplicate of the headline) — never render a dead button.
  const hasSummary =
    !!display.summary &&
    display.summary.trim().length > 0 &&
    display.summary.trim() !== display.title.trim();

  return (
    <article
      className={cn(
        "hairline border-l-[3px] py-5 pl-3 pr-1 first:pt-0 transition-colors duration-150 hover:bg-neutral-50 dark:hover:bg-neutral-900/50",
        ACCENT_BAR[incident] ?? ACCENT_BAR.general
      )}
    >
      <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-500 dark:text-neutral-400">
        <span className="font-semibold uppercase tracking-wide text-neutral-700 dark:text-neutral-300">
          {article.source_name}
        </span>
        <span aria-hidden>·</span>
        <time dateTime={article.published_at} title={formatDateTime(article.published_at, lang)}>
          {relativeTime(article.published_at, lang)}
        </time>
        <span
          className="chip !py-px font-bold"
          title={article.language === "en" ? "English article" : "Artículo en español"}
        >
          {langBadge}
        </span>
        {display.translated && (
          <span
            className="chip border border-sky-300 bg-sky-50 text-sky-700 dark:border-sky-800 dark:bg-sky-950 dark:text-sky-300"
            title={lang === "es" ? "Traducido del español al inglés" : "Translated from Spanish to English"}
          >
            {dict.translatedPill}
          </span>
        )}
        {article.state && (
          <span className="chip">{article.state === "Nacional" ? dict.stateNacional : article.state}</span>
        )}
        <span className={cn("chip border", INCIDENT_STYLES[incident])}>{incidentLabel}</span>
        {blogSection && (
          <span className="chip border border-indigo-300 bg-indigo-50 font-semibold text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950 dark:text-indigo-300">
            {blogSection}
          </span>
        )}
        {article.is_featured && (
          <span className="chip border-amber-400 bg-amber-50 text-amber-700 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-300">
            <Pin size={10} /> {dict.featured}
          </span>
        )}
      </div>

      <div className="mt-2 flex items-start gap-4">
        <div className="min-w-0 flex-1">
          <h2
            className={cn(
              "font-serif font-semibold leading-snug",
              featured ? "text-xl sm:text-2xl" : "text-lg sm:text-xl"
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
            <ExternalLink size={14} className="inline text-neutral-400" aria-hidden />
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
        </div>

        {article.image_url && imgOk && (
          <a
            href={article.url}
            target="_blank"
            rel="noopener noreferrer"
            tabIndex={-1}
            aria-hidden
            className="block h-16 w-20 shrink-0 overflow-hidden rounded border border-black/10 dark:border-white/10 sm:h-20 sm:w-28 md:h-24 md:w-36"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={article.image_url}
              alt=""
              loading="lazy"
              referrerPolicy="no-referrer"
              onError={() => setImgOk(false)}
              className="h-full w-full object-cover"
            />
          </a>
        )}
      </div>
    </article>
  );
}
