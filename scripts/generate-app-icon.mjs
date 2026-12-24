/**
 * Generate mobile/resources/icon.png (1024x1024, Android adaptive-icon source)
 * and mobile/resources/splash.png (2732x2732) with the MPFM mark:
 * bold black "MPFM" + red underline on the off-white app background (#f8f7f4),
 * centered inside a generous safe zone so launcher masks never clip it.
 * Run: npm run generate:app-icon   (then: cd mobile && npx @capacitor/assets generate --android)
 */
import { readFile, writeFile, mkdir } from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";
import { createElement } from "react";
import satori from "satori";
import { Resvg } from "@resvg/resvg-js";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "mobile", "resources");
const BG = "#f8f7f4";
const INK = "#111111";
const RED = "#dc2626";

const fontPath = path.join(ROOT, "node_modules/@fontsource/inter/files/inter-latin-800-normal.woff");
const font = await readFile(fontPath);

async function render(size, fontSize, barH, gap) {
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
          backgroundColor: BG,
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
              fontSize,
              lineHeight: 1,
              letterSpacing: -Math.round(fontSize * 0.057),
              color: INK,
              marginLeft: Math.round(fontSize * 0.057),
            },
          },
          "MPFM"
        ),
        createElement("div", {
          style: { display: "flex", width: "100%", height: barH, backgroundColor: RED, marginTop: gap },
        })
      )
    ),
    { width: size, height: size, fonts: [{ name: "Inter", data: font, weight: 800, style: "normal" }] }
  );
  const resvg = new Resvg(svg, { fitTo: { mode: "width", value: size } });
  return resvg.render().asPng();
}

await mkdir(OUT, { recursive: true });
// Icon: mark occupies ~55% of the canvas (safe zone for circular/squircle masks).
await writeFile(path.join(OUT, "icon.png"), await render(1024, 300, 26, 34));
// Splash: bigger safe zone (~45%).
await writeFile(path.join(OUT, "splash.png"), await render(2732, 760, 70, 92));
console.log("wrote mobile/resources/icon.png (1024x1024) and splash.png (2732x2732)");
