"use client";

import { useEffect } from "react";
import { nativePlugin } from "@/lib/native";
import { THEME_COLORS, type SkyTime } from "@/lib/theme";

/**
 * In the phone apps, keeps the clock and battery readable: light on GradePace's dark
 * theme, dark on its light one, even when the phone itself is set the other way.
 */
export function PhoneBars() {
  useEffect(() => {
    const android = nativePlugin<{ set(o: { dark: boolean; color: string }): Promise<void> }>("AppBars");
    const bars = nativePlugin<{ setStyle(o: { style: "DARK" | "LIGHT" }): Promise<void> }>("SystemBars");
    if (!android && !bars) return;
    const root = document.documentElement;
    const apply = () => {
      const dark = root.dataset.theme === "dark";
      const done = android
        ? android.set({ dark, color: THEME_COLORS[(root.dataset.sky as SkyTime | undefined) ?? "day"] })
        : bars?.setStyle({ style: dark ? "DARK" : "LIGHT" });
      // An older copy of the app may not have this; the bars just stay as they were.
      done?.catch(() => {});
    };
    apply();
    const watch = new MutationObserver(apply);
    watch.observe(root, { attributes: true, attributeFilter: ["data-theme", "data-sky"] });
    return () => watch.disconnect();
  }, []);
  return null;
}
