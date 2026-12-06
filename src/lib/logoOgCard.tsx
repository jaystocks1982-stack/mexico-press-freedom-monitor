import { readFile } from "fs/promises";
import path from "path";

import { ImageResponse } from "next/og";

export const OG_SIZE = { width: 1200, height: 630 };

// Site design tokens (tailwind.config.ts): light-mode paper background + ink.
const PAPER = "#faf9f6";
const INK = "#111111";
const EDITORIAL_RED = "#dc2626";

let interFontCache: Buffer | null = null;

/** Load the self-hosted Inter ExtraBold (the site's sans font) for satori. */
async function loadInterFont(): Promise<Buffer> {
  if (!interFontCache) {
    interFontCache = await readFile(
      path.join(process.cwd(), "node_modules/@fontsource/inter/files/inter-latin-800-normal.woff")
    );
  }
  return interFontCache;
}

/**
 * Minimalist MPFM logo card (1200x630 PNG), designed to stay sharp when
 * WhatsApp center-crops it to a 1:1 square: the mark sits inside the central
 * 500x500 safe zone on the site's exact light-mode background, with a red
 * underline exactly as wide as the letters.
 */
export async function renderLogoOgCard(): Promise<ImageResponse> {
  const inter = await loadInterFont();
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: PAPER,
        }}
      >
        {/* shrink-wraps to the text width so the underline matches exactly */}
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
          <div
            style={{
              display: "flex",
              fontFamily: "Inter",
              fontWeight: 800,
              fontSize: 176,
              lineHeight: 1,
              letterSpacing: -10,
              color: INK,
              marginLeft: 10, // optically recenter tight tracking
            }}
          >
            MPFM
          </div>
          <div
            style={{
              display: "flex",
              width: "100%",
              height: 10,
              backgroundColor: EDITORIAL_RED,
              marginTop: 14,
            }}
          />
        </div>
      </div>
    ),
    {
      ...OG_SIZE,
      fonts: [{ name: "Inter", data: inter, weight: 800, style: "normal" }],
    }
  );
}
