"use client";

import { useRef, type ReactNode } from "react";
import { Download } from "lucide-react";

import { useLang } from "./providers";
import { captureCardPng, downloadDataUrl } from "@/lib/chart-export";

/**
 * Editorial chart card: hairline border, serif title, uppercase micro-label
 * header row with local controls and a per-card PNG download button. The
 * footer credit line stays visible (and is included in PNG captures).
 */
export function ChartCard({
  title,
  label,
  controls,
  children,
  footer,
  pngName,
  minHeight,
  cardRef,
}: {
  title: string;
  label?: string;
  controls?: ReactNode;
  children: ReactNode;
  footer: string;
  pngName: string;
  minHeight?: string;
  cardRef?: (el: HTMLElement | null) => void;
}) {
  const { dict } = useLang();
  const ref = useRef<HTMLElement>(null);

  const onPng = async () => {
    if (!ref.current) return;
    const dataUrl = await captureCardPng(ref.current);
    downloadDataUrl(dataUrl, pngName);
  };

  return (
    <section
      ref={(el) => {
        ref.current = el;
        cardRef?.(el);
      }}
      className="hairline overflow-hidden rounded-lg bg-paper dark:bg-charcoal"
    >
      <header className="flex flex-wrap items-center gap-2 border-b border-neutral-100 px-5 py-3 dark:border-neutral-800">
        <div className="min-w-0">
          {label && (
            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-neutral-400 dark:text-neutral-500">
              {label}
            </p>
          )}
          <h2 className="truncate font-serif text-lg font-semibold leading-tight">{title}</h2>
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-2" data-export-hide>
          {controls}
          <button
            type="button"
            onClick={onPng}
            className="btn !px-2 !py-1 text-[11px]"
            title={dict.analytics.downloadPng}
          >
            <Download size={12} /> {dict.analytics.downloadPng}
          </button>
        </div>
      </header>
      <div className="p-5" style={minHeight ? { minHeight } : undefined}>
        {children}
      </div>
      <footer className="border-t border-neutral-100 px-5 py-2 text-[10px] tabular-nums text-neutral-400 dark:border-neutral-800 dark:text-neutral-500">
        {footer}
      </footer>
    </section>
  );
}
