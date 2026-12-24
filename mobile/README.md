# Mexico Press Freedom Monitor — Android app (Capacitor)

Native Android wrapper around the live production site
`https://www.mexicopressmonitor.org` — one codebase, installable `.apk`
(sideload) and `.aab` (Google Play).

## Prerequisites

- Node.js 20+, Java 17 (Android Studio), Android SDK (platform 34+)
- `npm install` inside `mobile/`
- `npx cap add android` (once) to generate `mobile/android/`

## Build

```bash
cd mobile
npm install
npx cap add android        # first time only
npx cap sync android       # copy web assets / config into android/
npx cap open android       # open in Android Studio
```

In Android Studio:
- **Debug APK (sideload):** Build → Build Bundle(s)/APK(s) → Build APK(s) →
  `mobile/android/app/build/outputs/apk/debug/app-debug.apk`
- **Signed release APK:** Build → Generate Signed Bundle / APK → choose APK
- **Play Store `.aab`:** Build → Generate Signed Bundle / APK → choose
  **Android App Bundle** → `app-release.aab`

## App icon & splash (MPFM logo)

The MPFM mark (bold black `MPFM` + red bar on `#f8f7f4`) is generated from the
repo root so it always matches the site:

```bash
npm run generate:app-icon   # writes mobile/resources/icon.png (1024×1024) + splash.png (2732×2732)
cd mobile && npx @capacitor/assets generate --android
```

This regenerates the adaptive-icon set (foreground with safe-zone padding,
background `#f8f7f4`) and the splash drawables. To tweak the design, edit
`scripts/generate-app-icon.mjs` at the repo root and re-run both commands.

## Native push notifications (FCM) — one-time Firebase setup

1. Create a Firebase project, add an **Android app** with package name
   `org.mexicopressmonitor.app`.
2. Download **`google-services.json`** and place it at
   `mobile/android/app/google-services.json`.
3. In `mobile/android/app/build.gradle`, ensure the Google services plugin
   is applied (`com.google.gms.google-services` in the root `build.gradle`
   classpath + `apply plugin` in app module — Capacitor's Firebase templates
   include this; if missing, add it).
4. The web app (when running inside Capacitor) registers the device token
   via `POST /api/push/register-device` (stored in `device_push_tokens`).
   Sending native FCM messages additionally requires a server-side sender
   (Firebase Admin SDK) keyed off that table.

Without `google-services.json`, the app builds and runs fine — only native
push delivery is disabled (Web Push still works in browsers).

## Web-app wiring (already in the Next.js app)

- `src/lib/capacitor.ts` — `isNativeCapacitor()` / `shouldHideAdmin()` /
  `shouldOpenExternally()` helpers (unit-tested in `scripts/capacitor.test.ts`).
- `src/components/capacitor-bridge.tsx` — mounted in the root layout; no-ops on
  the web. On native it: opens external links via `@capacitor/browser`,
  handles the Android back button (in-app history first, exits on `/`),
  syncs the status bar with light/dark mode, and registers the FCM token via
  `POST /api/push/register-device`.
- `src/components/header.tsx` + `src/components/admin/native-admin-guard.tsx`
  — the **Admin** link is hidden and `/admin` redirects to `/` inside the app.
- `src/app/layout.tsx` — `viewportFit: "cover"`; `globals.css` adds
  `.safe-top/.safe-bottom/.safe-x` utilities using `env(safe-area-inset-*)`.
- Responsive: the Lead Hero and 2×2 grid switch to 2 columns at `md` (768px+),
  so 7–8" foldables unfolded get the tablet editorial layout automatically.
