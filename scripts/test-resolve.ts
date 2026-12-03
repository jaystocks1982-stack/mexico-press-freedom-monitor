/**
 * Test resolveArticleUrl on 3 live news.google.com wrapper URLs from the DB.
 * Run: npx tsx scripts/test-resolve.ts
 * (From IPs Google allows, URLs resolve to the publisher; from blocked IPs the
 * resolver gracefully falls back to the wrapper URL — reported as FALLBACK.)
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { resolveArticleUrl } from "../src/lib/decodeGoogleNewsUrl";

function loadEnv(path: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m) out[m[1]] = m[2];
  }
  return out;
}

async function main() {
  const env = loadEnv(join(process.cwd(), ".env.local"));
  const h = { apikey: env.SUPABASE_SECRET_KEY, Authorization: `Bearer ${env.SUPABASE_SECRET_KEY}` };
  const q = new URLSearchParams({ select: "url", limit: "3" });
  q.set("url", "ilike.%news.google.com%");
  const res = await fetch(`${env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/articles?${q.toString()}`, {
    headers: h,
  });
  const rows = (await res.json()) as Array<{ url: string }>;
  console.log(`testing ${rows.length} wrapper URLs…`);
  for (const r of rows) {
    const t = Date.now();
    const resolved = await resolveArticleUrl(r.url);
    const resolvedOk = resolved !== r.url && !resolved.includes("news.google.com");
    console.log(`${resolvedOk ? "PASS" : "FALLBACK"} (${((Date.now() - t) / 1000).toFixed(1)}s)`);
    console.log("  in :", r.url.slice(0, 90));
    console.log("  out:", resolved.slice(0, 120));
  }
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
