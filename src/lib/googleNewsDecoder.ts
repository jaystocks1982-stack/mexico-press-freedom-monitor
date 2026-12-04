import { fetch as undiciFetch, ProxyAgent, type Dispatcher } from "undici";

/**
 * Google News wrapper-URL decoder.
 *
 * news.google.com/rss/articles/<token> links are redirect wrappers. We decode
 * them to the canonical publisher URL so only direct links are ever stored
 * (the hard blocklist in normalize.ts rejects any unresolved wrapper).
 *
 * IMPORTANT: we use undici's fetch + ProxyAgent directly — NOT Next.js's
 * global fetch, which strips the `dispatcher` option and bypasses proxies.
 * All calls to Google route through the rotating residential proxy
 * (process.env.RESIDENTIAL_PROXY_URL). When the proxy is missing or a decode
 * fails, we return null and the caller skips the item — an unresolved
 * news.google.com URL is NEVER saved.
 *
 * Token formats:
 *  - legacy Base64 tokens (CBMi…): decode directly to the embedded URL, no
 *    network needed;
 *  - modern opaque AU_yqL… tokens: fetch the article page via the proxy to
 *    extract data-n-a-sg / data-n-a-ts, then POST them (batched, ≤5 per
 *    request) to the batchexecute RPC (rpcids=garturlreq) via the proxy.
 */

const PER_REQUEST_TIMEOUT_MS = 8000;
export const DECODE_PACING_MS = 350;
const BATCH_SIZE = 5;

let cachedAgent: Dispatcher | undefined | null = null;

function proxyDispatcher(): Dispatcher | undefined {
  if (cachedAgent !== null) return cachedAgent ?? undefined;
  const proxy = process.env.RESIDENTIAL_PROXY_URL;
  if (!proxy) {
    cachedAgent = undefined;
    return undefined;
  }
  try {
    cachedAgent = new ProxyAgent(proxy);
  } catch {
    cachedAgent = undefined;
  }
  return cachedAgent ?? undefined;
}

const UA = "MexicoPressFreedomMonitor/1.0 (+https://www.mexicopressmonitor.org)";

async function proxiedFetch(
  url: string,
  init: { method?: string; headers?: Record<string, string>; body?: string } = {}
): Promise<string | null> {
  const dispatcher = proxyDispatcher();
  if (!dispatcher) return null; // no residential proxy → never hit Google from a datacenter IP
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), PER_REQUEST_TIMEOUT_MS);
  try {
    const res = await undiciFetch(url, {
      method: init.method ?? "GET",
      headers: {
        "User-Agent": UA,
        Accept: "text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8",
        ...(init.headers ?? {}),
      },
      body: init.body,
      signal: ac.signal,
      dispatcher,
    });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Legacy tokens: Base64-decode the article ID and extract an embedded URL. */
export function decodeLegacyToken(token: string): string | null {
  try {
    const b64 = token.replace(/-/g, "+").replace(/_/g, "/");
    const decoded = Buffer.from(b64, "base64").toString("utf8");
    const m = decoded.match(/https?:\/\/[^\s"']+/);
    return m ? m[0] : null;
  } catch {
    return null;
  }
}

/** Extract every canonical URL (garturlres) from a batchexecute response, in order. */
export function parseGartUrlResponses(text: string): string[] {
  const out: string[] = [];
  let idx = 0;
  while (true) {
    const at = text.indexOf("garturlres", idx);
    if (at === -1) break;
    const m = text.slice(at).match(/https?:\/\/[^"\\\s]+/);
    if (m) out.push(m[0]);
    idx = at + 10;
  }
  return out;
}

/** Back-compat single-URL parser. */
export function parseGartUrlResponse(text: string): string | null {
  return parseGartUrlResponses(text)[0] ?? null;
}

function extractToken(url: string): string | null {
  const m = url.match(/news\.google\.com\/(?:rss\/articles|articles|__i\/rss\/rd\/articles|read)\/([^?&#]+)/);
  return m ? m[1] : null;
}

function isGoogleNewsUrl(url: string): boolean {
  return /(^|\.)news\.google\.com$/.test(new URL(url).hostname);
}

interface PendingDecode {
  token: string;
  sg: string;
  ts: string;
}

/**
 * Decode a batch of modern opaque tokens: fetch each article page (paced) to
 * get data-n-a-sg/ts, then POST up to BATCH_SIZE requests per batchexecute
 * call. Returns a map wrapper URL → canonical URL (missing = failed).
 */
export async function decodeGoogleNewsTokens(
  wrapperUrls: string[],
  opts: { deadlineMs?: number } = {}
): Promise<Map<string, string>> {
  const result = new Map<string, string>();
  const deadline = opts.deadlineMs ?? Date.now() + 25000;

  // legacy tokens decode without network
  const modern: string[] = [];
  for (const url of wrapperUrls) {
    const token = extractToken(url);
    if (!token) continue;
    const legacy = decodeLegacyToken(token);
    if (legacy && /^https?:\/\//.test(legacy)) result.set(url, legacy);
    else modern.push(url);
  }
  if (modern.length === 0) return result;

  // fetch article pages for sg/ts (paced)
  const pending: PendingDecode[] = [];
  const pendingUrls: string[] = [];
  for (const url of modern) {
    if (Date.now() > deadline) break;
    const token = extractToken(url)!;
    const html = await proxiedFetch(`https://news.google.com/articles/${token}?hl=es-419&gl=MX&ceid=MX:es-419`);
    if (Date.now() + DECODE_PACING_MS < deadline) await sleep(DECODE_PACING_MS);
    if (!html) continue;
    const sg = html.match(/data-n-a-sg="([^"]+)"/)?.[1];
    const ts = html.match(/data-n-a-ts="([^"]+)"/)?.[1];
    if (sg && ts) {
      pending.push({ token, sg, ts });
      pendingUrls.push(url);
    }
  }

  // batchexecute, ≤5 per POST
  for (let i = 0; i < pending.length; i += BATCH_SIZE) {
    if (Date.now() > deadline) break;
    const slice = pending.slice(i, i + BATCH_SIZE);
    const reqs = slice.map((p) => {
      const inner = Buffer.from(JSON.stringify([p.token, null, [p.ts, p.sg]]), "utf8").toString("base64");
      return `["garturlreq",${JSON.stringify(inner)},null,"generic"]`;
    });
    const body = `f.req=${encodeURIComponent(`[[${reqs.join(",")}]]`)}`;
    const resp = await proxiedFetch(
      "https://news.google.com/_/DotsSplashUi/data/batchexecute?rpcids=garturlreq",
      {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8" },
        body,
      }
    );
    if (Date.now() + DECODE_PACING_MS < deadline) await sleep(DECODE_PACING_MS);
    if (!resp) continue;
    const urls = parseGartUrlResponses(resp);
    slice.forEach((p, j) => {
      const canonical = urls[j];
      if (canonical) result.set(pendingUrls[i + j], canonical);
    });
  }
  return result;
}

/** Decode a single wrapper URL (convenience wrapper around the batch API). */
export async function decodeGoogleNewsUrl(rawUrl: string): Promise<string | null> {
  try {
    if (!isGoogleNewsUrl(rawUrl)) return rawUrl;
  } catch {
    return null;
  }
  const map = await decodeGoogleNewsTokens([rawUrl]);
  return map.get(rawUrl) ?? null;
}
