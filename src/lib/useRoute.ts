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
      const root = document.documentElement;
      root.classList.add("nav-vt");
      const t = doc.startViewTransition(go);
      tapThrough(t);
      const ignore = () => {};
      t.ready.then(stretchTabPill, ignore);
      t.finished.catch(ignore).finally(() => root.classList.remove("nav-vt"));
      t.updateCallbackDone.catch(ignore);
    }
    else go();
  }, []);

  return [route, navigate];
}

/**
 * The tab bar pill, during a screen change, moves like the app's other sliding
 * highlights: its front edge stretches out to the new tab and snaps on, then its
 * back edge catches up and snaps in behind it. The browser's own animation just
 * slides it, so its keyframes are swapped for those three steps.
 */
function stretchTabPill() {
  const anim = document
    .getAnimations()
    .find((a) => (a.effect as KeyframeEffect | null)?.pseudoElement === "::view-transition-group(tab-pill)");
  const effect = anim?.effect as KeyframeEffect | undefined;
  if (!effect) return;
  const frames = effect.getKeyframes();
  if (frames.length < 2) return;
  const first = frames[0];
  const last = frames[frames.length - 1];
  const px = (v: unknown) => parseFloat(String(v));
  const from = { m: new DOMMatrixReadOnly(String(first.transform)), w: px(first.width), h: px(first.height) };
  const to = { m: new DOMMatrixReadOnly(String(last.transform)), w: px(last.width), h: px(last.height) };
  if (![from.w, from.h, to.w, to.h].every(Number.isFinite)) return;
  const sideways = Math.abs(to.m.e - from.m.e) >= Math.abs(to.m.f - from.m.f);
  const span = sideways
    ? (() => {
        const x = Math.min(from.m.e, to.m.e);
        return { transform: `matrix(1, 0, 0, 1, ${x}, ${to.m.f})`, width: `${Math.max(from.m.e + from.w, to.m.e + to.w) - x}px`, height: `${to.h}px` };
      })()
    : (() => {
        const y = Math.min(from.m.f, to.m.f);
        return { transform: `matrix(1, 0, 0, 1, ${to.m.e}, ${y})`, width: `${to.w}px`, height: `${Math.max(from.m.f + from.h, to.m.f + to.h) - y}px` };
      })();
  effect.setKeyframes([
    { transform: String(first.transform), width: `${from.w}px`, height: `${from.h}px`, offset: 0, easing: "cubic-bezier(0.3, 1.45, 0.5, 1)" },
    { ...span, offset: 0.45, easing: "cubic-bezier(0.34, 1.3, 0.5, 1)" },
    { transform: String(last.transform), width: `${to.w}px`, height: `${to.h}px`, offset: 1 },
  ]);
  effect.updateTiming({ duration: 580, easing: "linear" });
}
