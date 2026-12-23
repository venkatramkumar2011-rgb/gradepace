/**
 * Water you can play with. A tap drops a ring of ripples, a finger or mouse
 * leaves a wake, scrolling sends the sea up the beach, and tilting a phone leans it.
 * Each sea keeps its own Water and hands `uniforms()` to the painter every frame.
 */
import type { Uniforms } from "./gl";

const DROPS = 8;
/** Seconds until a ripple is gone. */
const LIFE = 3.6;

export interface Water {
  /** What the painter needs for this frame. `now` is in seconds. */
  uniforms(now: number): Uniforms;
  /** How far something floating at this spot (scene px) is lifted (px) and leaned (radians) right now. */
  float(x: number, y: number): { lift: number; lean: number };
  /** Something is moving fast enough to deserve every frame. */
  busy(): boolean;
  free(): void;
}

const NONE: Water = { uniforms: () => ({}), float: () => ({ lift: 0, lean: 0 }), busy: () => false, free() {} };

const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));

/** The furthest scrolling can send the sea up the beach, px. */
const FAR = 15;

/** Two springs: how far the sea has run up the beach (px), and how far it leans (px, side to side). */
export class Slosh {
  up = 0;
  lean = 0;
  toLean = 0;
  private vUp = 0;
  private vLean = 0;
  /** Where the page's own movement is holding the water right now. It lets go as soon as the page stops. */
  private pull = 0;

  /** A knock, like a tap. */
  push(up: number) {
    this.vUp = clamp(this.vUp + up * 2, -120, 120);
  }

  /** The page is moving this fast (px a second). The water goes with it at once, and swings back when it stops. */
  flow(speed: number) {
    this.pull = clamp(speed * 0.012, -FAR, FAR);
  }

  step(dt: number) {
    // Small fixed steps, so a slow frame can't make it explode.
    for (let left = Math.min(dt, 0.1); left > 0; left -= 1 / 120) {
      const h = Math.min(left, 1 / 120);
      // Stiff while something is pulling it, so it answers within a frame or two. Loose once it's let go.
      const held = Math.min(1, Math.abs(this.pull) / 2.5);
      this.vUp += ((70 + 430 * held) * (this.pull - this.up) - (7 + 27 * held) * this.vUp) * h;
      this.up += this.vUp * h;
      this.pull *= Math.exp(-h / 0.07);
      this.vLean += (-18 * (this.lean - this.toLean) - 2.4 * this.vLean) * h;
      this.lean += this.vLean * h;
    }
  }

  get moving() {
    return Math.abs(this.up) + Math.abs(this.vUp) * 0.2 + Math.abs(this.lean - this.toLean) + Math.abs(this.vLean) * 0.2 > 0.35;
  }
}

/**
 * Listens for taps, fingers, scrolling and tilt around `host`. `area` is where
 * the water is, in the host's own px; `toScene` turns a height there into the scene's own.
 */
export function stirWater(host: HTMLElement, still: boolean, area: { top: number; bottom: number }, toScene = (y: number) => y): Water {
  if (still) return NONE;
  const drops = new Float32Array(DROPS * 4);
  const born = new Float64Array(DROPS).fill(-1e9);
  let next = 0;
  const slosh = new Slosh();
  let last = 0;

  /** Where a pointer is in the host, or null when it isn't over the water. */
  const over = (e: { clientX: number; clientY: number }) => {
    const r = host.getBoundingClientRect();
    const zoom = r.width / Math.max(1, host.clientWidth);
    const [x, y] = [(e.clientX - r.left) / zoom, (e.clientY - r.top) / zoom];
    return x < 0 || x > host.clientWidth || y < area.top + 2 || y > area.bottom ? null : { x, y };
  };
  const drop = (x: number, y: number, power: number) => {
    drops.set([x, toScene(y), 0, power], next * 4);
    born[next] = performance.now() / 1000;
    next = (next + 1) % DROPS;
  };

  let from: { x: number; y: number; t: number } | null = null;
  const down = (e: PointerEvent) => {
    if ((e.target as Element | null)?.closest?.("button, a, input, select, textarea, [role=dialog]")) return;
    const at = over(e);
    if (!at) return;
    drop(at.x, at.y, 1);
    slosh.push(16);
    from = { ...at, t: performance.now() };
  };
  const stroke = (e: { clientX: number; clientY: number }) => {
    const at = over(e);
    if (!at) {
      from = null;
      return;
    }
    const far = from ? Math.hypot(at.x - from.x, at.y - from.y) : 99;
    const now = performance.now();
    const ms = from ? now - from.t : 99;
    if (far < 16 || ms < 70) return;
    // A quick stroke pushes more water than a slow one.
    if (from) drop(at.x, at.y, clamp((far / ms) * 0.95, 0.34, 0.8));
    from = { ...at, t: now };
  };
  const move = (e: PointerEvent) => {
    if (e.pointerType !== "touch") stroke(e);
  };
  // A finger's pointer events stop as soon as the page might scroll; its touch events don't.
  const touch = (e: TouchEvent) => stroke(e.touches[0]);

  let scrolled = window.scrollY;
  let when = 0;
  const scroll = () => {
    const y = window.scrollY;
    const now = performance.now();
    slosh.flow((y - scrolled) / clamp((now - when) / 1000, 0.008, 0.05));
    scrolled = y;
    when = now;
  };
  // Phones that don't ask first (Android). An iPhone would show a permission pop-up, which isn't worth it for this.
  const tilts = typeof DeviceOrientationEvent !== "undefined" && !("requestPermission" in DeviceOrientationEvent);
  const tilt = (e: DeviceOrientationEvent) => {
    if (e.gamma !== null) slosh.toLean = clamp(e.gamma, -35, 35) * 0.5;
  };
  window.addEventListener("pointerdown", down, { passive: true });
  window.addEventListener("pointermove", move, { passive: true });
  window.addEventListener("touchmove", touch, { passive: true });
  window.addEventListener("scroll", scroll, { passive: true });
  if (tilts) window.addEventListener("deviceorientation", tilt);

  return {
    uniforms(now) {
      if (last) slosh.step(now - last);
      last = now;
      for (let i = 0; i < DROPS; i++) {
        const age = now - born[i];
        drops[i * 4 + 2] = Math.max(0, age);
        if (age > LIFE) drops[i * 4 + 3] = 0;
      }
      return { drop: drops, uSlosh: [clamp(slosh.up, -16, 16), slosh.lean] };
    },
    float(x, y) {
      let lift = slosh.up * 0.22;
      let lean = slosh.lean * 0.006;
      for (let i = 0; i < DROPS; i++) {
        const [dx, dy, age, power] = drops.subarray(i * 4, i * 4 + 4);
        if (power <= 0) continue;
        // The same traveling ring the painter draws, felt from one spot.
        const r = Math.hypot(x - dx, (y - dy) * 2.7);
        const b = (r - age * 62) / (14 + age * 40);
        const wave = Math.exp(-b * b - age * 0.85) * power;
        lift -= Math.sin(r * 0.12 - age * 11) * wave * 5;
        lean += Math.sin(r * 0.12 - age * 11 + 1.2) * wave * 0.12 * Math.sign(x - dx || 1);
      }
      return { lift, lean };
    },
    busy: () => slosh.moving || born.some((b) => performance.now() / 1000 - b < LIFE),
    free() {
      window.removeEventListener("pointerdown", down);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("touchmove", touch);
      window.removeEventListener("scroll", scroll);
      window.removeEventListener("deviceorientation", tilt);
    },
  };
}
