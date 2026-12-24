/** Painted flowers: each kind is baked once into small pictures, then stamped by the hundred. */
import type { Artist, Uniforms } from "./gl";
import { rgb } from "./palettes";

export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const easeOut = (t: number) => 1 - Math.pow(1 - clamp(t), 4);
/** Opens a touch past full, then settles. */
export const spring = (t: number) => {
  const k = clamp(t) - 1;
  return 1 + 2.2 * k * k * k + 1.2 * k * k;
};
export const smooth = (a: number, b: number, x: number) => {
  const k = clamp((x - a) / (b - a));
  return k * k * (3 - 2 * k);
};

/** The same "random" numbers every time for a seed, so a picture never reshuffles. */
export const seeded = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const PINKS: [string, string, string][] = [
  ["#8f0c56", "#d81b78", "#ff5a9e"],
  ["#b5126a", "#f5328c", "#ff86b8"],
  ["#c92478", "#ff5fa5", "#ffb0cf"],
  ["#d4468f", "#ff8fc0", "#ffd3e4"],
];
const GREENS: [string, string, string][] = [
  ["#0f5d4c", "#1f9062", "#9ad486"],
  ["#0a4a43", "#17774f", "#62b873"],
];

/** Big single flowers, one look each. */
export const FLOWERS: Record<"anemone" | "tulip" | "lotus" | "hibiscus" | "dahlia" | "leaf", Uniforms> = {
  anemone: { N: 8, Ln: 1, Wd: 0.37, A: 1.35, B: 0.55, Ruf: 0.1, Smax: 1, Vn: 0.8, Lay: 1, Fore: 0.35, Cen: 3, k0: rgb("#fff4f2"), k1: rgb("#fb5fb4"), k2: rgb("#e236b4") },
  tulip: { N: 5, Ln: 1.12, Wd: 0.36, A: 1, B: 0.62, Ruf: 0.05, Smax: 0.3, Vn: 0.7, Lay: 1, Fore: 0, Cen: 0, k0: rgb("#b01669"), k1: rgb("#ff4f92"), k2: rgb("#ffc0b4") },
  lotus: { N: 7, Ln: 1.02, Wd: 0.24, A: 0.95, B: 0.85, Ruf: 0.03, Smax: 0.6, Vn: 0.7, Lay: 2, Fore: 0, Cen: 0, k0: rgb("#ffe9e2"), k1: rgb("#ffa3c0"), k2: rgb("#ff3f97") },
  hibiscus: { N: 5, Ln: 1.04, Wd: 0.5, A: 1.45, B: 0.52, Ruf: 0.16, Smax: 1, Vn: 1, Lay: 1, Fore: 0, Cen: 2, k0: rgb("#8a0d55"), k1: rgb("#ff3d8b"), k2: rgb("#ff9dbb") },
  dahlia: { N: 12, Ln: 0.94, Wd: 0.22, A: 1.05, B: 0.7, Ruf: 0.04, Smax: 1, Vn: 0.6, Lay: 2, Fore: 0.25, Cen: 1, k0: rgb("#c21c7e"), k1: rgb("#ff4fa2"), k2: rgb("#ffc3dc") },
  leaf: { N: 1, Ln: 1.2, Wd: 0.2, A: 0.92, B: 0.8, Ruf: 0.03, Smax: 1, Vn: 0.8, Lay: 1, Fore: 0, Cen: 0, Sep: 0, k0: rgb("#0f5d4c"), k1: rgb("#1f9062"), k2: rgb("#9ad486") },
};
const BRACT: Uniforms = { N: 3, Ln: 1.02, Wd: 0.62, A: 1.15, B: 0.5, Ruf: 0.1, Smax: 1, Vn: 0.9, Lay: 1, Fore: 0, Cen: 4, Sep: 0, kc: rgb("#ffc414") };

export interface Sprites { blooms: HTMLCanvasElement[]; leaves: HTMLCanvasElement[] }
const baked = new Map<string, Sprites>();

