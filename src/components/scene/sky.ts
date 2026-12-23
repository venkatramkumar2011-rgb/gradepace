/** What every opening picture shares: a sky the sun comes up in, lotuses on the water, and today's dot on the shore. */
import { FLOWERS } from "./flora";
import { artist, type Artist, type Size, type Uniforms } from "./gl";
import { brush } from "./useLive";
import type { Water } from "./water";

/** How far a sky reaches up behind the app's header. */
export const UP = 320;
/** Extra width on each side of the sun's own layer, so turning it never shows an edge. */
const SPARE = 64;

/**
 * Paints a sky. When it's opening, the sun and its rays are a picture of their own that
 * slides up from `by` px lower: the browser moves it without our help, so it stays smooth
 * even while the rest of a screen is still being put together. After that it's one picture again.
 * Its canvas needs a parent that hides whatever sticks out. Returns a way to stop early.
 */
export function raiseSky(canvas: HTMLCanvasElement, size: Size, u: Uniforms, opening: { by: number; seconds: number } | null): () => void {
  const g = brush(canvas, size.w, size.h, size.scale);
  const whole = () => artist().scene(g, size, 0, { uGrain: 0.1, ...u });
  if (!opening || !canvas.animate) {
    whole();
    return () => {};
  }
  artist().scene(g, size, 4, { uGrain: 0.1, ...u });
  const [x, y] = u.uSun as [number, number];
  const sun = document.createElement("canvas");
  const wide = { ...size, w: size.w + SPARE * 2 };
  artist().scene(brush(sun, wide.w, wide.h, wide.scale), wide, 5, { uGrain: 0.1, ...u, uSun: [x + SPARE, y] });
  sun.style.cssText = `position:absolute;left:${-SPARE}px;top:0;width:${wide.w}px;height:${wide.h}px;transform-origin:${x + SPARE}px ${y}px`;
  canvas.after(sun);
  const move = sun.animate(
    [{ transform: `translateY(${opening.by}px) rotate(-3deg)`, opacity: 0 }, { opacity: 1, offset: 0.4 }, { transform: "translateY(0px) rotate(0deg)", opacity: 1 }],
    { duration: opening.seconds * 1000, easing: "cubic-bezier(0.165, 0.84, 0.44, 1)", fill: "both" },
  );
  const tidy = () => {
    move.onfinish = null;
    move.cancel();
    sun.remove();
    sun.width = 0;
  };
  move.onfinish = () => {
    whole();
    tidy();
  };
  return tidy;
}

/** A small picture floating in `slot` that can be moved without painting anything again. */
function floating(slot: HTMLElement, x: number, y: number, r: number, scale: number, paint: (g: CanvasRenderingContext2D) => void): HTMLCanvasElement {
  const g = brush(document.createElement("canvas"), r * 2.8, r * 2.8, scale);
  paint(g);
  g.canvas.style.cssText = `position:absolute;left:${x - r * 1.4}px;top:${y - r * 1.4}px;width:${r * 2.8}px;height:${r * 2.8}px;will-change:transform`;
  slot.append(g.canvas);
  return g.canvas;
}

export interface Lotuses {
  /** The ripples to draw around them, in the scene's own px. */
  ring: Float32Array;
  readonly spots: { x: number; y: number }[];
  /** They bob with the swell, and rock when a ripple gets to them. */
  move(time: number, water?: Water): void;
  /** Floats one of them somewhere else. */
  to(i: number, x: number, y: number): void;
  free(): void;
}

/**
 * Lotuses that sit on the water in `slot`. `down`: how much of each hangs below its middle
 * before the water hides it. `off`: how far down the scene the slot starts.
 */
export function lotuses(a: Artist, slot: HTMLElement, spots: { x: number; y: number; r: number; O?: number }[], scale: number, dark: boolean, { down = 0.2, off = 0 } = {}): Lotuses {
  const all = spots.map((l, i) => ({
    ...l,
    home: { x: l.x, y: l.y },
    el: floating(slot, l.x, l.y, l.r, scale, (g) => {
      a.flower(g, l.r * 1.4, l.r * 1.4, l.r, scale, { ...FLOWERS.lotus, O: l.O ?? 0.92 - i * 0.1, Sd: 4 + i * 2, Lt: [i ? -0.7 : 0.7, 0.7], Dim: dark ? 0.2 : 0 });
      g.clearRect(0, l.r * (1.4 + down), l.r * 2.8, l.r * 2);
    }),
  }));
  const ring = new Float32Array(12);
  all.forEach((l, i) => ring.set([l.x, l.y + off + 4, 0.9], i * 3));
  return {
    ring,
    spots: all,
    to(i, x, y) {
      Object.assign(all[i], { x, y });
    },
    move(time, water) {
      all.forEach((l, i) => {
        const { lift, lean } = water?.float(l.x, l.y + off) ?? { lift: 0, lean: 0 };
        l.el.style.transform = `translate(${(l.x - l.home.x).toFixed(2)}px, ${(l.y - l.home.y + lift + Math.sin(time * 0.9 + i * 2) * 1.6).toFixed(2)}px) rotate(${(lean + Math.sin(time * 0.7 + i) * 0.04).toFixed(4)}rad)`;
      });
    },
    free() {
      all.forEach((l) => l.el.remove());
    },
  };
}

/** The pink dot on the shoreline that means today, with a ring in the wall's color. */
export function todayDot(slot: HTMLElement, x: number, y: number, ring: string, r = 7) {
  const el = document.createElement("span");
  const R = r + 3.5;
  el.style.cssText = `position:absolute;left:${x - R}px;top:${y - R}px;width:${R * 2}px;height:${R * 2}px;border-radius:50%;background:#f5257d;border:3.5px solid ${ring}`;
  slot.append(el);
  const dot = {
    y,
    to(next: number) {
      dot.y = next;
      el.style.transform = `translateY(${(next - y).toFixed(2)}px)`;
    },
    show(on: boolean) {
      el.style.visibility = on ? "" : "hidden";
    },
    free: () => el.remove(),
  };
  return dot;
}
