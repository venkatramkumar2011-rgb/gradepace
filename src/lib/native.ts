/**
 * Features the iPhone and Android apps add. Both open this same site, and the app
 * shell puts what it can do on `window.Capacitor.Plugins`. In a browser, or in an
 * older copy of the app without that feature, this is null and the web version runs.
 */
type Shell = { isNativePlatform?: () => boolean; getPlatform?: () => string; Plugins?: Record<string, unknown> };

const shell = () => (globalThis as { Capacitor?: Shell }).Capacitor;

export function nativePlugin<T>(name: string): T | null {
  const cap = shell();
  return cap?.isNativePlatform?.() ? ((cap.Plugins?.[name] as T | undefined) ?? null) : null;
}

export function platform(): "ios" | "android" | "web" {
  const cap = shell();
  const p = cap?.isNativePlatform?.() ? cap.getPlatform?.() : "web";
  return p === "ios" || p === "android" ? p : "web";
}