/** Bougainvillea bracts and leaves as small pictures: 4 shades x 3 shapes, 2 greens x 2 shapes. */
export function sprites(a: Artist, dark: boolean): Sprites {
  const key = dark ? "d" : "l";
  const hit = baked.get(key);
  if (hit) return hit;
  const bake = (u: Uniforms) => {
    const c = document.createElement("canvas");
    c.width = c.height = 72;
    a.flower(c.getContext("2d")!, 36, 36, 36 / 1.32, 1, { Dim: dark ? 0.2 : 0, Lt: [-0.55, 0.75], ...u });
    return c;
  };
  const made: Sprites = {
    blooms: PINKS.flatMap(([k0, k1, k2], i) =>
      [0, 1, 2].map((j) => bake({ ...BRACT, k0: rgb(k0), k1: rgb(k1), k2: rgb(k2), Sd: 1 + i * 2.7 + j * 5.1, Wd: 0.54 + j * 0.05 }))),
    leaves: GREENS.flatMap(([k0, k1, k2], i) =>
      [0, 1].map((j) => bake({ ...FLOWERS.leaf, k0: rgb(k0), k1: rgb(k1), k2: rgb(k2), Sd: i * 3 + j + 1, Wd: 0.26 + j * 0.05 }))),
  };
  baked.set(key, made);
  return made;
}

/** What chance decided for one bloom: leaf or flower, how big, which way round, how light. */
type Luck = [kind: number, big: number, turn: number, tone: number];

interface Bloom { x: number; y: number; r: number; turn: number; img: HTMLCanvasElement; born: number }

/**
 * A mass of blossom that grows in. Blooms open in the order they were born; once one
 * is fully open it's painted into a finished layer for good, so each frame only
 * draws the few that are still moving.
 */
export class Bower {
  private list: Bloom[] = [];
  private done = 0;
  private layer: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  /** The rows the blooms that were still opening covered last time (grow). */
  private moving: [number, number] | null = null;

  /**
   * `bleed`: how far past the left edge (and the right) blooms may go; `w` includes both.
   * `open`: how long one bloom takes to open, as a share of the whole growth.
   * `top`: where this mass starts, when it's one of several down the same picture.
   */
  constructor(private w: number, private h: number, private scale: number, private bleed = 0, private readonly open = 0.2, private readonly top = 0) {
    this.layer = document.createElement("canvas");
    this.layer.width = Math.max(1, Math.round(w * scale));
    this.layer.height = Math.max(1, Math.round(h * scale));
    this.ctx = this.layer.getContext("2d")!;
    this.ctx.scale(scale, scale);
    this.ctx.translate(bleed, -top);
  }

  /**
   * Scatters `n` blooms over a box. `at` says when each spot blooms (0 to 1), or
   * null for nowhere. `within`: keep only the ones that show between these two heights.
   * `lead`: how far ahead of the flowers leaves open, as a share of the whole growth.
   */
  scatter(s: Sprites, n: number, seed: number, box: [number, number, number, number], at: (x: number, y: number, rnd: () => number) => number | null, { size = 1, within = null as [number, number] | null, lead = 0.03 } = {}) {
    const rnd = seeded(seed);
    let made = 0;
    for (let i = 0; i < n * 5 && made < n; i++) {
      const x = box[0] + rnd() * box[2];
      const y = box[1] + rnd() * box[3];
      const born = at(x, y, rnd);
      const luck: Luck = [rnd(), rnd(), rnd() * Math.PI * 2, rnd()];
      if (born === null) continue;
      made++;
      if (within && (y < within[0] - 32 * size || y > within[1] + 32 * size)) continue;
      this.plant(s, x, y, born, luck, seed, size, lead);
    }
  }

  /** Covers part of a box evenly, close enough that almost nothing shows through. `at` as in scatter. */
  cover(s: Sprites, seed: number, box: [number, number, number, number], at: (x: number, y: number) => number | null, { size = 1, lead = 0.03 } = {}) {
    const rnd = seeded(seed);
    const gap = 13.5 * size;
    for (let row = 0; row * gap * 0.87 < box[3]; row++) {
      for (let i = 0; i * gap < box[2] + gap; i++) {
        const x = box[0] + (i + (row % 2) * 0.5 + (rnd() - 0.5) * 0.7) * gap;
        const y = box[1] + (row + (rnd() - 0.5) * 0.7) * gap * 0.87;
        const luck: Luck = [rnd(), rnd(), rnd() * Math.PI * 2, rnd()];
        const born = at(x, y);
        // Blooms next to each other open a little apart, not in rows.
        if (born !== null) this.plant(s, x, y, born + (luck[3] - 0.5) * 0.03, luck, seed, size, lead);
      }
    }
  }

