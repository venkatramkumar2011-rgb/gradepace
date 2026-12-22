"use client";
/**
 * Small taps you can feel on meaningful moments: picking up something on the
 * calendar, a focus session ending, the week cleared. In the iPhone or Android
 * app it uses the phone's own haptic engine (Capacitor's Haptics plugin, which
 * the app shell puts on `window.Capacitor`); in a browser it falls back to
 * `navigator.vibrate` (Android Chrome; iPhones ignore it). Off with one switch
 * in Settings.
 */

import { nativePlugin } from "./native";

export type Feel = "light" | "medium" | "success";

let enabled = true;

/** Kept in step with Settings by <AppPreferences />. */
export function setHapticsEnabled(on: boolean) {
  enabled = on;
}

type NativeHaptics = {
  impact(o: { style: "LIGHT" | "MEDIUM" | "HEAVY" }): Promise<void>;
  notification(o: { type: "SUCCESS" | "WARNING" | "ERROR" }): Promise<void>;
};

const PATTERNS: Record<Feel, number | number[]> = { light: 8, medium: 30, success: [20, 40, 20] };

export function haptic(feel: Feel = "light") {
  if (!enabled || typeof window === "undefined") return;
  const n = nativePlugin<NativeHaptics>("Haptics");
  if (n) {
    void (feel === "success" ? n.notification({ type: "SUCCESS" }) : n.impact({ style: feel === "light" ? "LIGHT" : "MEDIUM" })).catch(() => {});
    return;
  }
  navigator.vibrate?.(PATTERNS[feel]);
}
