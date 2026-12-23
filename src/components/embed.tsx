"use client";

import { useEffect } from "react";

import type { EmbedInfo } from "@/lib/embeds";

let twttrLoading: Promise<void> | null = null;

/** Lazily load the official X widgets.js exactly once per page. */
function loadTwitterWidgets(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  const w = window as unknown as { twttr?: { widgets?: { load: () => void } } };
  if (w.twttr?.widgets) {
    w.twttr.widgets.load();
    return Promise.resolve();
  }
  if (!twttrLoading) {
    twttrLoading = new Promise((resolve) => {
      const s = document.createElement("script");
      s.src = "https://platform.twitter.com/widgets.js";
      s.async = true;
      s.charset = "utf-8";
      s.onload = () => {
        (window as unknown as { twttr?: { widgets?: { load: () => void } } }).twttr?.widgets?.load();
        resolve();
      };
      s.onerror = () => resolve(); // privacy blockers: fallback link still shown
      document.head.appendChild(s);
    });
  }
  return twttrLoading;
}

/**
 * Responsive, overflow-safe social embed with a direct fallback link.
 * Iframe embeds (YouTube / Instagram / TikTok / Facebook) use an aspect-ratio
 * wrapper; X uses the official blockquote + widgets.js. No raw <script> tags
 * are ever rendered from post content.
 */
export function SocialEmbed({ info }: { info: EmbedInfo }) {
  useEffect(() => {
    if (info.type === "x") void loadTwitterWidgets();
  }, [info.type]);

  const frameCls =
    "absolute inset-0 h-full w-full border-0";

  return (
    <figure className="my-6 w-full overflow-hidden">
      {info.type === "x" ? (
        <div className="mx-auto w-full max-w-[550px]">
          <blockquote className="twitter-tweet">
            <a href={info.viewUrl}>{info.viewUrl}</a>
          </blockquote>
        </div>
      ) : info.type === "instagram" ? (
        <div className="mx-auto w-full max-w-[480px] overflow-hidden rounded-md border border-black/10 bg-white dark:border-white/10 dark:bg-neutral-900">
          <div className="relative w-full" style={{ paddingTop: "125%" }}>
            <iframe
              src={info.embedUrl!}
              title={info.label}
              loading="lazy"
              scrolling="no"
              className={frameCls}
            />
          </div>
        </div>
      ) : info.type === "tiktok" ? (
        <div className="mx-auto w-full max-w-[380px] overflow-hidden rounded-md border border-black/10 bg-black dark:border-white/10">
          <div className="relative w-full" style={{ paddingTop: "177%" }}>
            <iframe
              src={info.embedUrl!}
              title={info.label}
              loading="lazy"
              scrolling="no"
              allowFullScreen
              className={frameCls}
            />
          </div>
        </div>
      ) : (
        <div className="relative w-full overflow-hidden rounded-md border border-black/10 bg-black dark:border-white/10" style={{ paddingTop: "56.25%" }}>
          <iframe
            src={info.embedUrl!}
            title={info.label}
            loading="lazy"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
            className={frameCls}
          />
        </div>
      )}
      <figcaption className="mt-2 text-center">
        <a
          href={info.viewUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="text-xs font-medium text-neutral-500 underline-offset-4 hover:underline dark:text-neutral-400"
        >
          View on {info.label} ↗
        </a>
      </figcaption>
    </figure>
  );
}
