"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { useEffect, useSyncExternalStore } from "react";
import { applyThemePreference, readThemePreference, type ThemePreference } from "@/lib/theme";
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

/** Cycles system → light → dark. */
export function ThemeToggle() {
  const pref = useSyncExternalStore(subscribe, readThemePreference, () => "system" as const);

  // While following the device, switch live when the device switches.
  useEffect(() => {
    if (pref !== "system") return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => applyThemePreference("system");
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [pref]);

  const current = pref;
  const Icon = current === "dark" ? Moon : current === "light" ? Sun : Monitor;

  return (
    <IconButton
      label={LABEL[current]}
      className="size-9 text-ink-soft"
      onClick={() => {
        const next = NEXT[current];
        applyThemePreference(next);
        window.dispatchEvent(new Event(CHANGE_EVENT));
      }}
    >
      <Icon className="size-[18px]" />
    </IconButton>
  );
}
