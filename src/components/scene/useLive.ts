"use client";

import { useLayoutEffect, useRef, useState, type RefObject } from "react";
import { currentSky } from "@/lib/theme";
import { rgb, type Weather } from "./palettes";

export interface Env extends Weather {
  w: number;
  scale: number;
  dark: boolean;
  /** The person wants less motion: one finished picture, nothing that reacts. */
  still: boolean;
  /** The opening is about to play. When false, everything should be finished from the start. */
  opening: boolean;
  host: HTMLElement;
}

/** A picture that can move. */
export interface Live {
  /** Paints a frame: `intro` runs 0 to 1 once, `time` is seconds for slow, endless motion. */
  draw(intro: number, time: number): void;
  /** Seconds the opening takes. */
  intro?: number;
  /** Frames a second once the opening is over. 0 stops there. Best a number 60 divides by: anything else is uneven, and looks like stutter. */
  fps?: number;
  /** True while something is moving fast (a ripple, a slosh): every frame gets painted. */
  busy?(): boolean;
  free?(): void;
}

/** How often calm water is painted. Every second frame: slow swell looks the same as at 60, for half the battery. */
export const CALM = 30;

export const lessMotion = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.hasAttribute("data-reduce-motion");

/**
 * Something is covering the screen, like a sheet. The water behind it holds still, so the
 * phone has everything to spare for the sheet. Returns how to take it away again.
 */
let covers = 0;
export function coverScreen(): () => void {
  covers++;
  return () => {
    covers--;
    if (covers === 0) window.dispatchEvent(new Event("gradepace:uncovered"));
  };
}

/** Pictures already opened during this visit show finished the next time. */
const opened = new Set<string>();

/**
 * Runs a scene inside `host`: builds it at the right size, plays its opening once,
 * then keeps the water moving slowly while it can be seen. It rebuilds when the
 * width or theme changes, and holds perfectly still for people who want less motion.
 * `replay`: play the opening every time this comes on screen, not just once a visit.
 * `margin`: how far off the screen it may be and still keep moving.
 */
export function useLive(host: RefObject<HTMLElement | null>, id: string, key: string, build: (env: Env) => Live | null, { replay = false, margin = "80px" } = {}) {
  const latest = useRef(build);
  useLayoutEffect(() => {
    latest.current = build;
  });
  useLayoutEffect(() => {
    const el = host.current;
    if (!el) return;
    const root = document.documentElement;
    let live: Live | null = null;
    let raf = 0;
    /** When the opening started: the first frame after everything is built, so a slow build doesn't eat the start of it. */
    let from = 0;
    let last = 0;
    let seen = true;
    let width = 0;
    let done = false;
    const memo = `${id}|${key}`;

    const frame = (now: number) => {
      raf = 0;
      if (!live || !seen || document.hidden || (covers > 0 && done)) return;
      const long = live.intro ?? 0;
      from ||= now;
      const t = done || long === 0 ? 1 : Math.min(1, (now - from) / 1000 / long);
      const gap = live.busy?.() ? 0 : 1000 / (live.fps || CALM);
      if (t < 1 || !done || now - last >= gap - 4) {
        live.draw(t, now / 1000);
        last = now;
        if (t >= 1 && !done) {
          done = true;
          opened.add(memo);
        }
      }
      if (!done || live.fps) raf = requestAnimationFrame(frame);
    };
    const go = () => {
      if (!raf && live) raf = requestAnimationFrame(frame);
    };
    const make = () => {
      width = el.clientWidth;
      if (width < 1) return;
      live?.free?.();
      const still = lessMotion();
      const sky = currentSky();
      if (still || (opened.has(memo) && !replay)) done = true;
      live = latest.current({
        w: width, scale: Math.min(2, Math.max(1, window.devicePixelRatio || 1), 2600 / width),
        dark: sky.time === "night", sky, paper: rgb(getComputedStyle(root).getPropertyValue("--paper").trim()), still, opening: !done, host: el,
      });
      if (!live) return;
      from = 0;
      live.draw(done ? 1 : 0, performance.now() / 1000);
      if (still) live.fps = 0;
      if (!done || live.fps) go();
    };
    make();

    const size = new ResizeObserver(() => {
      if (Math.abs(el.clientWidth - width) >= 1) make();
    });
    size.observe(el);
    const theme = new MutationObserver(make);
    theme.observe(root, { attributes: true, attributeFilter: ["data-theme", "data-sky", "data-sky-step", "data-reduce-motion"] });
    const view = new IntersectionObserver(([e]) => {
      seen = e.isIntersecting;
      if (seen) go();
    }, { rootMargin: margin });
    view.observe(el);
    const wake = () => {
      if (!document.hidden) go();
    };
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("gradepace:uncovered", go);
    return () => {
      cancelAnimationFrame(raf);
      size.disconnect();
      theme.disconnect();
      view.disconnect();
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("gradepace:uncovered", go);
      live?.free?.();
      live = null;
    };
  }, [host, id, key, replay, margin]);
}

/** Sizes a canvas for a scene and hands back a context measured in CSS px. */
export function brush(c: HTMLCanvasElement, w: number, h: number, scale: number): CanvasRenderingContext2D {
  c.width = Math.max(1, Math.round(w * scale));
  c.height = Math.max(1, Math.round(h * scale));
  const g = c.getContext("2d")!;
  g.scale(scale, scale);
  return g;
}

/** A scene's full width, and where the screen's text column sits inside it (CSS px). */
export interface Box { w: number; left: number; width: number }

/** Measures the full-width `host` against the text column, so a picture can line up with the words. */
export function useBox(host: RefObject<HTMLElement | null>, column: HTMLElement | null): Box | null {
  const [box, setBox] = useState<Box | null>(null);
  useLayoutEffect(() => {
    const el = host.current;
    if (!el || !column) return;
    const read = () => {
      const h = el.getBoundingClientRect();
      const c = column.getBoundingClientRect();
      const zoom = h.width / Math.max(1, el.clientWidth);
      const next = { w: el.clientWidth, left: (c.left - h.left) / zoom, width: c.width / zoom };
      setBox((b) => (b && Math.abs(b.w - next.w) + Math.abs(b.left - next.left) + Math.abs(b.width - next.width) < 0.5 ? b : next));
    };
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    ro.observe(column);
    return () => ro.disconnect();
  }, [host, column]);
  return box;
}

/** The size of an element, kept up to date, for pictures that sit behind it. Zeros until it's measured. */
export function useSize(el: HTMLElement | null): { w: number; h: number } {
  const [size, setSize] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    if (!el) return;
    const read = () => setSize((s) => (s.w === el.offsetWidth && s.h === el.offsetHeight ? s : { w: el.offsetWidth, h: el.offsetHeight }));
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, [el]);
  return size;
}
