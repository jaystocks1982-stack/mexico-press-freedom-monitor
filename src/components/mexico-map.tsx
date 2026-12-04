"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

import type { RankedItem } from "@/lib/analytics";
import { useLang } from "./providers";

/**
 * Self-contained SVG tile-grid map of Mexico's 32 federal entities.
 * Each state is one rounded tile positioned on an approximate geographic
 * grid; tiles are shaded on a color scale by article count. Hover shows a
 * tooltip; click navigates to /?state=<name>.
 */

// [col, row] on a 12x6 grid, approximating Mexico's geography
const TILES: Record<string, [number, number]> = {
  "Baja California": [1, 0],
  "Sonora": [2, 0],
  "Chihuahua": [3, 0],
  "Coahuila": [4, 0],
  "Nuevo León": [5, 0],
  "Tamaulipas": [6, 0],
  "Baja California Sur": [0, 1],
  "Durango": [3, 1],
  "Zacatecas": [4, 1],
  "San Luis Potosí": [5, 1],
  "Nayarit": [2, 2],
  "Jalisco": [3, 2],
  "Aguascalientes": [4, 2],
  "Guanajuato": [5, 2],
  "Querétaro": [6, 2],
  "Hidalgo": [7, 2],
  "Veracruz": [8, 2],
  "Colima": [3, 3],
  "Michoacán": [4, 3],
  "Estado de México": [5, 3],
  "CDMX": [6, 3],
  "Tlaxcala": [7, 3],
  "Puebla": [8, 3],
  "Tabasco": [9, 3],
  "Guerrero": [5, 4],
  "Morelos": [6, 4],
  "Oaxaca": [7, 4],
  "Chiapas": [8, 4],
  "Yucatán": [10, 4],
  "Campeche": [9, 5],
  "Quintana Roo": [11, 4],
};

const TILE = 36;
const GAP = 5;
const COLS = 12;
const ROWS = 6;

function shade(count: number, max: number, dark: boolean): string {
  if (count <= 0) return dark ? "#262a33" : "#eceef1";
  const t = max > 0 ? count / max : 0;
  // gray → amber → red scale
  const stops: Array<[number, string, string]> = [
    [0.0, dark ? "#3a3f4b" : "#e3e6ea", dark ? "#4a4033" : "#f3e2c7"],
    [0.5, dark ? "#8a6d1f" : "#eab308", dark ? "#a8541c" : "#ea8a3c"],
    [1.0, dark ? "#dc2626" : "#b91c1c", dark ? "#dc2626" : "#b91c1c"],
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
  const { lang, dict } = useLang();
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

  return (
    <div className="relative">
      <svg
        viewBox={`0 0 ${COLS * (TILE + GAP)} ${ROWS * (TILE + GAP)}`}
        className="w-full max-w-2xl"
        role="img"
        aria-label="Map of Mexico by article count"
      >
        {Object.entries(TILES).map(([name, [c, r]]) => {
          const item = counts.get(name);
          const count = item?.count ?? 0;
          const pct = item?.pct ?? 0;
          return (
            <g
              key={name}
              onMouseEnter={() => setHover(name)}
              onMouseLeave={() => setHover(null)}
              onClick={() => router.push(`/?state=${encodeURIComponent(name)}`)}
              className="cursor-pointer"
            >
              <rect
                x={c * (TILE + GAP)}
                y={r * (TILE + GAP)}
                width={TILE}
                height={TILE}
                rx={7}
                fill={shade(count, max, dark)}
                stroke={hover === name ? "#1a1a1a" : dark ? "#16181d" : "#ffffff"}
                strokeWidth={hover === name ? 2 : 1}
              >
                <title>{`${name}: ${count} (${pct}%)`}</title>
              </rect>
              <text
                x={c * (TILE + GAP) + TILE / 2}
                y={r * (TILE + GAP) + TILE / 2 + 3.5}
                textAnchor="middle"
                fontSize={9.5}
                fontWeight={700}
                fill={count > max * 0.45 ? "#ffffff" : dark ? "#c8cdd6" : "#4b5563"}
                pointerEvents="none"
              >
                {abbr(name)}
              </text>
            </g>
          );
        })}
      </svg>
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

const ABBR: Record<string, string> = {
  "Baja California": "BC",
  "Baja California Sur": "BCS",
  "Sonora": "SON",
  "Chihuahua": "CHIH",
  "Coahuila": "COAH",
  "Nuevo León": "NL",
  "Tamaulipas": "TAM",
  "Durango": "DGO",
  "Zacatecas": "ZAC",
  "San Luis Potosí": "SLP",
  "Nayarit": "NAY",
  "Jalisco": "JAL",
  "Aguascalientes": "AGS",
  "Guanajuato": "GTO",
  "Querétaro": "QRO",
  "Hidalgo": "HGO",
  "Veracruz": "VER",
  "Colima": "COL",
  "Michoacán": "MICH",
  "Estado de México": "EDOMEX",
  "CDMX": "CDMX",
  "Tlaxcala": "TLAX",
  "Puebla": "PUE",
  "Tabasco": "TAB",
  "Guerrero": "GRO",
  "Morelos": "MOR",
  "Oaxaca": "OAX",
  "Chiapas": "CHIS",
  "Yucatán": "YUC",
  "Campeche": "CAMP",
  "Quintana Roo": "QROO",
};

function abbr(name: string): string {
  return ABBR[name] ?? name.slice(0, 4).toUpperCase();
}
