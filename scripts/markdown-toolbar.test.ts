/**
 * Markdown toolbar transform tests — run with `npm test`.
 */

import {
  insertHr,
  insertLink,
  prefixLines,
  toggleHeading,
  wrapSelection,
} from "../src/lib/markdownToolbar";

let pass = 0;
let fail = 0;
function check(name: string, cond: boolean) {
  if (cond) pass++;
  else fail++;
  console.log(cond ? "PASS" : "FAIL", name);
}

const sel = (text: string, start: number, end: number) => ({ text, selectionStart: start, selectionEnd: end });

// ── wrapSelection (bold / italic / underline / strikethrough) ──────────────
{
  const r = wrapSelection(sel("hello world", 0, 5), "**", "**", "bold text");
  check("bold wraps selection", r.text === "**hello** world");
  check("bold selects inner text", r.selectionStart === 2 && r.selectionEnd === 7);
  const e = wrapSelection(sel("hello", 5, 5), "**", "**", "bold text");
  check("bold with no selection inserts placeholder", e.text === "hello**bold text**");
  const u = wrapSelection(sel("abc", 0, 3), "<u>", "</u>", "x");
  check("underline wraps with <u> tags", u.text === "<u>abc</u>");
  const s = wrapSelection(sel("abc", 0, 3), "~~", "~~", "x");
  check("strikethrough wraps with ~~", s.text === "~~abc~~");
  const i = wrapSelection(sel("abc", 1, 2), "*", "*", "it");
  check("italic wraps mid-string selection", i.text === "a*b*c");
}

// ── toggleHeading ───────────────────────────────────────────────────────────
{
  const r = toggleHeading(sel("Title here", 0, 10), 2);
  check("h2 added to line", r.text === "## Title here");
  const r2 = toggleHeading(sel("## Title here", 0, 13), 2);
  check("h2 toggles off", r2.text === "Title here");
  const r3 = toggleHeading(sel("## Title", 0, 8), 3);
  check("h2 switches to h3", r3.text === "### Title");
  const r4 = toggleHeading(sel("line1\nline2", 0, 11), 2);
  check("heading applies to all touched lines", r4.text === "## line1\n## line2");
}

// ── prefixLines (ul / ol / quote) ────────────────────────────────────────────
{
  const ul = prefixLines(sel("one\ntwo", 0, 7), "ul");
  check("bullet list prefixes lines", ul.text === "- one\n- two");
  const ulOff = prefixLines(sel("- one\n- two", 0, 11), "ul");
  check("bullet list toggles off", ulOff.text === "one\ntwo");
  const ol = prefixLines(sel("a\nb\nc", 0, 5), "ol");
  check("numbered list increments", ol.text === "1. a\n2. b\n3. c");
  const q = prefixLines(sel("wise words", 0, 10), "quote");
  check("blockquote prefix", q.text === "> wise words");
  const qOff = prefixLines(sel("> wise words", 0, 12), "quote");
  check("blockquote toggles off", qOff.text === "wise words");
}

// ── insertLink ───────────────────────────────────────────────────────────────
{
  const r = insertLink(sel("see this", 4, 8));
  check("link wraps selected text as label", r.text === "see [this](https://)");
  check("cursor selects the URL part",
    r.text.slice(r.selectionStart, r.selectionEnd) === "https://");
  const r2 = insertLink(sel("hello", 5, 5));
  check("link with no selection inserts placeholder",
    r2.text === "hello[link text](https://)" && r2.text.slice(r2.selectionStart, r2.selectionEnd) === "https://");
}

// ── insertHr ─────────────────────────────────────────────────────────────────
{
  const r = insertHr(sel("para", 4, 4));
  check("hr appended with blank lines", r.text === "para\n\n---\n");
  const r2 = insertHr(sel("para\n\nnext", 4, 4));
  check("hr does not double-pad existing blank line", r2.text === "para\n\n---\n\nnext");
}

console.log(`\n${pass} passed, ${fail} failed`);
if (fail > 0) process.exit(1);
