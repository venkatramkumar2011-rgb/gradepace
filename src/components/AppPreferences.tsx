"use client";

import { useEffect } from "react";
import { setHapticsEnabled } from "@/lib/haptics";
import { useStore } from "@/lib/store";
import { settingsOf } from "@/lib/types";

/** Applies device-wide choices from Settings: larger text, haptics, less motion and hidden grades. Renders nothing. */
export function AppPreferences() {
  const s = settingsOf(useStore().state);
  const large = Boolean(s.largeText);
  const haptics = s.haptics !== false;
  useEffect(() => {
    document.documentElement.toggleAttribute("data-large-text", large);
    return () => document.documentElement.removeAttribute("data-large-text");
  }, [large]);
  useEffect(() => setHapticsEnabled(haptics), [haptics]);
  const calm = Boolean(s.reduceMotion);
  useEffect(() => {
    document.documentElement.toggleAttribute("data-reduce-motion", calm);
    return () => document.documentElement.removeAttribute("data-reduce-motion");
  }, [calm]);
  // Hidden grades: blurred until tapped, then blurred again after a few seconds.
  const hide = Boolean(s.hideGrades);
  useEffect(() => {
    document.documentElement.toggleAttribute("data-hide-grades", hide);
    if (!hide) return () => document.documentElement.removeAttribute("data-hide-grades");
    const timers = new Set<number>();
    const reveal = (e: MouseEvent) => {
      const el = (e.target as Element | null)?.closest?.(".pv");
      if (!el || el.classList.contains("pv-shown")) return;
      e.preventDefault();
      e.stopPropagation();
      el.classList.add("pv-shown");
      const t = window.setTimeout(() => { el.classList.remove("pv-shown"); timers.delete(t); }, 6000);
      timers.add(t);
    };
    document.addEventListener("click", reveal, true);
    return () => {
      document.removeEventListener("click", reveal, true);
      timers.forEach((t) => window.clearTimeout(t));
      document.documentElement.removeAttribute("data-hide-grades");
      document.querySelectorAll(".pv-shown").forEach((el) => el.classList.remove("pv-shown"));
    };
  }, [hide]);
  return null;
}
