"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { BellRing, X } from "lucide-react";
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

  // Web Push (desktop alerts) state
  const [pushState, setPushState] = useState<
    "unknown" | "enabled" | "disabled" | "blocked" | "unsupported"
  >("unknown");
  const [pushBusy, setPushBusy] = useState(false);
  const [pushError, setPushError] = useState<string | null>(null);

  useEffect(() => setMounted(true), []);

  // Detect current push subscription status when the modal opens
  useEffect(() => {
    if (!open || !mounted) return;
    if (
      !("Notification" in window) ||
      !("serviceWorker" in navigator) ||
      !("PushManager" in window)
    ) {
      setPushState("unsupported");
      return;
    }
    if (Notification.permission === "denied") {
      setPushState("blocked");
      return;
    }
    setPushState("unknown");
    navigator.serviceWorker
      .getRegistration("/")
      .then((reg) => reg?.pushManager.getSubscription())
      .then((sub) => setPushState(sub ? "enabled" : "disabled"))
      .catch(() => setPushState("disabled"));
  }, [open, mounted]);

  const urlBase64ToUint8Array = (b64: string): Uint8Array<ArrayBuffer> => {
    const padding = "=".repeat((4 - (b64.length % 4)) % 4);
    const base64 = (b64 + padding).replace(/-/g, "+").replace(/_/g, "/");
    const raw = window.atob(base64);
    const out = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
    return out;
  };

  const enablePush = async () => {
    setPushBusy(true);
    setPushError(null);
    try {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") {
        setPushState(perm === "denied" ? "blocked" : "disabled");
        return;
      }
      const reg = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;
      const key = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
      if (!key) throw new Error("NEXT_PUBLIC_VAPID_PUBLIC_KEY is not configured on the server");
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(key),
      });
      const res = await fetch("/api/push/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subscription: sub.toJSON(), lang }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        throw new Error(data?.error ?? `${res.status} ${res.statusText}`);
      }
      setPushState("enabled");
    } catch (e) {
      setPushError(e instanceof Error ? e.message : String(e));
    } finally {
      setPushBusy(false);
    }
  };

  const disablePush = async () => {
    setPushBusy(true);
    setPushError(null);
    try {
      const reg = await navigator.serviceWorker.getRegistration("/");
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        await fetch("/api/push/unsubscribe", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ endpoint: sub.endpoint }),
        });
        await sub.unsubscribe();
      }
      setPushState("disabled");
    } catch (e) {
      setPushError(e instanceof Error ? e.message : String(e));
    } finally {
      setPushBusy(false);
    }
  };

  const pushStatusLabel =
    pushState === "enabled"
      ? dict.modal.pushEnabled
      : pushState === "blocked"
        ? dict.modal.pushBlocked
        : pushState === "unsupported"
          ? dict.modal.pushUnsupported
          : dict.modal.pushDisabled;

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

        {/* Desktop push alerts */}
        <div className="mb-5 rounded-md border border-neutral-200 p-3 dark:border-neutral-700">
          <div className="flex items-center gap-2">
            <BellRing size={15} className="text-accent" />
            <h3 className="text-sm font-semibold">{dict.modal.pushTitle}</h3>
            <span
              className={
                "ml-auto rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider " +
                (pushState === "enabled"
                  ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
                  : pushState === "blocked" || pushState === "unsupported"
                    ? "bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300"
                    : "bg-neutral-100 text-neutral-500 dark:bg-neutral-800 dark:text-neutral-400")
              }
            >
              {pushStatusLabel}
            </span>
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-neutral-600 dark:text-neutral-300">
            {dict.modal.pushBody}
          </p>
          {pushState !== "unsupported" && (
            <div className="mt-2.5 flex items-center gap-2">
              <button
                type="button"
                onClick={pushState === "enabled" ? disablePush : enablePush}
                disabled={pushBusy || pushState === "blocked"}
                className={
                  pushState === "enabled"
                    ? "btn !px-3 !py-1.5 !text-xs disabled:opacity-60"
                    : "btn btn-primary !px-3 !py-1.5 !text-xs disabled:opacity-60"
                }
              >
                {pushBusy
                  ? dict.loading
                  : pushState === "enabled"
                    ? dict.modal.pushDisable
                    : dict.modal.pushEnable}
              </button>
            </div>
          )}
          {pushError && (
            <p role="alert" className="mt-1.5 text-xs text-red-600 dark:text-red-400">
              {pushError}
            </p>
          )}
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
