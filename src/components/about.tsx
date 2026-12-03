"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { useLang } from "./providers";

const AboutContext = createContext<{ openAbout: () => void } | null>(null);

export function useAbout(): { openAbout: () => void } {
  const ctx = useContext(AboutContext);
  if (!ctx) throw new Error("useAbout must be used inside AboutProvider");
  return ctx;
}

export function AboutProvider({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const openAbout = useCallback(() => setOpen(true), []);
  const close = useCallback(() => setOpen(false), []);

  return (
    <AboutContext.Provider value={{ openAbout }}>
      {children}
      <AboutModal open={open} onClose={close} />
    </AboutContext.Provider>
  );
}

function AboutModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { dict } = useLang();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  if (!open || !mounted) return null;

  const a = dict.about;

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-black/60 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={a.title}
      onClick={onClose}
    >
      <div
        className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-lg border border-neutral-200 bg-paper p-6 shadow-xl dark:border-neutral-700 dark:bg-charcoal sm:p-8"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-start justify-between gap-4">
          <h2 className="font-serif text-2xl font-semibold leading-tight">{a.title}</h2>
          <button
            type="button"
            onClick={onClose}
            className="btn !px-2"
            aria-label={a.close}
            title={a.close}
          >
            <X size={16} />
          </button>
        </div>

        <div className="space-y-5 text-sm leading-relaxed text-neutral-700 dark:text-neutral-300">
          <section>
            <h3 className="mb-1 text-xs font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
              {a.creatorLabel}
            </h3>
            <p>
              <strong>{a.creator}</strong>
            </p>
            <p className="mt-1 text-xs italic text-neutral-500 dark:text-neutral-400">
              {a.creatorNote}
            </p>
          </section>
          <section className="hairline-t pt-4">
            <h3 className="mb-1 text-xs font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
              {a.purposeLabel}
            </h3>
            <p>{a.purpose}</p>
          </section>
          <section className="hairline-t pt-4">
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
              {a.disclaimerLabel}
            </h3>
            <ul className="list-disc space-y-2 pl-5">
              {a.disclaimer.map((d, i) => (
                <li key={i}>{d}</li>
              ))}
            </ul>
          </section>
          <section className="hairline-t pt-4">
            <p className="text-xs text-neutral-500 dark:text-neutral-400">{a.copyright}</p>
          </section>
          <div className="hairline-t pt-4">
            <button type="button" onClick={onClose} className="btn">
              {a.close}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
