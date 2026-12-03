"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { useLang } from "./providers";
import { isValidEmail } from "@/lib/utils";
import type { Lang } from "@/lib/types";

export function SubscribeModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { lang, dict } = useLang();
  const [email, setEmail] = useState("");
  const [alertLang, setAlertLang] = useState<Lang | "both">(lang);
  const [status, setStatus] = useState<"idle" | "saving" | "done" | "error">("idle");
  const [serverError, setServerError] = useState<string | null>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  // Escape key closes the modal
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  // Lock body scroll while the modal is open
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  if (!open || !mounted) return null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    setEmail(cleanEmail);
    setServerError(null);
    if (!isValidEmail(cleanEmail)) {
      setStatus("error");
      return;
    }
    setStatus("saving");
    try {
      const res = await fetch("/api/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: cleanEmail, language: alertLang }),
      });
      if (res.ok) {
        setStatus("done");
        return;
      }
      // surface the server's actual error message when available
      const data = await res.json().catch(() => null);
      setServerError(
        data && typeof data.error === "string" && data.error !== "Invalid email"
          ? data.error
          : null
      );
      setStatus("error");
    } catch {
      setStatus("error");
    }
  };

  // Rendered through a portal at <body> so the sticky header can never clip it.
  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-black/60 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={dict.modal.title}
      onClick={onClose} // click on the dark backdrop closes
    >
      <div
        className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-lg border border-neutral-200 bg-paper p-6 shadow-xl dark:border-neutral-700 dark:bg-charcoal"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-start justify-between gap-4">
          <h2 className="font-serif text-xl font-semibold">{dict.modal.title}</h2>
          <button
            type="button"
            onClick={onClose}
            className="btn !px-2"
            aria-label={dict.modal.close}
            title={dict.modal.close}
          >
            <X size={16} />
          </button>
        </div>

        {status === "done" ? (
          <div className="space-y-4">
            <p className="text-sm text-neutral-600 dark:text-neutral-300">{dict.modal.success}</p>
            <button type="button" onClick={onClose} className="btn w-full">
              {dict.modal.close}
            </button>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            <p className="text-sm text-neutral-600 dark:text-neutral-300">{dict.modal.body}</p>
            <div>
              <label className="label" htmlFor="sub-email">{dict.adminEmail}</label>
              <input
                id="sub-email"
                type="email"
                className="input"
                placeholder={dict.modal.emailPlaceholder}
                value={email}
                onChange={(e) => { setEmail(e.target.value); setStatus("idle"); }}
                required
                autoFocus
              />
              {status === "error" && (
                <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                  {serverError ?? dict.modal.error}
                </p>
              )}
            </div>
            <div>
              <label className="label" htmlFor="sub-lang">{dict.modal.languageChoice}</label>
              <select
                id="sub-lang"
                className="input"
                value={alertLang}
                onChange={(e) => setAlertLang(e.target.value as Lang | "both")}
              >
                <option value="es">Español</option>
                <option value="en">English</option>
                <option value="both">Español + English</option>
              </select>
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={onClose} className="btn flex-1">
                {dict.cancel}
              </button>
              <button type="submit" className="btn btn-primary flex-1" disabled={status === "saving"}>
                {status === "saving" ? dict.loading : dict.modal.submit}
              </button>
            </div>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">{dict.modal.note}</p>
          </form>
        )}
      </div>
    </div>,
    document.body
  );
}
