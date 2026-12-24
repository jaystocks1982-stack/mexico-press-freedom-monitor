import type { CapacitorConfig } from "@capacitor/cli";

/**
 * Mexico Press Freedom Monitor — Android app config.
 * The web app is served live from production; the WebView only navigates
 * within our own domain — external article links open in the system
 * browser / Custom Tabs (handled by @capacitor/browser in the web app).
 */
const config: CapacitorConfig = {
  appId: "org.mexicopressmonitor.app",
  appName: "Mexico Press Freedom Monitor",
  webDir: "public",
  server: {
    url: "https://www.mexicopressmonitor.org",
    androidScheme: "https",
    allowNavigation: ["mexicopressmonitor.org", "*.mexicopressmonitor.org"],
  },
  android: {
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1200,
      launchAutoHide: true,
      backgroundColor: "#f8f7f4",
      androidSplashResourceName: "splash",
      showSpinner: false,
    },
    StatusBar: {
      style: "LIGHT",
      backgroundColor: "#f8f7f4",
      overlaysWebView: false,
    },
    PushNotifications: {
      presentationOptions: ["badge", "sound", "alert"],
    },
  },
};

export default config;
