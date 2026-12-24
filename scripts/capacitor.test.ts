/**
 * Capacitor (native app) helper tests — run with `npm test`.
 */

import {
  ALLOWED_NAV_HOSTS,
  isNativeCapacitor,
  shouldHideAdmin,
  shouldOpenExternally,
  urlBase64ToUint8Array,
} from "../src/lib/capacitor";

let pass = 0;
let fail = 0;
function check(name: string, cond: boolean) {
  if (cond) pass++;
  else fail++;
  console.log(cond ? "PASS" : "FAIL", name);
}

const nativeWin = { Capacitor: { isNativePlatform: () => true, getPlatform: () => "android" } } as unknown as Pick<Window, "Capacitor">;
const webWin = { Capacitor: { isNativePlatform: () => false, getPlatform: () => "web" } } as unknown as Pick<Window, "Capacitor">;

// isNativeCapacitor
check("native window detected", isNativeCapacitor(nativeWin) === true);
check("web window not native", isNativeCapacitor(webWin) === false);
check("undefined window not native", isNativeCapacitor(undefined) === false);
check("throwing Capacitor not native", isNativeCapacitor({ Capacitor: { isNativePlatform: () => { throw new Error("x"); } } } as unknown as Pick<Window, "Capacitor">) === false);

// shouldHideAdmin mirrors isNativeCapacitor
check("admin hidden on native", shouldHideAdmin(nativeWin) === true);
check("admin visible on web", shouldHideAdmin(webWin) === false);
check("admin visible with no window", shouldHideAdmin(undefined) === false);

// shouldOpenExternally
check("external article opens externally", shouldOpenExternally("https://www.eluniversal.com.mx/nota/1") === true);
check("subdomain of external outlet opens externally", shouldOpenExternally("https://cnn.mx/arti/1") === true);
check("own domain stays in-app", shouldOpenExternally("https://www.mexicopressmonitor.org/commentary/x") === false);
check("bare domain stays in-app", shouldOpenExternally("https://mexicopressmonitor.org/") === false);
check("relative link stays in-app", shouldOpenExternally("/admin") === false);
check("mailto not forced external", shouldOpenExternally("mailto:a@b.c") === false);
check("javascript: not external", shouldOpenExternally("javascript:void(0)") === false);
check("allowed hosts constant sane", ALLOWED_NAV_HOSTS.includes("mexicopressmonitor.org"));

// urlBase64ToUint8Array (VAPID key decoding)
const bytes = urlBase64ToUint8Array("BPpe");
check("vapid decode length", bytes.length === 3);
check("vapid decode bytes", bytes[0] === 0x04 && bytes[1] === 0xfa && bytes[2] === 0x5e);
const padded = urlBase64ToUint8Array("SGVsbG8");
check("vapid decode hello", String.fromCharCode(...padded) === "Hello");

console.log(`\n${pass} passed, ${fail} failed`);
if (fail > 0) process.exit(1);