  private plant(s: Sprites, x: number, y: number, born: number, [kind, big, turn, tone]: Luck, seed: number, size: number, lead: number) {
    const leaf = kind < 0.2;
    // Light falls in soft patches across the mass, so it reads as clumps rather than confetti.
    const lit = 0.5 + 0.5 * Math.sin(x * 0.075 + seed) * Math.cos(y * 0.06 - seed * 0.7) + (tone - 0.5) * 0.55;
    const shade = lit > 0.92 ? 3 : lit > 0.62 ? 2 : lit > 0.2 ? 1 : 0;
    this.list.push({
      // Leaves come first, so green tips lead the way up.
      x, y, turn, born: clamp(leaf ? born - lead : born),
      r: (leaf ? 15 + big * 7 : 10.5 + big * 6.5) * size,
      img: leaf ? s.leaves[Math.floor(tone * 3.99)] : s.blooms[shade * 3 + Math.floor(big * 2.99)],
    });
  }

  /** Call once after the last scatter. */
  ready() {
    this.list.sort((a, b) => a.born - b.born);
  }

  /** Everything is open and painted. */
  get full() {
    return this.done === this.list.length;
  }

  private stamp(g: CanvasRenderingContext2D, b: Bloom, k: number) {
    const R = b.r * 1.32 * k;
    if (R < 0.5) return;
    g.save();
    g.translate(b.x, b.y);
    g.rotate(b.turn + (1 - k) * 0.6);
    g.drawImage(b.img, -R, -R, R * 2, R * 2);
    g.restore();
  }

  private start(b: Bloom) {
    return b.born * (1 - this.open);
  }

  /** Paints every bloom that's now fully open into the finished layer. True if growth went backwards and it had to start over. */
  private settle(t: number, each?: (b: Bloom) => void): boolean {
    const back = this.done > 0 && this.start(this.list[this.done - 1]) + this.open > t + 1e-6;
    if (back) {
      this.done = 0;
      this.ctx.clearRect(-this.bleed, this.top, this.w, this.h);
    }
    while (this.done < this.list.length && this.start(this.list[this.done]) + this.open <= t + 1e-6) {
      const b = this.list[this.done++];
      this.stamp(this.ctx, b, 1);
      each?.(b);
    }
    return back;
  }

  /** Draws the mass at growth t (0 to 1; 1 is full) over whatever is there. */
  draw(g: CanvasRenderingContext2D, t: number) {
    this.settle(t);
    g.drawImage(this.layer, -this.bleed, this.top, this.w, this.h);
    for (let i = this.done; i < this.list.length; i++) {
      const k = (t - this.start(this.list[i])) / this.open;
      if (k <= 0) break;
      this.stamp(g, this.list[i], spring(k));
    }
  }

  /**
   * Moves a canvas that shows nothing but this mass on to growth t. Only the rows with
   * blooms still opening are painted again: repainting a whole tall canvas every frame
   * is what makes a phone stutter.
   */
  grow(g: CanvasRenderingContext2D, t: number) {
    let [y0, y1] = this.moving ?? [Infinity, -Infinity];
    const cover = (b: Bloom) => {
      const R = b.r * 1.42;
      y0 = Math.min(y0, b.y - R);
      y1 = Math.max(y1, b.y + R);
    };
    if (this.settle(t, cover)) [y0, y1] = [this.top, this.top + this.h];
    const [was0, was1] = [y0, y1];
    [y0, y1] = [Infinity, -Infinity];
    const now: [Bloom, number][] = [];
    for (let i = this.done; i < this.list.length; i++) {
      const k = (t - this.start(this.list[i])) / this.open;
      if (k <= 0) break;
      cover(this.list[i]);
      now.push([this.list[i], spring(k)]);
    }
    this.moving = now.length ? [y0, y1] : null;
    const s = this.scale;
    const a = Math.max(0, Math.floor((Math.min(was0, y0) - this.top) * s));
    const z = Math.min(this.layer.height, Math.ceil((Math.max(was1, y1) - this.top) * s));
    if (!(z > a)) return;
    const [y, h] = [this.top + a / s, (z - a) / s];
    g.save();
    g.beginPath();
    g.rect(-this.bleed, y, this.w, h);
    g.clip();
    g.clearRect(-this.bleed, y, this.w, h);
    g.drawImage(this.layer, 0, a, this.layer.width, z - a, -this.bleed, y, this.w, h);
    for (const [b, k] of now) this.stamp(g, b, k);
    g.restore();
  }
}

