import { OG_SIZE, renderLogoOgCard } from "@/lib/logoOgCard";

export const runtime = "nodejs";
export const alt = "Mexico Press Freedom Monitor — Commentary (MPFM)";
export const size = OG_SIZE;
export const contentType = "image/png";

/**
 * Per-post OpenGraph image: the MPFM logo card. The post-specific title and
 * summary remain in generateMetadata (see page.tsx); the square-safe logo
 * keeps link previews sharp on WhatsApp/X/LinkedIn.
 */
export default async function Image() {
  return renderLogoOgCard();
}
