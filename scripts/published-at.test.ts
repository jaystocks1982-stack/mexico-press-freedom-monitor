/**
 * Publication-date helper tests — run with `npm test`.
 * Covers custom-link published_at parsing (date-only → noon Mexico City),
 * validation, and the admin date-input conversions.
 */

import { parsePublishedAt, toMexicoCityDateInput, todayInMexicoCity } from "../src/lib/publishedAt";

let pass = 0;
let fail = 0;
function check(name: string, cond: boolean) {
  if (cond) pass++;
  else fail++;
  console.log(cond ? "PASS" : "FAIL", name);
}

// ── date-only input pins to 12:00 America/Mexico_City = 18:00 UTC ──────────
check("date-only 2026-03-01 → 2026-03-01T18:00:00.000Z",
  parsePublishedAt("2026-03-01") === "2026-03-01T18:00:00.000Z");
check("date-only never shifts a day backward (Dec 31 edge)",
  parsePublishedAt("2025-12-31") === "2025-12-31T18:00:00.000Z");
check("date-only Jan 1 edge keeps the same calendar day",
  parsePublishedAt("2026-01-01") === "2026-01-01T18:00:00.000Z");

// ── full ISO datetimes pass through (normalized) ───────────────────────────
check("ISO datetime with Z passes through",
  parsePublishedAt("2026-03-05T09:30:00Z") === "2026-03-05T09:30:00.000Z");
check("ISO datetime with offset is converted to UTC",
  parsePublishedAt("2026-03-05T09:30:00-06:00") === "2026-03-05T15:30:00.000Z");
check("datetime-local (no seconds/zone) parses in server tz and is valid",
  parsePublishedAt("2026-03-05T09:30") !== null);

// ── invalid / empty input → null (caller falls back to now) ────────────────
check("empty string → null", parsePublishedAt("") === null);
check("whitespace → null", parsePublishedAt("   ") === null);
check("non-string → null", parsePublishedAt(12345) === null);
check("undefined → null", parsePublishedAt(undefined) === null);
check("garbage → null", parsePublishedAt("not-a-date") === null);
check("impossible date 2026-02-30 → null", parsePublishedAt("2026-02-30") === null);
check("month 13 → null", parsePublishedAt("2026-13-01") === null);

// ── Mexico City date conversions ────────────────────────────────────────────
// 2026-03-05T18:00:00Z is exactly noon in Mexico City → date input "2026-03-05".
check("toMexicoCityDateInput(noon UTC-6) keeps the day",
  toMexicoCityDateInput("2026-03-05T18:00:00.000Z") === "2026-03-05");
// 2026-03-05T05:00:00Z = 23:00 previous day in Mexico City → "2026-03-04".
check("toMexicoCityDateInput(05:00Z) is the previous Mexico day",
  toMexicoCityDateInput("2026-03-05T05:00:00.000Z") === "2026-03-04");
check("roundtrip: parse(date-only) → toMexicoCityDateInput returns same date",
  toMexicoCityDateInput(parsePublishedAt("2026-07-15")!) === "2026-07-15");
check("todayInMexicoCity returns YYYY-MM-DD",
  /^\d{4}-\d{2}-\d{2}$/.test(todayInMexicoCity(new Date("2026-03-05T05:00:00.000Z"))));
check("todayInMexicoCity(05:00Z) is 2026-03-04 (Mexico still on Mar 4)",
  todayInMexicoCity(new Date("2026-03-05T05:00:00.000Z")) === "2026-03-04");
check("todayInMexicoCity(20:00Z) is 2026-03-05 (14:00 in Mexico)",
  todayInMexicoCity(new Date("2026-03-05T20:00:00.000Z")) === "2026-03-05");

// ── simulate the API contract: omitted → caller uses now; invalid → 400 ────
{
  const bodyOmitted: unknown = undefined;
  const resolved = bodyOmitted ? parsePublishedAt(bodyOmitted) : "NOW";
  check("omitted published_at → caller falls back to now", resolved === "NOW");
  const bodyInvalid = "2026-02-30";
  check("invalid published_at → 400 (null from parser)", parsePublishedAt(bodyInvalid) === null);
  const bodyDate = "2026-03-01";
  check("custom date accepted and pinned to noon Mexico City",
    parsePublishedAt(bodyDate) === "2026-03-01T18:00:00.000Z");
}

console.log(`\n${pass} passed, ${fail} failed`);
if (fail > 0) process.exit(1);
