import { useSyncExternalStore } from "react";

/**
 * Whether there's really no connection. Safari sometimes says "offline" when it isn't,
 * so its word is only taken once a tiny request to our own site fails too.
 */
let offline = false;
let again: number | undefined;
const listeners = new Set<() => void>();

function set(next: boolean) {
  if (next === offline) return;
  offline = next;
  listeners.forEach((l) => l());
}

export async function checkOnline(): Promise<boolean> {
  window.clearTimeout(again);
  let up = navigator.onLine;
  if (!up) {
    // HEAD goes past the service worker, which would answer from its own copies.
    up = await fetch("/sw.js", { method: "HEAD", cache: "no-store", signal: AbortSignal.timeout(5000) }).then(() => true, () => false);
    if (listeners.size) again = window.setTimeout(checkOnline, 20_000);
  }
  set(!up);
  return up;
}

function subscribe(cb: () => void) {
  if (!listeners.size) {
    window.addEventListener("online", checkOnline);
    window.addEventListener("offline", checkOnline);
  }
  listeners.add(cb);
  void checkOnline();
  return () => {
    listeners.delete(cb);
    if (listeners.size) return;
    window.clearTimeout(again);
    window.removeEventListener("online", checkOnline);
    window.removeEventListener("offline", checkOnline);
  };
}

export const useOffline = () => useSyncExternalStore(subscribe, () => offline, () => false);
