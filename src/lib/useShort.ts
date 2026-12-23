"use client";

import { useSyncExternalStore } from "react";
import { SHORT } from "./screen";

let seen = { w: 0, h: 0 };

/** The window's height when it's wide but short, or null. Small changes are ignored: that's just a browser's toolbar. */
function read(): number | null {
  const [w, h] = [window.innerWidth, window.innerHeight];
  if (w !== seen.w || Math.abs(h - seen.h) > 90) seen = { w, h };
  return window.matchMedia(SHORT).matches ? seen.h : null;
}

const watch = (cb: () => void) => {
  // Unfolding an iPhone Duo sends "resize" before the question has its new answer.
  const short = window.matchMedia(SHORT);
  window.addEventListener("resize", cb);
  short.addEventListener("change", cb);
  return () => {
    window.removeEventListener("resize", cb);
    short.removeEventListener("change", cb);
  };
};

/**
 * How tall the screen is when it's too short to stack things: a phone on its side, or an
 * unfolded iPhone Duo. Null on every other screen. In CSS, that's the `short:` variant.
 */
export const useShort = () => useSyncExternalStore(watch, read, () => null);
