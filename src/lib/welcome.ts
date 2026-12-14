"use client";

import { useSyncExternalStore } from "react";

/**
 * When to show the welcome page:
 * - "first":  first visit on this device (only used when there are no accounts)
 * - "opened": someone tapped the logo inside the app to go back to it
 * - "none":   show the app
 */
export type WelcomeState = "first" | "opened" | "none";

const KEY = "gradepace:welcomed";
const EVENT = "gradepace-welcome";
let opened = false;

function subscribe(cb: () => void) {
  window.addEventListener(EVENT, cb);
  return () => window.removeEventListener(EVENT, cb);
}

function read(): WelcomeState {
  if (opened) return "opened";
  try {
    return localStorage.getItem(KEY) === "1" ? "none" : "first";
  } catch {
    return "none"; // storage blocked: skip the welcome rather than show it every time
  }
}

function emit() {
  window.dispatchEvent(new Event(EVENT));
  window.scrollTo({ top: 0 });
}

export function useWelcomeState(): WelcomeState {
  return useSyncExternalStore(subscribe, read, () => "none");
}

/** Back to the opening page (the logo inside the app). */
export function openWelcome() {
  opened = true;
  emit();
}

/** Leave the welcome page for the app (Get started). */
export function closeWelcome() {
  opened = false;
  try {
    localStorage.setItem(KEY, "1");
  } catch {}
  emit();
}
