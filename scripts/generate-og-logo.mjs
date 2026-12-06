/**
 * Generate public/og-logo.png (1200x630 PNG): minimalist MPFM logo card.
 * Background = site light-mode paper (#faf9f6), MPFM in Inter ExtraBold
 * (#111111) centered in the 500x500 safe zone, red underline (#dc2626)
 * exactly as wide as the letters. Run: npm run generate:og-logo
 */
import { readFile, writeFile, mkdir } from "fs/promises";
import path from "path";
import { createElement } from "react";
import satori from "satori";
import { Resvg } from "@resvg/resvg-js";

const ROOT = path.join(process.cwd());
const W = 1200;
const H = 630;
const PAPER = "#faf9f6";
const INK = "#111111";
const RED = "#dc2626";

const fontPath = path.join(ROOT, "node_modules/@fontsource/inter/files/inter-latin-800-normal.woff");
const font = await readFile(fontPath);

// Shrink-wrapped column: width == text width, so the underline matches exactly.
const svg = await satori(
  createElement(
    "div",
    {
      style: {
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: PAPER,
      },
    },
    createElement(
      "div",
      { style: { display: "flex", flexDirection: "column", alignItems: "center" } },
      createElement(
        "div",
        {
          style: {
            display: "flex",
            fontFamily: "Inter",
            fontWeight: 800,
            fontSize: 176,
            lineHeight: 1,
            letterSpacing: -10,
            color: INK,
            marginLeft: 10,
          },
        },
        "MPFM"
      ),
      createElement("div", {
        style: { display: "flex", width: "100%", height: 10, backgroundColor: RED, marginTop: 14 },
      })
    )
  ),
  {
    width: W,
    height: H,
    fonts: [{ name: "Inter", data: font, weight: 800, style: "normal" }],
  }
);

const resvg = new Resvg(svg, { fitTo: { mode: "width", value: W } });
const png = resvg.render().asPng();

await mkdir(path.join(ROOT, "public"), { recursive: true });
const out = path.join(ROOT, "public", "og-logo.png");
await writeFile(out, png);
console.log(`wrote ${out} (${W}x${H}, ${png.length} bytes)`);
