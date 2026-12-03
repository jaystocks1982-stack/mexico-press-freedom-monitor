/**
 * Local backfill: decode existing news.google.com wrapper URLs in Supabase to
 * direct publisher URLs. Run from your machine (Google blocks Vercel cloud
 * IPs, but residential/VPN IPs usually work):
 *
 *   npm run backfill-urls            # all wrapper rows, 600ms pacing
 *   node scripts/backfill-urls.mjs --limit=50 --dry-run
 */
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { GoogleDecoder } = require("google-news-url-decoder");

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const limit = Number(args.find((a) => a.startsWith("--limit="))?.split("=")[1] ?? 0) || 0;
const dryRun = args.includes("--dry-run");

function loadEnv(path) {
  const out = {};
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m) out[m[1]] = m[2];
  }
  return out;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const env = loadEnv(join(root, ".env.local"));
  const base = env.NEXT_PUBLIC_SUPABASE_URL;
  const secret = env.SUPABASE_SECRET_KEY || env.SUPABASE_SERVICE_ROLE_KEY;
  if (!base || !secret) throw new Error("Missing Supabase env in .env.local (NEXT_PUBLIC_SUPABASE_URL + SUPABASE_SECRET_KEY)");
  const headers = { apikey: secret, Authorization: `Bearer ${secret}` };

  const q = new URLSearchParams({ select: "id,url", order: "published_at.desc" });
  q.set("url", "ilike.%news.google.com%");
  if (limit > 0) q.set("limit", String(limit));
  const res = await fetch(`${base}/rest/v1/articles?${q.toString()}`, { headers });
  if (!res.ok) throw new Error(`select failed: ${res.status} ${await res.text()}`);
  const rows = await res.json();
  console.log(`found ${rows.length} wrapper URLs${dryRun ? " (dry run)" : ""}`);

  const decoder = new GoogleDecoder();
  let updated = 0;
  const failed = [];
  for (const row of rows) {
    try {
      const result = await decoder.decode(row.url);
      const resolved = result?.status ? result.decoded_url : null;
      if (resolved && !resolved.includes("news.google.com")) {
        if (!dryRun) {
          // If another row already has this canonical URL, drop the wrapper
          // row entirely (dedupe) instead of tripping the unique constraint.
          const dupe = await fetch(
            `${base}/rest/v1/articles?select=id&url=eq.${encodeURIComponent(resolved)}&id=neq.${row.id}&limit=1`,
            { headers }
          );
          const dupeRows = dupe.ok ? await dupe.json() : [];
          if (dupeRows.length > 0) {
            const del = await fetch(`${base}/rest/v1/articles?id=eq.${row.id}`, {
              method: "DELETE",
              headers,
            });
            if (!del.ok) throw new Error(`delete dupe failed: ${del.status}`);
            console.log(`dupe removed (canonical URL already exists): ${row.url.slice(0, 60)} -> ${resolved.slice(0, 90)}`);
          } else {
            const up = await fetch(`${base}/rest/v1/articles?id=eq.${row.id}`, {
              method: "PATCH",
              headers: { ...headers, "Content-Type": "application/json", Prefer: "return=minimal" },
              body: JSON.stringify({ url: resolved }),
            });
            if (!up.ok) throw new Error(`update failed: ${up.status}`);
            console.log(`ok  ${row.url.slice(0, 60)} -> ${resolved.slice(0, 90)}`);
          }
        } else {
          console.log(`would resolve ${row.url.slice(0, 60)} -> ${resolved.slice(0, 90)}`);
        }
        updated++;
      } else {
        failed.push(`${row.url.slice(0, 60)} (${result?.message ?? "no url"})`);
      }
    } catch (e) {
      failed.push(`${row.url.slice(0, 60)} (${e.message})`);
    }
    await sleep(600); // polite pacing between decode requests
  }
  console.log(`\ndone: ${updated} resolved${dryRun ? " (dry run, no writes)" : " and updated"}, ${failed.length} failed/unresolved`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
