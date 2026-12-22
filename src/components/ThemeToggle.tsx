"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { useEffect, useSyncExternalStore } from "react";
import { applyThemePreference, readThemePreference, type ThemePreference } from "@/lib/theme";
import { tapThrough } from "@/lib/tapThrough";
import { IconButton } from "./ui";

const NEXT: Record<ThemePreference, ThemePreference> = {
  system: "light",
  light: "dark",
  dark: "system",
};

const LABEL: Record<ThemePreference, string> = {
  system: "Theme: matches your device (tap for light)",
  light: "Theme: light (tap for dark)",
  dark: "Theme: dark (tap to match your device)",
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

/** The saved theme choice, kept in sync everywhere it's shown, and live-following the device in "system". */
export function useThemePreference(): ThemePreference {
  const pref = useSyncExternalStore(subscribe, readThemePreference, () => "system" as const);
  useEffect(() => {
    if (pref !== "system") return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => applyThemePreference("system");
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [pref]);
  return pref;
}

const resolved = (pref: ThemePreference) =>
  pref === "system"
    ? (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light")
    : pref;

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

/** Cycles system → light → dark. */
export function ThemeToggle() {
  const pref = useThemePreference();

  const current = pref;
  const Icon = current === "dark" ? Moon : current === "light" ? Sun : Monitor;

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
