/**
 * Markdown formatting-toolbar transforms — pure, unit-tested
 * (scripts/markdown-toolbar.test.ts). Each takes the textarea value plus the
 * current selection and returns the new value + selection.
 */

export interface TextState {
  text: string;
  selectionStart: number;
  selectionEnd: number;
}

/** Wrap the selection (or insert a placeholder) with before/after markers. */
export function wrapSelection(
  s: TextState,
  before: string,
  after: string,
  placeholder: string
): TextState {
  const { text, selectionStart: start, selectionEnd: end } = s;
  const sel = text.slice(start, end) || placeholder;
  const next = text.slice(0, start) + before + sel + after + text.slice(end);
  // select the inner content so typing replaces it
  return { text: next, selectionStart: start + before.length, selectionEnd: start + before.length + sel.length };
}

/** Toggle a heading prefix (## / ### / none) on every line the selection touches. */
export function toggleHeading(s: TextState, level: 2 | 3): TextState {
  const { text, selectionStart: start, selectionEnd: end } = s;
  const lineStart = text.lastIndexOf("\n", start - 1) + 1;
  let lineEnd = text.indexOf("\n", end);
  if (lineEnd === -1) lineEnd = text.length;
  const block = text.slice(lineStart, lineEnd);
  const prefix = "#".repeat(level) + " ";
  const lines = block.split("\n").map((l) => {
    if (l.startsWith(prefix)) return l.slice(prefix.length); // toggle off
    const m = /^(#{1,6})\s+/.exec(l);
    if (m) return prefix + l.slice(m[0].length); // switch level
    return prefix + l;
  });
  const nextBlock = lines.join("\n");
  const next = text.slice(0, lineStart) + nextBlock + text.slice(lineEnd);
  return { text: next, selectionStart: lineStart, selectionEnd: lineStart + nextBlock.length };
}

/** Prefix every selected line with a marker (- / 1. / >). Numbered lists increment. */
export function prefixLines(s: TextState, kind: "ul" | "ol" | "quote"): TextState {
  const { text, selectionStart: start, selectionEnd: end } = s;
  const lineStart = text.lastIndexOf("\n", start - 1) + 1;
  let lineEnd = text.indexOf("\n", end);
  if (lineEnd === -1) lineEnd = text.length;
  const block = text.slice(lineStart, lineEnd);
  let n = 0;
  const lines = block.split("\n").map((l) => {
    if (kind === "ul") {
      if (/^-\s+/.test(l)) return l.replace(/^-\s+/, "");
      return "- " + l;
    }
    if (kind === "ol") {
      const m = /^\d+\.\s+/.exec(l);
      if (m) return l.replace(m[0], "");
      n += 1;
      return `${n}. ` + l;
    }
    // quote
    if (/^>\s?/.test(l)) return l.replace(/^>\s?/, "");
    return "> " + l;
  });
  const nextBlock = lines.join("\n");
  const next = text.slice(0, lineStart) + nextBlock + text.slice(lineEnd);
  return { text: next, selectionStart: lineStart, selectionEnd: lineStart + nextBlock.length };
}

/** Insert a markdown link: selected text becomes the label; cursor lands on the URL part. */
export function insertLink(s: TextState): TextState {
  const { text, selectionStart: start, selectionEnd: end } = s;
  const label = text.slice(start, end) || "link text";
  const snippet = `[${label}](https://)`;
  const next = text.slice(0, start) + snippet + text.slice(end);
  const urlStart = start + label.length + 3; // after "]("
  return { text: next, selectionStart: urlStart, selectionEnd: urlStart + "https://".length };
}

/** Insert a horizontal rule on its own lines. */
export function insertHr(s: TextState): TextState {
  const { text, selectionStart: start, selectionEnd: end } = s;
  const before = text.slice(0, start);
  const after = text.slice(end);
  const padBefore = before === "" || before.endsWith("\n\n") ? "" : before.endsWith("\n") ? "\n" : "\n\n";
  const padAfter =
    after === "" ? "\n" : after.startsWith("\n\n") ? "" : after.startsWith("\n") ? "\n" : "\n\n";
  const next = before + padBefore + "---" + padAfter + after;
  const cursor = (before + padBefore + "---" + padAfter).length;
  return { text: next, selectionStart: cursor, selectionEnd: cursor };
}
