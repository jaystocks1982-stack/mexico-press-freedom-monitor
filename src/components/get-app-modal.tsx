"use client";

import { useEffect } from "react";
import { Download, Smartphone, X } from "lucide-react";

const APK_DOWNLOAD_URL =
  "https://github.com/jaystocks1982-stack/mexico-press-freedom-monitor/releases/download/android-v1.0.0/mpfm-android-v1.0.apk";

interface GetAppModalProps {
  open: boolean;
  onClose: () => void;
  lang: "en" | "es";
}

export function GetAppModal({ open, onClose, lang }: GetAppModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const isEs = lang === "es";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="get-app-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-xl border border-neutral-200 bg-paper p-6 shadow-xl dark:border-neutral-800 dark:bg-charcoal"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-accent/10 text-accent">
              <Smartphone size={18} />
            </div>
            <div>
              <h2
                id="get-app-title"
                className="font-serif text-xl font-bold leading-tight text-ink dark:text-neutral-100"
              >
                {isEs ? "Descarga la app para Android" : "Get the Android app"}
              </h2>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                {isEs ? "Instalación directa (APK)" : "Direct install (APK)"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isEs ? "Cerrar" : "Close"}
            className="rounded-md p-1 text-neutral-500 transition-colors hover:bg-neutral-100 hover:text-ink dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-neutral-100"
          >
            <X size={18} />
          </button>
        </div>

        <p className="mt-4 text-sm leading-relaxed text-neutral-600 dark:text-neutral-300">
          {isEs
            ? "Recibe notificaciones instantáneas de libertad de prensa en México directamente en tu teléfono Android."
            : "Get instant press-freedom alerts from Mexico directly on your Android phone."}
        </p>

        <p className="mt-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs leading-relaxed text-amber-900 dark:text-amber-200">
          {isEs
            ? "¿Estás en una computadora? Abre mexicopressmonitor.org en tu teléfono Android para descargar e instalar la app allí."
            : "On a computer? Open mexicopressmonitor.org on your Android phone to download and install the app there."}
        </p>

        <ol className="mt-3 space-y-2 rounded-lg border border-neutral-200 bg-neutral-50 p-4 text-sm text-neutral-700 dark:border-neutral-800 dark:bg-neutral-900/50 dark:text-neutral-300">
          <li className="flex gap-2.5">
            <span className="font-bold text-accent">1.</span>
            <span>
              {isEs
                ? "En tu teléfono Android, toca el botón de abajo para descargar el archivo APK."
                : "On your Android phone, tap the button below to download the APK file."}
            </span>
          </li>
          <li className="flex gap-2.5">
            <span className="font-bold text-accent">2.</span>
            <span>
              {isEs
                ? "Abre el archivo descargado desde tu navegador o notificaciones."
                : "Open the downloaded file from your browser or notifications."}
            </span>
          </li>
          <li className="flex gap-2.5">
            <span className="font-bold text-accent">3.</span>
            <span>
              {isEs
                ? 'Si Android lo pide, permite "Instalar apps desconocidas" para tu navegador.'
                : 'If prompted, allow "Install unknown apps" for your browser.'}
            </span>
          </li>
          <li className="flex gap-2.5">
            <span className="font-bold text-accent">4.</span>
            <span>
              {isEs
                ? "Instala, abre la app y acepta las notificaciones."
                : "Install, open the app, and allow notifications when asked."}
            </span>
          </li>
        </ol>

        <div className="mt-5 flex flex-col gap-2.5">
          <a
            href={APK_DOWNLOAD_URL}
            className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-md bg-accent px-4 text-sm font-semibold text-white transition-colors hover:bg-accent-deep"
          >
            <Download size={16} />
            {isEs ? "Descargar APK (Android)" : "Download APK (Android)"}
          </a>
          <p className="text-center text-xs text-neutral-500 dark:text-neutral-400">
            {isEs
              ? "¿Usas iPhone? Puedes usar el botón Alertas o «Agregar a inicio»."
              : "On iPhone? Use the Alerts button or Add to Home Screen."}
          </p>
        </div>
      </div>
    </div>
  );
}