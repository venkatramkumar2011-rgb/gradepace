import type { CapacitorConfig } from "@capacitor/cli";

/**
 * The iPhone and Android apps. GradePace has server routes (accounts, Canvas,
 * class codes, study rooms), so the app loads the live site instead of a static
 * export; the service worker keeps it working offline after the first open.
 * `native-shell/` is only what shows if the very first launch has no connection.
 * See docs/NATIVE_APP.md.
 */
const config: CapacitorConfig = {
  appId: "com.gradepace.app",
  appName: "GradePace",
  webDir: "native-shell",
  server: {
    url: "https://gradepace-xi.vercel.app",
    cleartext: false,
  },
  ios: { contentInset: "never" },
  android: { allowMixedContent: false },
};

export default config;
