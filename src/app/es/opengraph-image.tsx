import { OG_SIZE, renderLogoOgCard } from "@/lib/logoOgCard";

export const runtime = "nodejs";
export const alt = "Monitor de Libertad de Prensa en México — MPFM";
export const size = OG_SIZE;
export const contentType = "image/png";

/** /es OpenGraph card: same MPFM logo card (dynamic metadata lives in page). */
export default async function OpengraphImage() {
  return renderLogoOgCard();
}
