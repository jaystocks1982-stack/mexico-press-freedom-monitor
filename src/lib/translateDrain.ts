import type { SupabaseClient } from "@supabase/supabase-js";

import { translateBatch, translateText, type Translation } from "./translate";

export interface DrainResult {
  scanned: number;
  translatedEn: number; // ES → EN
  translatedEs: number; // EN → ES
  failed: number;
  remaining: number;
  partial: boolean;
  apiError: string | null;
}

/**
 * Safety-net drain: find published articles missing their cross-language
 * translation (ES rows with title_en IS NULL, EN rows with title_es IS
 * NULL), translate them in a bounded batch, and update Supabase. Used by
 * the /admin backfill button AND automatically at the end of every scheduled
 * scrape, so a transient Mistral timeout on one run is healed on the next.
 * Never throws; logs to console for Vercel function logs.
 */
export async function drainUntranslated(
  supabase: SupabaseClient,
  opts: { limit?: number; deadlineMs?: number; logPrefix?: string } = {}
): Promise<DrainResult> {
  const limit = opts.limit ?? 250;
  const deadlineMs = opts.deadlineMs ?? Date.now() + 50000;
  const log = (msg: string) => console.log(`${opts.logPrefix ?? "[translate]"} ${msg}`);

  const { data: rows, error } = await supabase
    .from("articles")
    .select("id,title,summary,language")
    .eq("is_hidden", false)
    .or("and(language.ilike.es,title_en.is.null),and(language.ilike.en,title_es.is.null)")
    .order("published_at", { ascending: false })
    .limit(limit);
  if (error) {
    console.error("[translate] drain query failed:", error.message);
    return { scanned: 0, translatedEn: 0, translatedEs: 0, failed: 0, remaining: -1, partial: false, apiError: error.message };
  }

  const targets = rows ?? [];
  log(`drain: ${targets.length} untranslated article(s) found (limit ${limit})`);
  if (targets.length === 0) {
    return { scanned: 0, translatedEn: 0, translatedEs: 0, failed: 0, remaining: 0, partial: false, apiError: null };
  }

  let apiError: string | null = null;
  const result = await translateBatch(
    targets,
    (title, summary, target) => translateText(title, summary, target),
    async (row, t: Translation) => {
      if (Date.now() > deadlineMs) return; // budget out — next run heals the rest
      if (t.error || !t.title) {
        if (t.error && !apiError) apiError = t.error;
        return;
      }
      const lang = String(row.language ?? "").toLowerCase();
      const patch =
        lang === "es"
          ? { title_en: t.title, summary_en: t.summary }
          : { title_es: t.title, summary_es: t.summary };
      const { error: upErr } = await supabase.from("articles").update(patch).eq("id", row.id);
      if (upErr) console.error(`[translate] update failed for ${row.id}:`, upErr.message);
    }
  );

  const { count: remaining } = await supabase
    .from("articles")
    .select("id", { count: "exact", head: true })
    .eq("is_hidden", false)
    .or("and(language.ilike.es,title_en.is.null),and(language.ilike.en,title_es.is.null)");

  log(
    `drain done: es→en=${result.okEn} en→es=${result.okEs} failed=${result.failed} remaining=${remaining ?? "?"}` +
      (apiError ? ` apiError=${apiError}` : "")
  );
  if (apiError) console.error("[translate] first API error:", apiError);

  return {
    scanned: targets.length,
    translatedEn: result.okEn,
    translatedEs: result.okEs,
    failed: result.failed,
    remaining: remaining ?? 0,
    partial: Date.now() > deadlineMs,
    apiError,
  };
}
