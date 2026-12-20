"use client";

import { useEffect } from "react";
import { setHapticsEnabled } from "@/lib/haptics";
import { useStore } from "@/lib/store";
import { settingsOf } from "@/lib/types";

/** Applies device-wide choices from Settings: larger text and haptics. Renders nothing. */
export function AppPreferences() {
  const s = settingsOf(useStore().state);
  const large = Boolean(s.largeText);
  const haptics = s.haptics !== false;
  useEffect(() => {
    document.documentElement.toggleAttribute("data-large-text", large);
    return () => document.documentElement.removeAttribute("data-large-text");
  }, [large]);
  useEffect(() => setHapticsEnabled(haptics), [haptics]);
  return null;
}
