"use client";

import { useEffect, useSyncExternalStore } from "react";
import { applyThemePreference, readThemePreference, showSky, skyNow, type ThemePreference } from "@/lib/theme";
import { tapThrough } from "@/lib/tapThrough";

const CHANGE_EVENT = "gradepace-theme-change";

function subscribe(onChange: () => void) {
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

/** The saved sky, kept in sync everywhere it's shown. */
export function useThemePreference(): ThemePreference {
  return useSyncExternalStore(subscribe, readThemePreference, () => "auto" as const);
}

/** Moves the sky along with the real day: checked every minute and whenever you come back. Renders nothing. */
export function SkyClock() {
  const pref = useThemePreference();
  useEffect(() => {
    if (pref !== "auto") return;
    const tick = () => {
      if (document.hidden) return;
      const sky = skyNow("auto", new Date());
      // A new part of the day changes the page's colors too, so it spreads across the screen.
      if (document.documentElement.dataset.sky !== sky.time) setThemePreference("auto");
      else showSky(sky);
    };
    tick();
    const id = window.setInterval(tick, 60_000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [pref]);
  return null;
}

const watchTheme = (cb: () => void) => {
  const seen = new MutationObserver(cb);
  seen.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  return () => seen.disconnect();
};

/** Whether the app is dark right now, however it got there. */
export const useDark = () =>
  useSyncExternalStore(watchTheme, () => document.documentElement.dataset.theme === "dark", () => false);

/** The latest pick, which the page may still be a frame or two behind. */
let wanted: ThemePreference | null = null;
let run = 0;

export const latestThemePick = () => wanted ?? readThemePreference();

/**
 * Saves the sky and morphs the whole page into it: the new one grows out of
 * `origin` (the control that was tapped) as a circle. Falls back to an
 * instant switch without View Transitions or with reduced motion.
 */
export function setThemePreference(pref: ThemePreference, origin?: { x: number; y: number }) {
  const id = ++run;
  wanted = pref;
  const apply = () => {
    // The browser runs this a moment later; if another sky was tapped since, that one wins.
    applyThemePreference(wanted ?? pref);
    if (id === run) wanted = null;
    window.dispatchEvent(new Event(CHANGE_EVENT));
  };
  const root = document.documentElement;
  const changes = skyNow(pref, new Date()).time !== root.dataset.sky;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches || root.hasAttribute("data-reduce-motion");
  if (!changes || reduce || typeof document.startViewTransition !== "function") {
    apply();
    return;
  }
  const x = origin?.x ?? window.innerWidth / 2;
  const y = origin?.y ?? 0;
  const r = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
  root.classList.add("theme-vt");
  const vt = document.startViewTransition(apply);
  tapThrough(vt);
  vt.ready
    .then(() => {
      root.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] },
        { duration: 720, easing: "cubic-bezier(0.65, 0, 0.35, 1)", pseudoElement: "::view-transition-new(root)" },
      );
    })
    .catch(() => {});
  vt.finished.finally(() => {
    if (id === run) root.classList.remove("theme-vt");
  });
}
