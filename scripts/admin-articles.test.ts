/**
 * Admin articles list pagination/search helpers — run with `npm test`.
 */

import {
  DEFAULT_PAGE_SIZE,
  MAX_PAGE_SIZE,
  pageRange,
  parseListQuery,
  searchClause,
  showingRange,
} from "../src/lib/adminArticles";

let pass = 0;
let fail = 0;
function check(name: string, cond: boolean) {
  if (cond) pass++;
  else fail++;
  console.log(cond ? "PASS" : "FAIL", name);
}

function sp(obj: Record<string, string>): URLSearchParams {
  return new URLSearchParams(obj);
}

// ── parseListQuery defaults & clamping ──────────────────────────────────────
{
  const d = parseListQuery(sp({}));
  check("defaults: page 1, pageSize 50, filter all, empty q",
    d.page === 1 && d.pageSize === DEFAULT_PAGE_SIZE && d.filter === "all" && d.q === "");
  const p = parseListQuery(sp({ page: "3", pageSize: "25", filter: "hidden", q: "  periodista  " }));
  check("explicit params parsed + q trimmed",
    p.page === 3 && p.pageSize === 25 && p.filter === "hidden" && p.q === "periodista");
  check("page clamped to ≥1", parseListQuery(sp({ page: "-4" })).page === 1);
  check("pageSize clamped to max", parseListQuery(sp({ pageSize: "9999" })).pageSize === MAX_PAGE_SIZE);
  check("pageSize 0 → default 50", parseListQuery(sp({ pageSize: "0" })).pageSize === DEFAULT_PAGE_SIZE);
  check("negative pageSize clamped to ≥1", parseListQuery(sp({ pageSize: "-5" })).pageSize === 1);
  check("invalid filter → all", parseListQuery(sp({ filter: "bogus" })).filter === "all");
  check("featured filter kept", parseListQuery(sp({ filter: "featured" })).filter === "featured");
  check("garbage page → 1", parseListQuery(sp({ page: "abc" })).page === 1);
}

// ── pageRange (Supabase .range(from, to), 0-based inclusive) ────────────
check("page 1 size 50 → 0–49", JSON.stringify(pageRange(1, 50)) === '{"from":0,"to":49}');
check("page 2 size 50 → 50–99", JSON.stringify(pageRange(2, 50)) === '{"from":50,"to":99}');
check("page 3 size 25 → 50–74", JSON.stringify(pageRange(3, 25)) === '{"from":50,"to":74}');
check("page 0 treated as 1", pageRange(0, 50).from === 0);

// ── showingRange label parts ─────────────────────────────────────────────────
check("showing 1–50 of 137", JSON.stringify(showingRange(1, 50, 137)) === '{"from":1,"to":50,"total":137}');
check("last partial page: 101–137 of 137", JSON.stringify(showingRange(3, 50, 137)) === '{"from":101,"to":137,"total":137}');
check("empty total → 0–0", JSON.stringify(showingRange(1, 50, 0)) === '{"from":0,"to":0,"total":0}');

// ── searchClause (ilike over title/source/state/url, % and _ escaped) ────────
check("empty q → null (no filter)", searchClause("") === null);
{
  const c = searchClause("Taddei");
  check("covers title/source_name/state/url",
    !!c && ["title", "source_name", "state", "url"].every((k) => c.includes(`${k}.ilike.%Taddei%`)));
  const esc = searchClause("100%_x");
  check("ilike wildcards escaped", !!esc && esc.includes("100\\%\\_x"));
}

// ── parseListQuery: noimage filter ──────────────────────────────────────────
{
  check("filter=noimage accepted", parseListQuery(sp({ filter: "noimage" })).filter === "noimage");
  check("unknown filter falls back to all", parseListQuery(sp({ filter: "bogus" })).filter === "all");
}

console.log(`\n${pass} passed, ${fail} failed`);
if (fail > 0) process.exit(1);
