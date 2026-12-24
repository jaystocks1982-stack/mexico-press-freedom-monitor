"use client";

import { useEffect } from "react";

import { App } from "@capacitor/app";
import { Browser } from "@capacitor/browser";
import { PushNotifications } from "@capacitor/push-notifications";
import { StatusBar, Style } from "@capacitor/status-bar";

import { isNativeCapacitor, shouldOpenExternally } from "@/lib/capacitor";

import { useLang } from "./providers";

/**
 * Runs only inside the native Capacitor app (no-op in browsers):
 *  - external article links open in the system browser / Custom Tabs
 *  - Android back button walks in-app history first, exits only on the root
 *  - status bar color/style follows the light/dark theme toggle
 *  - registers the FCM device token via /api/push/register-device
 */
export function CapacitorBridge() {
  const { lang } = useLang();

  // External links → system browser; back button → in-app history first.
  useEffect(() => {
    if (!isNativeCapacitor()) return;

    const onClick = (e: MouseEvent) => {
      const a = (e.target as HTMLElement | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a) return;
      const href = a.getAttribute("href") ?? "";
      const external = a.target === "_blank" || shouldOpenExternally(href);
      if (external && /^https?:\/\//i.test(href)) {
        e.preventDefault();
        void Browser.open({ url: href, presentationStyle: "popover" });
      }
    };
    document.addEventListener("click", onClick, true);

    const backSub = App.addListener("backButton", () => {
      if (window.location.pathname !== "/") {
        window.history.back();
      } else {
        void App.exitApp();
      }
    });

    return () => {
      document.removeEventListener("click", onClick, true);
      backSub.then((s) => s.remove());
    };
  }, []);

  // Status bar follows the current theme (light ↔ dark).
  useEffect(() => {
    if (!isNativeCapacitor()) return;
    const apply = () => {
      const dark = document.documentElement.classList.contains("dark");
      void StatusBar.setStyle({ style: dark ? Style.Dark : Style.Light });
      void StatusBar.setBackgroundColor({ color: dark ? "#16181d" : "#faf9f6" });
      void StatusBar.setOverlaysWebView({ overlay: false });
    };
    apply();
    const mo = new MutationObserver(apply);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => mo.disconnect();
  }, []);

  // Native push: request permission + register FCM token.
  // Gated behind NEXT_PUBLIC_FCM_ENABLED so the APK does not crash on launch
  // before Firebase (google-services.json) is configured in mobile/android.
  useEffect(() => {
    if (!isNativeCapacitor()) return;
    if (process.env.NEXT_PUBLIC_FCM_ENABLED !== "true") return;
    let cancelled = false;
    const handles: Array<{ remove(): void }> = [];
    (async () => {
      try {
        const perm = await PushNotifications.requestPermissions();
        if (perm.receive !== "granted") return;
        await PushNotifications.register();
        handles.push(
          await PushNotifications.addListener("registration", (token) => {
            if (cancelled || !token.value) return;
            fetch("/api/push/register-device", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ token: token.value, platform: "android", lang }),
            }).catch(() => {});
          }),
        );
        handles.push(
          await PushNotifications.addListener("registrationError", (err) => {
            console.error("[push] registration error:", err);
          }),
        );
      } catch (e) {
        console.error("[push] native registration failed:", e);
      }
    })();
    return () => {
      cancelled = true;
      for (const h of handles) h.remove();
    };
  }, [lang]);

  return null;
}
