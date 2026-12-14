"use client";

import { useEffect } from "react";

/** Registers /sw.js in production so the installed app also opens offline. */
export function RegisterServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {
      // Not available (for example plain http on a network address); the app works without it.
    });
  }, []);
  return null;
}
