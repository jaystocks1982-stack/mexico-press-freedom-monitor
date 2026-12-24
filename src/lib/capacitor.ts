/**
 * Capacitor (native Android app) helpers — pure where possible so they are
 * unit-tested (scripts/capacitor.test.ts). Everything no-ops on the web.
 */

interface CapacitorLike {
  isNativePlatform?: () => boolean;
  getPlatform?: () => string;
}

declare global {
  interface Window {
    Capacitor?: CapacitorLike;
  }
}

/** True when the site is running inside the native Capacitor app. Pure-ish. */
export function isNativeCapacitor(win: Pick<Window, "Capacitor"> | undefined = typeof window !== "undefined" ? window : undefined): boolean {
  try {
    return !!win?.Capacitor?.isNativePlatform?.();
  } catch {
    return false;
  }
}

/** The Admin area is hidden inside the native app. */
export function shouldHideAdmin(win?: Pick<Window, "Capacitor">): boolean {
  return isNativeCapacitor(win);
}

/** URL hostnames the in-app WebView is allowed to navigate to. */
export const ALLOWED_NAV_HOSTS = ["mexicopressmonitor.org", "www.mexicopressmonitor.org"];

/** External (non-allowed) http(s) links must open in the system browser. Pure. */
export function shouldOpenExternally(url: string, allowedHosts: string[] = ALLOWED_NAV_HOSTS): boolean {
  try {
    const u = new URL(url, "https://www.mexicopressmonitor.org");
    if (u.protocol !== "http:" && u.protocol !== "https:") return false; // mailto:, tel:, … handle natively
    const host = u.hostname.toLowerCase();
    return !allowedHosts.some((h) => host === h || host.endsWith(`.${h}`));
  } catch {
    return false;
  }
}

/** Decode a VAPID public key (base64url) into a Uint8Array for pushManager. */
export function urlBase64ToUint8Array(b64: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (b64.length % 4)) % 4);
  const base64 = (b64 + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}
