"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

import { mapVectorNameToState, type RankedItem } from "@/lib/analytics";
import { MEXICO_LOCATIONS, MEXICO_VIEWBOX } from "@/lib/mexicoGeo";
import { useLang } from "./providers";

/**
 * Real geographic choropleth of Mexico's 32 states — accurate borders from
 * the bundled @svg-maps/mexico vector data (self-contained SVG, no API keys).
 * Gray → amber → red intensity scale by article count; hover tooltip;
 * click navigates to /?state=<name>. A corner inset magnifies the small
 * central states (CDMX, Tlaxcala, Morelos, …) so they stay easy to click.
 */

/** Central-region inset: zoom into the Valley of Mexico area. */
const INSET_FOCUS = { x: 470, y: 330 };
const INSET_SMALL_STATES = new Set(["CDMX", "Estado de México", "Tlaxcala", "Morelos", "Puebla", "Hidalgo", "Querétaro", "Guanajuato", "Aguascalientes"]);

function shade(count: number, max: number, dark: boolean): string {
  if (count <= 0) return dark ? "#262a33" : "#eceef1";
  const t = max > 0 ? count / max : 0;
  const stops: Array<[number, string, string]> = [
    [0.0, dark ? "#3a3f4b" : "#e3e6ea", dark ? "#4a4033" : "#f3e2c7"],
    [0.5, dark ? "#8a6d1f" : "#eab308", dark ? "#a8541c" : "#ea8a3c"],
    [1.0, "#dc2626", "#dc2626"],
  ];
  let lo = stops[0];
  let hi = stops[stops.length - 1];
  for (let i = 0; i < stops.length - 1; i++) {
    if (t >= stops[i][0] && t <= stops[i + 1][0]) {
      lo = stops[i];
      hi = stops[i + 1];
      break;
    }
  }
  const span = hi[0] - lo[0] || 1;
  const f = (t - lo[0]) / span;
  const mix = (a: string, b: string) => {
    const pa = parseInt(a.slice(1), 16);
    const pb = parseInt(b.slice(1), 16);
    const r = Math.round(((pa >> 16) & 255) + (((pb >> 16) & 255) - ((pa >> 16) & 255)) * f);
    const g = Math.round(((pa >> 8) & 255) + (((pb >> 8) & 255) - ((pa >> 8) & 255)) * f);
    const bl = Math.round((pa & 255) + ((pb & 255) - (pa & 255)) * f);
    return `rgb(${r},${g},${bl})`;
  };
  return mix(lo[1], hi[1]);
}

export function MexicoMap({ byState }: { byState: RankedItem[] }) {
  const { dict } = useLang();
  const router = useRouter();
  const [dark, setDark] = useState(false);
  const [hover, setHover] = useState<string | null>(null);

  useEffect(() => {
    const el = document.documentElement;
    setDark(el.classList.contains("dark"));
    const mo = new MutationObserver(() => setDark(el.classList.contains("dark")));
    mo.observe(el, { attributes: true, attributeFilter: ["class"] });
    return () => mo.disconnect();
  }, []);

  const counts = new Map(byState.map((s) => [s.name, s]));
  const max = Math.max(0, ...byState.map((s) => s.count));
  const hovered = hover ? counts.get(hover) : null;

  const renderState = (loc: (typeof MEXICO_LOCATIONS)[number], keyPrefix: string) => {
    const canonical = mapVectorNameToState(loc.name);
    const item = counts.get(canonical);
    const count = item?.count ?? 0;
    const pct = item?.pct ?? 0;
    const active = hover === canonical;
    return (
      <path
        key={keyPrefix + loc.id}
        d={loc.path}
        fill={shade(count, max, dark)}
        stroke={active ? (dark ? "#f5f5f4" : "#1a1a1a") : dark ? "#16181d" : "#ffffff"}
        strokeWidth={active ? 1.6 : 0.7}
        className="cursor-pointer transition-[fill] duration-150"
        onMouseEnter={() => setHover(canonical)}
        onMouseLeave={() => setHover(null)}
        onClick={() => router.push(`/?state=${encodeURIComponent(canonical)}`)}
      >
        <title>{`${canonical}: ${count} (${pct}%)`}</title>
      </path>
    );
  };

  return (
    <div className="relative">
      <svg viewBox={MEXICO_VIEWBOX} className="w-full max-w-3xl" role="img" aria-label="Choropleth map of Mexico by article count">
        {MEXICO_LOCATIONS.map((loc) => renderState(loc, ""))}
      </svg>

      {/* inset magnifying the small central states */}
      <svg
        viewBox={`${INSET_FOCUS.x - 60} ${INSET_FOCUS.y - 45} 120 90`}
        className="absolute bottom-8 right-2 w-28 rounded-md border border-neutral-300 bg-paper/95 shadow-sm dark:border-neutral-700 dark:bg-charcoal/95 sm:w-32"
        aria-hidden
      >
        {MEXICO_LOCATIONS.filter((l) => INSET_SMALL_STATES.has(mapVectorNameToState(l.name))).map((loc) => renderState(loc, "in-"))}
      </svg>

      {/* legend */}
      <div className="absolute bottom-2 right-2 flex items-center gap-2 rounded-md border border-neutral-200 bg-paper/90 px-2 py-1 text-[10px] text-neutral-500 dark:border-neutral-700 dark:bg-charcoal/90 dark:text-neutral-400">
        <span>0</span>
        <span
          className="h-2 w-24 rounded-sm"
          style={{
            background: `linear-gradient(to right, ${shade(0, 1, dark)}, ${shade(0.5, 1, dark)}, ${shade(1, 1, dark)})`,
          }}
        />
        <span>{max}</span>
      </div>

      {hovered && (
        <div className="pointer-events-none absolute left-2 top-2 rounded-md border border-neutral-200 bg-paper px-3 py-2 text-xs shadow-sm dark:border-neutral-700 dark:bg-charcoal">
          <p className="font-semibold">{hovered.name === "National / Federal" ? dict.analytics.national : hovered.name}</p>
          <p className="text-neutral-500 dark:text-neutral-400">
            {hovered.count} · {hovered.pct}%
          </p>
        </div>
      )}
      <p className="mt-1 text-[11px] text-neutral-400">{dict.analytics.mapHint}</p>
    </div>
  );
}
