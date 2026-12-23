/**
 * Social-embed URL detection tests — run with `npm test`.
 * Verifies YouTube / X / Instagram / TikTok / Facebook detection and that
 * inline links inside sentences are never treated as standalone embeds.
 */

import { detectEmbedUrl, standaloneEmbed } from "../src/lib/embeds";

let pass = 0;
let fail = 0;
function check(name: string, cond: boolean) {
  if (cond) pass++;
  else fail++;
  console.log(cond ? "PASS" : "FAIL", name);
}

// ── YouTube ─────────────────────────────────────────────────────────────────
check("youtube watch?v= detected",
  detectEmbedUrl("https://www.youtube.com/watch?v=dQw4w9WgXcQ")?.embedUrl ===
    "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");
check("youtu.be short link detected",
  detectEmbedUrl("https://youtu.be/dQw4w9WgXcQ")?.type === "youtube");
check("youtube shorts detected",
  detectEmbedUrl("https://www.youtube.com/shorts/abc123XYZ_-")?.embedUrl ===
    "https://www.youtube-nocookie.com/embed/abc123XYZ_-");
check("youtube embed url detected",
  detectEmbedUrl("https://www.youtube.com/embed/dQw4w9WgXcQ?t=10")?.type === "youtube");
check("youtube-nocookie host detected",
  detectEmbedUrl("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ")?.type === "youtube");
check("youtube channel page NOT an embed", detectEmbedUrl("https://www.youtube.com/@CPJ") === null);

// ── X / Twitter ─────────────────────────────────────────────────────────────
check("x.com status detected (widgets.js path, embedUrl null)",
  detectEmbedUrl("https://x.com/CPJ/status/1234567890")?.type === "x" &&
    detectEmbedUrl("https://x.com/CPJ/status/1234567890")?.embedUrl === null);
check("twitter.com status detected",
  detectEmbedUrl("https://twitter.com/Articulo19/status/987654321")?.type === "x");
check("x.com profile NOT an embed", detectEmbedUrl("https://x.com/CPJ") === null);

// ── Instagram ───────────────────────────────────────────────────────────────
check("instagram /p/ detected",
  detectEmbedUrl("https://www.instagram.com/p/Cabc123_-X/")?.embedUrl ===
    "https://www.instagram.com/p/Cabc123_-X/embed");
check("instagram /reel/ detected",
  detectEmbedUrl("https://www.instagram.com/reel/Cxyz987abc/")?.embedUrl ===
    "https://www.instagram.com/reel/Cxyz987abc/embed");
check("instagram profile NOT an embed", detectEmbedUrl("https://www.instagram.com/cpj/") === null);

// ── TikTok ──────────────────────────────────────────────────────────────────
check("tiktok video detected",
  detectEmbedUrl("https://www.tiktok.com/@user.name/video/7312345678901234567")?.embedUrl ===
    "https://www.tiktok.com/embed/v2/7312345678901234567");
check("tiktok profile NOT an embed", detectEmbedUrl("https://www.tiktok.com/@user.name") === null);

// ── Facebook ────────────────────────────────────────────────────────────────
{
  const fb = detectEmbedUrl("https://www.facebook.com/somepage/posts/1234567890");
  check("facebook post detected with plugin iframe",
    fb?.type === "facebook" && fb.embedUrl!.startsWith("https://www.facebook.com/plugins/post.php?href="));
  const fbv = detectEmbedUrl("https://www.facebook.com/watch/?v=998877665544");
  check("facebook watch video detected", fbv?.type === "facebook" && fbv!.embedUrl!.includes("plugins/video.php"));
  const watch = detectEmbedUrl("https://fb.watch/abcDEF123/");
  check("fb.watch detected", watch?.type === "facebook" && watch!.embedUrl!.includes("plugins/video.php"));
}

// ── standaloneEmbed: only lone-URL paragraphs ───────────────────────────────
check("standalone youtube line embeds",
  standaloneEmbed("https://youtu.be/dQw4w9WgXcQ")?.type === "youtube");
check("standalone line with surrounding whitespace embeds",
  standaloneEmbed("  https://x.com/CPJ/status/123  ")?.type === "x");
check("angle-bracketed standalone URL embeds",
  standaloneEmbed("<https://www.instagram.com/p/Cabc123_-X/>")?.type === "instagram");
check("inline URL inside a sentence is NOT an embed",
  standaloneEmbed("Read this https://youtu.be/dQw4w9WgXcQ for context") === null);
check("markdown inline link is NOT an embed",
  standaloneEmbed("[tweet](https://x.com/CPJ/status/123)") === null);
check("plain news URL is NOT an embed",
  standaloneEmbed("https://www.eluniversal.com.mx/nota/123") === null);
check("empty / garbage → null", standaloneEmbed("") === null && standaloneEmbed("not a url") === null);

console.log(`\n${pass} passed, ${fail} failed`);
if (fail > 0) process.exit(1);
