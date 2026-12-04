/**
 * URL normalization: strips tracking parameters (utm_*, fbclid, gclid, …)
 * so the unique constraint on articles.url prevents duplicates.
 */
const TRACKING_PREFIXES = ["utm_", "mc_", "_hs", "igshid", "si"];
const TRACKING_EXACT = new Set([
  "fbclid",
  "gclid",
  "dclid",
  "ref",
  "ref_src",
  "ref_url",
  "spm",
  "scm",
  "WT.mc_id",
  "WT.tsrc",
  "_ga",
  "_gl",
  "yclid",
  "vero_id",
  "vero_conv",
  "itm_source",
  "itm_medium",
  "itm_campaign",
]);

/** Aggregator / redirect hosts that must NEVER be stored as article URLs. */
export const BLOCKED_URL_HOSTS = [
  "news.google.com",
  "google.com",
  "bing.com",
  "msn.com",
  "yahoo.com",
];

/** True when the URL's hostname is (or is under) a blocked aggregator host. */
export function isBlockedAggregatorUrl(url: string): boolean {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return BLOCKED_URL_HOSTS.some((h) => host === h || host.endsWith("." + h));
  } catch {
    return false;
  }
}

export function normalizeUrl(raw: string): string | null {
  try {
    const u = new URL(raw.trim());
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    u.hash = "";
    const params: Array<[string, string]> = [];
    u.searchParams.forEach((value, key) => {
      const k = key.toLowerCase();
      if (TRACKING_EXACT.has(k)) return;
      if (TRACKING_PREFIXES.some((p) => k.startsWith(p.toLowerCase()))) return;
      params.push([key, value]);
    });
    params.sort(([a], [b]) => a.localeCompare(b));
    u.search = "";
    for (const [k, v] of params) u.searchParams.append(k, v);
    let out = u.toString();
    // remove trailing slash on the path (keep root "/" as-is)
    if (out.endsWith("/") && u.pathname !== "/") out = out.slice(0, -1);
    return out;
  } catch {
    return null;
  }
}

/**
 * Normalize a headline for deduplication: lowercase, strip accents, remove a
 * trailing " - Source" / " — Source" / " | Source" publisher suffix, collapse
 * whitespace.
 */
export function normalizeTitle(title: string): string {
  let t = title.toLowerCase();
  t = t.normalize("NFD").replace(/[̀-ͯ]/g, "");
  t = t.replace(/\s+[-–—|·]\s+[^-–—|·]{2,60}$/g, "");
  t = t.replace(/\s+/g, " ").trim();
  return t;
}

/** Dice coefficient over character bigrams — 1.0 = identical. */
export function titleSimilarity(a: string, b: string): number {
  if (a === b) return 1;
  if (a.length < 4 || b.length < 4) return 0;
  const bigrams = (s: string) => {
    const set = new Set<string>();
    for (let i = 0; i < s.length - 1; i++) set.add(s.slice(i, i + 2));
    return set;
  };
  const A = bigrams(a);
  const B = bigrams(b);
  let inter = 0;
  for (const g of A) if (B.has(g)) inter++;
  return (2 * inter) / (A.size + B.size);
}

/** Strip HTML tags and collapse whitespace — used to build clean summaries. */
export function stripHtml(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();
}

export function truncateWords(s: string, max = 60): string {
  const words = s.split(/\s+/);
  if (words.length <= max) return s;
  return words.slice(0, max).join(" ") + "…";
}
