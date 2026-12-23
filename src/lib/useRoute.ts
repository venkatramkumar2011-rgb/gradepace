"use client";

import { useCallback, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import { parseRoute, routeToHash, type Route } from "./route";

function subscribe(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  window.addEventListener("popstate", onChange);
  return () => {
    window.removeEventListener("hashchange", onChange);
    window.removeEventListener("popstate", onChange);
  };
}

const SCREEN_ORDER: Route["screen"][] = ["home", "course", "calendar", "focus"];

/** The old screen's fade. It runs outside the main thread, so the new screen is made meanwhile. */
const LEAVE_MS = 90;
/** Long enough for that fade, and the tab bar's pill, to have set off. */
const HEAD_START_MS = 34;
/** By then every word has slid into place. */
const ENTER_MS = 1200;
let entered: number | undefined;

/** The screen being opened, while the old one is still fading. */
let heading: Route["screen"] | null = null;
let leaving: { timer: number; fade: Animation | undefined } | null = null;
const headingListeners = new Set<() => void>();
const setHeading = (next: typeof heading) => {
  if (next === heading) return;
  heading = next;
  headingListeners.forEach((l) => l());
};
const onHeading = (cb: () => void) => {
  headingListeners.add(cb);
  return () => void headingListeners.delete(cb);
};
export const useHeading = () => useSyncExternalStore(onHeading, () => heading, () => null);

const here = () => window.location.hash || "#/";

/** The current screen and a navigate function that animates between screens. */
export type Navigate = (r: Route, opts?: { replace?: boolean }) => void;

/**
 * Screens fade through: the old one goes quickly, then the new one appears with its
 * words sliding in from the side of the tab you tapped (.screen in globals.css). It's the
 * live page all along. View Transitions photograph the whole page first, which on a phone
 * means a wait after every tap, and Safari leaves the painted sea out of the photo.
 */
export function useRoute(): [Route, Navigate] {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash, () => "");
  const route = parseRoute(hash);

  const navigate = useCallback<Navigate>((r, opts) => {
    const next = routeToHash(r);
    const from = parseRoute(window.location.hash).screen;
    const go = () => {
      leaving = null;
      flushSync(() => {
        // Swiping between classes replaces the entry, so Back returns to where you came from.
        if (opts?.replace) history.replaceState(null, "", next);
        else history.pushState(null, "", next);
        setHeading(null);
        window.dispatchEvent(new HashChangeEvent("hashchange"));
        if (!opts?.replace) window.scrollTo({ top: 0 });
      });
    };
    // Another tab was tapped before this one opened: the newest tap wins.
    const fade = leaving?.fade;
    if (leaving) window.clearTimeout(leaving.timer);
    leaving = null;
    if (next === here()) {
      fade?.reverse();
      setHeading(null);
      return;
    }
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches
      || document.documentElement.hasAttribute("data-reduce-motion");
    // Only animate between screens; switching course on the dial animates the dial itself.
    if (reduce || from === r.screen) return go();
    setHeading(r.screen);
    leaving = {
      timer: window.setTimeout(() => {
        const root = document.documentElement;
        root.dataset.nav = SCREEN_ORDER.indexOf(r.screen) >= SCREEN_ORDER.indexOf(from) ? "forward" : "back";
        window.clearTimeout(entered);
        entered = window.setTimeout(() => delete root.dataset.nav, ENTER_MS);
        go();
      }, HEAD_START_MS),
      fade: fade ?? document.querySelector("main.screen")?.animate({ opacity: [1, 0] }, { duration: LEAVE_MS, easing: "ease-out", fill: "forwards" }),
    };
  }, []);

  return [route, navigate];
}
