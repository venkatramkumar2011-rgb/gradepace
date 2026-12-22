"use client";

import { tapThrough } from "./tapThrough";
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

type ViewTransition = { ready: Promise<void>; finished: Promise<void>; updateCallbackDone: Promise<void> };
const SCREEN_ORDER: Route["screen"][] = ["home", "course", "week", "calendar", "focus"];

type ViewTransitionDoc = Document & { startViewTransition?: (cb: () => void) => ViewTransition };

/** The current screen and a navigate function that animates between screens. */
export type Navigate = (r: Route, opts?: { replace?: boolean }) => void;

export function useRoute(): [Route, Navigate] {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash, () => "");
  const route = parseRoute(hash);

  const navigate = useCallback<Navigate>((r, opts) => {
    const next = routeToHash(r);
    if (next === window.location.hash || (next === "#/" && !window.location.hash)) return;
    const go = () =>
      flushSync(() => {
        // Swiping between classes replaces the entry, so Back returns to where you came from.
        if (opts?.replace) history.replaceState(null, "", next);
        else history.pushState(null, "", next);
        window.dispatchEvent(new HashChangeEvent("hashchange"));
        if (!opts?.replace) window.scrollTo({ top: 0 });
      });
    const doc = document as ViewTransitionDoc;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches
      || document.documentElement.hasAttribute("data-reduce-motion");
    // Only animate between screens; switching course on the dial animates the dial itself.
    const sameScreen = parseRoute(window.location.hash).screen === r.screen;
    if (doc.startViewTransition && !reduce && !sameScreen) {
      // Tabs slide toward the one you tapped: later tabs come in from the right.
      const from = SCREEN_ORDER.indexOf(parseRoute(window.location.hash).screen);
      const to = SCREEN_ORDER.indexOf(r.screen);
      document.documentElement.dataset.nav = to >= from ? "forward" : "back";
      // A transition can be skipped (e.g. the window resizes mid-way); the navigation still happens.
      const t = doc.startViewTransition(go);
      tapThrough(t);
      const ignore = () => {};
      t.ready.catch(ignore);
      t.finished.catch(ignore);
      t.updateCallbackDone.catch(ignore);
    }
    else go();
  }, []);

  return [route, navigate];
}
