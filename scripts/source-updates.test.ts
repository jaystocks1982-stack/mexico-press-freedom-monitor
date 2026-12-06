/**
 * Admin source PATCH builder tests — run with `npm test`.
 * Covers PATCH (edit name/url/category/language/active, validation errors)
 * that backs the /admin Sources Edit flow. DELETE preserves articles by
 * design: there is no FK cascade from articles → sources (and the route
 * nulls articles.source_id best-effort first).
 */

import { buildSourceUpdates, SOURCE_TYPES } from "../src/lib/sourceUpdates";

let pass = 0;
let fail = 0;
function check(name: string, cond: boolean) {
  if (cond) pass++;
  else fail++;
  console.log(cond ? "PASS" : "FAIL", name);
}

// ── PATCH: edit fields ──────────────────────────────────────────────────────
{
  const { updates, error } = buildSourceUpdates({
    id: "s1",
    name: "  El Sol de Sinaloa  ",
    url: "https://oem.com.mx/elsoldesinaloa/feed/",
    type: "regional",
    language: "es",
    active: false,
  });
  check("full edit: no error", !error);
  check("name trimmed", updates?.name === "El Sol de Sinaloa");
  check("url kept", updates?.url === "https://oem.com.mx/elsoldesinaloa/feed/");
  check("type (category) updated", updates?.type === "regional");
  check("language updated", updates?.language === "es");
  check("active toggle passed", updates?.active === false);
}
{
  const { updates } = buildSourceUpdates({ id: "s1", feed_url: "https://example.com/rss" });
  check("feed_url alias accepted as url", updates?.url === "https://example.com/rss");
  const c = buildSourceUpdates({ id: "s1", category: "watchdog" });
  check("category alias accepted as type", c.updates?.type === "watchdog");
}

// ── validation errors (clear JSON 400s) ────────────────────────────────────
check("blank name → error", !!buildSourceUpdates({ id: "s1", name: "   " }).error);
check("blank url → error", !!buildSourceUpdates({ id: "s1", url: "" }).error);
check("non-http url → error", !!buildSourceUpdates({ id: "s1", url: "not-a-url" }).error);
check("invalid category → error naming valid values",
  (buildSourceUpdates({ id: "s1", type: "sports" }).error ?? "").includes("watchdog"));
check("no fields → error", !!buildSourceUpdates({ id: "s1" }).error);
check("active-only toggle works", buildSourceUpdates({ id: "s1", active: true }).updates?.active === true);
check("SOURCE_TYPES list is the 4 canonical categories",
  JSON.stringify(SOURCE_TYPES) === JSON.stringify(["watchdog", "national", "regional", "international"]));

console.log(`\n${pass} passed, ${fail} failed`);
if (fail > 0) process.exit(1);
