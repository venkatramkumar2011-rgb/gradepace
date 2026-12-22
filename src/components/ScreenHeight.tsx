"use client";

import { useEffect } from "react";
import { openedFromIcon } from "@/lib/screen";

/** Keeps `--app-height` as tall as the real screen when GradePace is opened from its icon. */
export function ScreenHeight() {
  useEffect(() => {
    if (!openedFromIcon()) return;
    const root = document.documentElement;
    // An unseen sheet pinned to every edge. Outside the body, so "Larger text" can't stretch it.
    const sheet = document.createElement("div");
    sheet.style.cssText = "position:fixed;inset:0;visibility:hidden;pointer-events:none";
    root.append(sheet);
    const watch = new ResizeObserver(() => {
      const height = sheet.getBoundingClientRect().height;
      if (height) root.style.setProperty("--app-height", `${height}px`);
    });
    watch.observe(sheet);
    return () => {
      watch.disconnect();
      sheet.remove();
    };
  }, []);
  return null;
}
