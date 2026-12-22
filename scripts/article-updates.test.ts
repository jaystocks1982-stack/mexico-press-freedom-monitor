/**
 * Admin article PATCH builder tests — run with `npm test`.
 * Covers the Feature/hide toggle path (must not touch translation columns)
 * and the ES→EN retranslation trigger rules.
 */

import { buildArticleUpdates, deleteArticleId, shouldRetranslate } from "../src/lib/articleUpdates";

let pass = 0;
let fail = 0;
function check(name: string, cond: boolean) {
  if (cond) pass++;
  else fail++;
  console.log(cond ? "PASS" : "FAIL", name);
}

// ── Feature toggle: is_featured passes through, nothing else is touched ────
{
  const { updates, error } = buildArticleUpdates({ id: "abc", is_featured: true });
  check("feature toggle: no error", !error);
  check("feature toggle: is_featured=true passed through", updates?.is_featured === true);
  check("feature toggle: translation columns NOT included",
    !("title_en" in (updates ?? {})) && !("summary_en" in (updates ?? {})));
  check("feature toggle: shouldRetranslate is false", !shouldRetranslate(updates ?? {}, { id: "abc", is_featured: true }));
}
{
  const { updates } = buildArticleUpdates({ id: "abc", is_featured: false, is_hidden: true });
  check("unfeature + hide both pass through",
    updates?.is_featured === false && updates?.is_hidden === true);
}

// ── published_at validation ─────────────────────────────────────────────────
{
  const bad = buildArticleUpdates({ id: "x", published_at: "not-a-date" });
  check("invalid published_at → error (400)", !!bad.error && !bad.updates);
  const ok = buildArticleUpdates({ id: "x", published_at: "2026-03-01" });
  check("date-only published_at → noon Mexico City ISO",
    ok.updates?.published_at === "2026-03-01T18:00:00.000Z");
}

// ── retranslation trigger rules ─────────────────────────────────────────────
{
  const titleChange = buildArticleUpdates({ id: "x", title: "Nuevo título" }).updates ?? {};
  check("title change → retranslate", shouldRetranslate(titleChange, { id: "x", title: "Nuevo título" }));
  const langChange = buildArticleUpdates({ id: "x", language: "es" }).updates ?? {};
  check("language change → retranslate", shouldRetranslate(langChange, { id: "x", language: "es" }));
  const manual = buildArticleUpdates({ id: "x", title: "Nuevo", title_en: "Manual EN" }).updates ?? {};
  check("manual title_en supplied → no retranslate", !shouldRetranslate(manual, { id: "x", title: "Nuevo", title_en: "Manual EN" }));
  check("manual title_en is stored (trimmed)", manual.title_en === "Manual EN");
  const clear = buildArticleUpdates({ id: "x", title_en: "   " }).updates ?? {};
  check("blank title_en clears to null", clear.title_en === null);
  const esManual = buildArticleUpdates({ id: "x", title: "New", title_es: "Título ES" }).updates ?? {};
  check("manual title_es stored (trimmed)", esManual.title_es === "Título ES");
  check("manual title_es supplied → no retranslate",
    !shouldRetranslate(esManual, { id: "x", title: "New", title_es: "Título ES" }));
  const dateOnly = buildArticleUpdates({ id: "x", published_at: "2026-03-01" }).updates ?? {};
  check("date-only change → no retranslate", !shouldRetranslate(dateOnly, { id: "x", published_at: "2026-03-01" }));
}

// ── DELETE id resolution (query string or JSON body) ───────────────────────
check("id from query string", deleteArticleId("abc", null) === "abc");
check("id from JSON body", deleteArticleId(null, { id: "xyz" }) === "xyz");
check("query string wins over body", deleteArticleId("q1", { id: "b1" }) === "q1");
check("missing id → null (400)", deleteArticleId(null, {}) === null);
check("blank id → null", deleteArticleId("   ", null) === null);
check("non-object body → null", deleteArticleId(null, "nope") === null);

console.log(`\n${pass} passed, ${fail} failed`);
if (fail > 0) process.exit(1);
