"use client";

import { Moon, Sun, Sunset } from "lucide-react";
import { useEffect, useSyncExternalStore } from "react";
import { applyThemePreference, isDark, readThemePreference, skyTime, type ThemePreference } from "@/lib/theme";
import { tapThrough } from "@/lib/tapThrough";
import { IconButton } from "./ui";

const NEXT: Record<ThemePreference, ThemePreference> = {
  time: "light",
  light: "dark",
  dark: "time",
};

const LABEL: Record<ThemePreference, string> = {
  time: "Theme: follows the time of day (tap for light)",
  light: "Theme: light (tap for dark)",
  dark: "Theme: dark (tap to follow the time of day)",
};

const CHANGE_EVENT = "gradepace-theme-change";

function subscribe(onChange: () => void) {
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

/** The saved theme choice, kept in sync everywhere it's shown. */
export function useThemePreference(): ThemePreference {
  return useSyncExternalStore(subscribe, readThemePreference, () => "time" as const);
}

/** In "time of day", moves the sky on as the day goes: checked every minute and whenever you come back. Renders nothing. */
export function SkyClock() {
  const pref = useThemePreference();
  useEffect(() => {
    if (pref !== "time") return;
    const tick = () => {
      const root = document.documentElement;
      if (document.hidden || root.dataset.sky === skyTime(new Date())) return;
      setThemePreference("time");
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

const resolved = (pref: ThemePreference) => (isDark(pref) ? "dark" : "light");

/** The latest pick, which the page may still be a frame or two behind. */
let wanted: ThemePreference | null = null;
let run = 0;

export const latestThemePick = () => wanted ?? readThemePreference();

/**
 * Saves the theme and morphs the whole page into it: the new theme grows out of
 * `origin` (the control that was tapped) as a soft-edged circle. Falls back to an
 * instant switch without View Transitions or with reduced motion.
 */
export function setThemePreference(pref: ThemePreference, origin?: { x: number; y: number }) {
  const id = ++run;
  wanted = pref;
  const apply = () => {
    // The browser runs this a moment later; if another theme was tapped since, that one wins.
    applyThemePreference(wanted ?? pref);
    if (id === run) wanted = null;
    window.dispatchEvent(new Event(CHANGE_EVENT));
  };
  const root = document.documentElement;
  const before = root.dataset.theme ?? resolved(readThemePreference());
  const changes = resolved(pref) !== before;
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

/** Cycles time of day → light → dark. */
export function ThemeToggle() {
  const pref = useThemePreference();

  const current = pref;
  const Icon = current === "dark" ? Moon : current === "light" ? Sun : Sunset;

  return (
    <IconButton
      label={LABEL[current]}
      className="size-9 text-ink-soft"
      onClick={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        setThemePreference(NEXT[current], { x: r.left + r.width / 2, y: r.top + r.height / 2 });
      }}
    >
      <Icon className="size-[18px]" />
    </IconButton>
  );
}