let noise: HTMLCanvasElement | null = null;
/** Print grain over what's already painted. `shape`: keep it inside that outline, for a picture with see-through parts. */
export function grain(g: CanvasRenderingContext2D, amount: number, x: number, y: number, w: number, h: number, shape?: Path2D) {
  if (!noise) {
    noise = document.createElement("canvas");
    noise.width = noise.height = 256;
    const n = noise.getContext("2d")!;
    const d = n.createImageData(256, 256);
    let s = 7;
    for (let i = 0; i < d.data.length; i += 4) {
      s = (s * 48271) % 2147483647;
      d.data[i] = d.data[i + 1] = d.data[i + 2] = (s / 2147483647) * 255;
      d.data[i + 3] = 255;
    }
    n.putImageData(d, 0, 0);
  }
  g.save();
  if (shape) g.clip(shape);
  g.globalAlpha = amount;
  g.globalCompositeOperation = "overlay";
  const m = g.getTransform();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = g.createPattern(noise, "repeat")!;
  g.fillRect(x * m.a, y * m.d, w * m.a, h * m.d);
  g.restore();
}

/** An arched opening: straight sides under a half circle. */
export function archPath(x: number, w: number, crown: number, base: number): Path2D {
  const p = new Path2D();
  const r = w / 2;
  p.moveTo(x, base);
  p.lineTo(x, crown + r);
  p.arc(x + r, crown + r, r, Math.PI, 0);
  p.lineTo(x + w, base);
  p.closePath();
  return p;
}

/**
 * Bougainvillea climbing both sides of an arch and meeting at the top. Growth runs
 * from the ground up, so drawing it at 0.5 shows it halfway round. `foot`: thins out over
 * the last stretch above the ground, for when the page carries on below. `round`: the
 * radius of the arch's shoulders, a half circle unless it says less. `full`: blossom
 * fills everything outside the arch too, up to the corners.
 */
export function climb(b: Bower, s: Sprites, arch: { x: number; w: number; crown: number; base: number; round?: number }, n: number, seed: number, { deep = 19, tip = 8, size = 1, foot = 0, full = false } = {}) {
  const half = arch.w / 2;
  const r = Math.min(half, arch.round ?? half);
  const flat = half - r;
  const mid = arch.x + half;
  const cy = arch.crown + r;
  const side = Math.max(0, arch.base - cy);
  const bend = (Math.PI / 2) * r;
  const run = side + bend + flat;
  /** How far round the arch the nearest spot on it is (0 to 1), and how far outside it this point is. */
  const near = (x: number, y: number): [along: number, out: number] => {
    const dx = Math.abs(x - mid);
    if (y > cy) return [(arch.base - y) / run, dx - half - 2];
    if (dx < flat) return [(side + bend + flat - dx) / run, arch.crown - y - 2];
    return [(side + Math.atan2(cy - y, dx - flat) * r) / run, Math.hypot(dx - flat, y - cy) - r - 2];
  };
  b.scatter(s, n, seed, [arch.x - deep, arch.crown - deep, arch.w + deep * 2, arch.base - arch.crown + deep], (x, y, rnd) => {
    const [along, out] = near(x, y);
    // Nothing in the last bit: a bloom there would be sliced off by the picture's bottom edge.
    const up = arch.base - y - 28;
    const thin = !foot ? 1 : up < 0 ? 0 : mix(0.2, 1, smooth(0, foot, up));
    return Math.abs(out) < mix(deep, tip, clamp(along)) * thin * (0.72 + rnd() * 0.5) ? along : null;
  }, { size });
  if (!full) return;
  // It spreads from the arch out to the corner, so the corner itself fills last.
  const reach = r * 0.42 + arch.crown;
  b.cover(s, seed + 1, [arch.x, -8, arch.w, cy + 8], (x, y) => {
    const [along, out] = near(x, y);
    return y < cy && out > -tip * 0.4 ? Math.min(1, along + clamp(out / reach) * 0.08) : null;
  }, { size });
}
