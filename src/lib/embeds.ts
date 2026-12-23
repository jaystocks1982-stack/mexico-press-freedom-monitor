/**
 * Social-embed URL detection — pure, unit-tested (scripts/embeds.test.ts).
 *
 * Only STANDALONE urls (a paragraph that is exactly one URL) become embeds;
 * inline links inside sentences are never converted.
 */

export type EmbedType = "youtube" | "x" | "instagram" | "tiktok" | "facebook";

export interface EmbedInfo {
  type: EmbedType;
  /** iframe src for iframe-based embeds; null for X (widgets.js blockquote) */
  embedUrl: string | null;
  /** original URL — always shown as the direct fallback link */
  viewUrl: string;
  /** platform label for the fallback link, e.g. "YouTube" */
  label: string;
}

const YT_ID = "[A-Za-z0-9_-]{6,20}";

function youtubeId(raw: string): string | null {
  let u: URL;
  try {
    u = new URL(raw.startsWith("http") ? raw : `https://${raw}`);
  } catch {
    return null;
  }
  const host = u.hostname.replace(/^(www\.|m\.|music\.)/, "");
  if (host === "youtu.be") {
    const id = u.pathname.slice(1).split("/")[0];
    return id && new RegExp(`^${YT_ID}$`).test(id) ? id : null;
  }
  if (host.endsWith("youtube.com") || host.endsWith("youtube-nocookie.com")) {
    if (u.pathname === "/watch") {
      const id = u.searchParams.get("v") ?? "";
      return id && new RegExp(`^${YT_ID}$`).test(id) ? id : null;
    }
    const m = new RegExp(`^/(shorts|embed|live)/(${YT_ID})/?$`).exec(u.pathname);
    if (m) return m[2];
  }
  return null;
}

/** Detect a social/video URL. Returns null for anything else. */
export function detectEmbedUrl(raw: string): EmbedInfo | null {
  if (!raw) return null;
  let u: URL;
  try {
    u = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
  } catch {
    return null;
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") return null;
  const host = u.hostname.replace(/^www\./, "").toLowerCase();
  const href = u.toString();

  const yt = youtubeId(href);
  if (yt) {
    return {
      type: "youtube",
      embedUrl: `https://www.youtube-nocookie.com/embed/${yt}`,
      viewUrl: href,
      label: "YouTube",
    };
  }

  if (host === "twitter.com" || host === "x.com" || host.endsWith(".twitter.com") || host.endsWith(".x.com")) {
    const m = /^\/[^/]+\/status(?:es)?\/(\d+)/.exec(u.pathname);
    if (m) {
      // X embeds use the official blockquote + widgets.js (loaded lazily on
      // the client); embedUrl stays null and the renderer uses viewUrl.
      return { type: "x", embedUrl: null, viewUrl: href, label: "X" };
    }
  }

  if (host === "instagram.com" || host.endsWith(".instagram.com")) {
    const m = /^\/(p|reel|tv)\/([A-Za-z0-9_-]+)/.exec(u.pathname);
    if (m) {
      return {
        type: "instagram",
        embedUrl: `https://www.instagram.com/${m[1]}/${m[2]}/embed`,
        viewUrl: href,
        label: "Instagram",
      };
    }
  }

  if (host === "tiktok.com" || host.endsWith(".tiktok.com")) {
    const m = /^\/@[^/]+\/video\/(\d+)/.exec(u.pathname);
    if (m) {
      return {
        type: "tiktok",
        embedUrl: `https://www.tiktok.com/embed/v2/${m[1]}`,
        viewUrl: href,
        label: "TikTok",
      };
    }
  }

  if (host === "facebook.com" || host.endsWith(".facebook.com") || host === "fb.watch" || host.endsWith(".fb.watch")) {
    let plugin: string | null = null;
    if (host === "fb.watch" || host.endsWith(".fb.watch")) {
      const id = u.pathname.split("/").filter(Boolean)[0];
      if (id) plugin = `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(href)}`;
    } else {
      if (/\/posts\/\d+/.test(u.pathname) || /\/photos\//.test(u.pathname)) {
        plugin = `https://www.facebook.com/plugins/post.php?href=${encodeURIComponent(href)}`;
      } else if (/\/videos\/\d+/.test(u.pathname) || (/^\/watch\/?$/.test(u.pathname) && u.searchParams.get("v"))) {
        plugin = `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(href)}`;
      }
    }
    if (plugin) {
      return { type: "facebook", embedUrl: plugin, viewUrl: href, label: "Facebook" };
    }
  }

  return null;
}

/**
 * True when a markdown paragraph is exactly one standalone URL that we can
 * embed (optionally wrapped in <...> or surrounded by whitespace).
 */
export function standaloneEmbed(paragraphText: string): EmbedInfo | null {
  const t = paragraphText.trim().replace(/^<([^>]+)>$/, "$1");
  // reject anything with whitespace inside (i.e. a sentence, not a lone URL)
  if (/\s/.test(t)) return null;
  return detectEmbedUrl(t);
}
