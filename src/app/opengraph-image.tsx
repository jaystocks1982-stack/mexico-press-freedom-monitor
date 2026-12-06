import { OG_SIZE, renderLogoOgCard } from "@/lib/logoOgCard";

export const runtime = "nodejs";
export const alt = "Mexico Press Freedom Monitor — MPFM";
export const size = OG_SIZE;
export const contentType = "image/png";

/** Homepage OpenGraph card: minimalist MPFM logo (safe for square crops). */
export default async function OpengraphImage() {
  return renderLogoOgCard();
}
