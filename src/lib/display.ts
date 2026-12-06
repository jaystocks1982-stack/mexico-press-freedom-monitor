import type { Article, Lang } from "./types";

/**
 * Resolve which headline/summary a visitor should see.
 *
 * EN mode + Spanish article with an English translation → show the English
 * headline (with the original Spanish kept for attribution) and flag it as
 * translated. Every other combination shows the original text.
 * Pure function (unit-tested).
 */
export interface DisplayText {
  title: string;
  summary: string | null;
  /** true when the shown title is a translation of the original */
  translated: boolean;
  /** original-language headline, shown muted under a translated title */
  originalTitle: string | null;
}

export function resolveDisplayText(
  article: Pick<Article, "title" | "summary" | "language" | "title_en" | "summary_en" | "title_es" | "summary_es">,
  uiLang: Lang
): DisplayText {
  // EN mode: Spanish articles show their English translation when present.
  if (uiLang === "en" && article.language === "es" && article.title_en?.trim()) {
    return {
      title: article.title_en.trim(),
      summary: article.summary_en?.trim() || article.summary,
      translated: true,
      originalTitle: article.title,
    };
  }
  // ES mode: English articles show their Spanish translation when present.
  if (uiLang === "es" && article.language === "en" && article.title_es?.trim()) {
    return {
      title: article.title_es.trim(),
      summary: article.summary_es?.trim() || article.summary,
      translated: true,
      originalTitle: article.title,
    };
  }
  // Same-language (or missing translation): original text untouched.
  return {
    title: article.title,
    summary: article.summary,
    translated: false,
    originalTitle: null,
  };
}
