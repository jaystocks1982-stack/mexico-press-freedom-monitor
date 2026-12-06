import { ImageResponse } from "next/og";

import type { BlogPost, BlogType } from "./types";

import { headlineFontSize, postBadge, postExcerpt, postOgTitle } from "./postMeta";

export const OG_SIZE = { width: 1200, height: 630 };

/**
 * Shared 1200x630 editorial dark-mode social card for a blog post.
 * Flexbox-only inline styles (required by next/og / satori).
 */
export function renderPostOgCard(post: BlogPost, blogType: BlogType): ImageResponse {
  const title = postOgTitle(post);
  const excerpt = postExcerpt(post, 180);
  const badge = postBadge(blogType);
  const date = post.published_at
    ? new Date(post.published_at).toLocaleDateString("en-US", {
        year: "numeric",
        month: "long",
        day: "numeric",
        timeZone: "America/Mexico_City",
      })
    : "";

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          backgroundColor: "#16181d",
          color: "#f5f4f0",
          padding: "80px 96px",
        }}
      >
        {/* top badges */}
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <div
            style={{
              display: "flex",
              fontSize: 22,
              fontWeight: 700,
              letterSpacing: 2,
              textTransform: "uppercase",
              color: "#16181d",
              backgroundColor: "#f5f4f0",
              borderRadius: 999,
              padding: "10px 22px",
            }}
          >
            {badge}
          </div>
          <div style={{ display: "flex", fontSize: 22, letterSpacing: 2, textTransform: "uppercase", color: "#9aa0aa" }}>
            Mexico Press Freedom Monitor
          </div>
        </div>

        {/* headline + excerpt */}
        <div style={{ display: "flex", flexDirection: "column", marginTop: 24, marginBottom: 24 }}>
          <div
            style={{
              display: "flex",
              fontSize: headlineFontSize(title),
              fontWeight: 700,
              lineHeight: 1.12,
              fontFamily: "Georgia, 'Times New Roman', serif",
              maxHeight: 300,
              overflow: "hidden",
            }}
          >
            {title}
          </div>
          {excerpt ? (
            <div
              style={{
                display: "flex",
                marginTop: 24,
                fontSize: 28,
                color: "#c8cbd2",
                lineHeight: 1.35,
                maxHeight: 80,
                overflow: "hidden",
              }}
            >
              {excerpt}
            </div>
          ) : null}
        </div>

        {/* bottom bar */}
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", height: 6, width: 320, backgroundColor: "#f5f4f0", borderRadius: 3, marginBottom: 22 }} />
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <div style={{ display: "flex", fontSize: 24, color: "#9aa0aa" }}>www.mexicopressmonitor.org</div>
            {date ? <div style={{ display: "flex", fontSize: 24, color: "#9aa0aa" }}>{date}</div> : null}
          </div>
        </div>
      </div>
    ),
    { ...OG_SIZE }
  );
}
