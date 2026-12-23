/**
 * Paints each class as a small poster for the carousel: its color, its name, its grade,
 * and one big flower that no neighbor has. The flower is your goal: a bud a long way off,
 * wide open once you're there.
 */
import { cardSignature, goalBloom, HIDDEN_BLOOM, shownGrade, type ClassCardData } from "@/lib/classCards";
import { clipName, wrapName } from "@/lib/fitText";
import { clamp, FLOWERS, grain, mix, smooth } from "./flora";
import { artist, type Uniforms } from "./gl";
import { rgb, type RGB } from "./palettes";

export const CARD = { w: 240, h: 360 };
const { w: W, h: H } = CARD;
/** Enough for the biggest a card gets on a sharp screen. */
const SCALE = 2.4;
/** Clear space around the words. */
const PAD = 24;
const INK = "#15110f";
const CREAM = "#fffaf0";

/** The class color as poster paint: every hue at its best strength, light enough or deep enough to read words on. */
const PAINT: [hue: number, color: string][] = [
  [0, "#dd2f35"], [18, "#ef5f27"], [44, "#ffbe1a"], [70, "#d6c61f"], [96, "#8fbf3a"], [152, "#0f7355"],
  [186, "#0b7f8c"], [201, "#1a74d2"], [225, "#1b3fd6"], [262, "#5b3cc9"], [290, "#8f35c4"], [330, "#d81f7c"], [360, "#dd2f35"],
];
const NIGHT = rgb("#120f45");

function paintFor(hue: number, dark: boolean): RGB {
  const h = ((hue % 360) + 360) % 360;
  const i = Math.max(1, PAINT.findIndex(([at]) => at >= h));
  const [[h0, c0], [h1, c1]] = [PAINT[i - 1], PAINT[i]];
  const [a, b] = [rgb(c0), rgb(c1)];
  const t = (h - h0) / (h1 - h0);
  return [0, 1, 2].map((k) => mix(mix(a[k], b[k], t), NIGHT[k], dark ? 0.24 : 0)) as unknown as RGB;
}

const css = (c: ArrayLike<number>, a = 1) => `rgb(${[0, 1, 2].map((i) => Math.round(clamp(c[i]) * 255)).join(" ")} / ${a})`;
const light = (c: ArrayLike<number>) => {
  const [r, g, b] = [0, 1, 2].map((i) => (c[i] <= 0.04045 ? c[i] / 12.92 : ((c[i] + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: ArrayLike<number>, b: ArrayLike<number>) => {
  const [x, y] = [light(a), light(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

/** Petal colors from the heart out. */
type Tones = [heart: string, middle: string, tip: string];
interface Kind {
  shape: Uniforms;
  /** Two sets of colors. The card uses whichever stands out more on its paint. */
  tones: [Tones, Tones];
  /** Where the heart sits and how long the petals are. Each kind is cropped its own way. */
  at: [x: number, y: number, r: number];
  turn?: number;
}

const KINDS: Kind[] = [
  { shape: { ...FLOWERS.lotus, N: 8 }, tones: [["#ff4f9c", "#ff9cc4", "#fff0ea"], ["#ffd24a", "#fff1c4", "#ffffff"]], at: [120, 340, 150] },
  { shape: { ...FLOWERS.anemone, Ruf: 0.08 }, tones: [["#ffb3c9", "#fff1ea", "#fffaf2"], ["#5b2bd0", "#7a55f0", "#c3b0ff"]], at: [168, 280, 116], turn: 0.3 },
  { shape: { ...FLOWERS.hibiscus }, tones: [["#a30b52", "#ff3d74", "#ffa3b4"], ["#ff5a1f", "#ffb01f", "#fff0b0"]], at: [92, 280, 122], turn: -0.5 },
  { shape: { ...FLOWERS.dahlia, N: 16, Ln: 1.02, Wd: 0.17, Lay: 2, Fore: 0, Cen: 3 }, tones: [["#f07a12", "#ffb81c", "#ffe36a"], ["#1b3fd6", "#4b7bff", "#c5d6ff"]], at: [150, 288, 126], turn: 0.1 },
  { shape: { ...FLOWERS.tulip, N: 5 }, tones: [["#b3105e", "#f0287f", "#ff9dbb"], ["#ffcf3a", "#fff0c0", "#ffffff"]], at: [120, 362, 172] },
  { shape: { ...FLOWERS.hibiscus, N: 5, Ln: 1.02, Wd: 0.42, A: 1.5, B: 0.5, Ruf: 0.02, Vn: 0.3, Cen: 0 }, tones: [["#ffb81c", "#fff3cf", "#fffdf6"], ["#f5257d", "#ff8fc0", "#ffe3ee"]], at: [148, 276, 116], turn: 0.35 },
  { shape: { ...FLOWERS.anemone, N: 5, Wd: 0.56, A: 1.5, B: 0.45, Ruf: 0.2, Fore: 0.15 }, tones: [["#8f1020", "#f23a2c", "#ff8a5c"], ["#ffc2a8", "#fff0e4", "#ffffff"]], at: [90, 282, 118], turn: 0.7 },
  { shape: { ...FLOWERS.dahlia, N: 13, Wd: 0.25, Ruf: 0.03 }, tones: [["#8d0f63", "#e02a8c", "#ffb0d4"], ["#ffcf3a", "#fff3d6", "#ffffff"]], at: [120, 294, 128] },
];

function draw(canvas: HTMLCanvasElement, c: ClassCardData, place: number, dark: boolean, hidden: boolean, poster: string) {
  const g = canvas.getContext("2d");
  if (!g) return;
  g.setTransform(SCALE, 0, 0, SCALE, 0, 0);
  const paint = paintFor(c.hue, dark);
  g.fillStyle = css(paint);
  g.fillRect(0, 0, W, H);

  // The name, whole: the biggest it can be on up to three lines, more only for a very long one.
  g.textBaseline = "alphabetic";
  const name = c.name.trim().toUpperCase();
  const room = W - PAD * 2;
  const wide = (size: number) => (t: string) => {
    g.font = `400 ${size}px ${poster}`;
    return g.measureText(t).width;
  };
  let size = 48;
  let lines: string[] | null = null;
  for (; size >= 24; size -= 2) {
    lines = wrapName(name, room, size > 40 ? 2 : size > 28 ? 3 : 4, wide(size));
    if (lines) break;
  }
  if (!lines) {
    size = 24;
    lines = clipName(name, room, 4, wide(size));
  }
  const lead = size * 1.0;
  const capTop = size * 0.74; // from the baseline to the top of a capital
  const below = PAD + capTop + (lines.length - 1) * lead;
  const grade = c.req.currentGrade === null ? 24 : 32;
  const textEnd = below + 14 + grade * 0.74;

  // The flower fills what's left, off the edges.
  const kind = KINDS[place % KINDS.length];
  const [k0, k1, k2] = kind.tones.map((t) => t.map(rgb)).sort((a, b) => contrast(b[1], paint) - contrast(a[1], paint))[0];
  const open = mix(0.2, 1, hidden ? HIDDEN_BLOOM : goalBloom(c.req.currentGrade, c.req.targetGrade));
  const [x0, y0, r] = kind.at;
  // Not open yet: it stands on its stem, a little smaller. Open: it lies back and shows its heart.
  const bud = 1 - smooth(0.45, 0.85, open);
  const size1 = r * mix(1, 0.86, bud);
  const x = mix(x0, 120, bud);
  // Long names push it down, so no petal reaches the words.
  const y = Math.max(mix(y0, Math.min(y0, 292), bud), textEnd + 14 + size1 * 1.06 * mix(1, 0.94, bud));
  if (bud > 0.35) {
    g.strokeStyle = contrast(rgb("#0c4a3b"), paint) > 1.7 ? "#0c4a3b" : "#8fd18a";
    g.lineWidth = 11;
    g.lineCap = "round";
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + 3, (y + H) / 2, x - 5, H + 12);
    g.stroke();
  }
  artist().flower(g, x, y, size1, SCALE, { ...kind.shape, k0, k1, k2, O: open, Rt: (kind.turn ?? 0) * (1 - bud), Sep: 1, Sd: 3 + place, Lt: [-0.5, 0.8], Dim: dark ? 0.12 : 0 });
  grain(g, 0.08, 0, 0, W, H);

  g.fillStyle = contrast(rgb(CREAM), paint) >= 3.4 ? CREAM : INK;
  g.font = `400 ${size}px ${poster}`;
  lines.forEach((l, i) => g.fillText(l, PAD, PAD + capTop + i * lead));
  g.font = `400 ${grade}px ${poster}`;
  g.fillText(shownGrade(c.req.currentGrade).toUpperCase(), PAD, textEnd);
}

/** Every card drawn so far, by what's on it, so coming back (or one new grade) doesn't redraw the rest. */
const drawn = new Map<string, HTMLCanvasElement>();
let queue: Promise<unknown> = Promise.resolve();
const breath = () => new Promise((next) => setTimeout(next));

export interface Look { dark: boolean; hidden: boolean }
const keyOf = (c: ClassCardData, place: number, { dark }: Look) => `${place % KINDS.length}|${dark ? 1 : 0}|${cardSignature([c])}`;

/** The cards, if they're all painted already. */
export function readyCards(cards: ClassCardData[], look: Look): HTMLCanvasElement[] | null {
  const got = cards.map((c, i) => drawn.get(keyOf(c, i, look)));
  return got.every((c) => c !== undefined) ? got : null;
}

/** Paints whichever cards aren't yet, one at a time so taps and scrolling keep working in between. */
export function paintCards(cards: ClassCardData[], look: Look): Promise<HTMLCanvasElement[]> {
  const job = queue.then(async () => {
    const poster = `${getComputedStyle(document.documentElement).getPropertyValue("--font-tanker").trim() || "Tanker"}, sans-serif`;
    await document.fonts.load(`400 38px ${poster}`).catch(() => undefined);
    const keys = cards.map((c, i) => keyOf(c, i, look));
    for (const [i, c] of cards.entries()) {
      if (drawn.has(keys[i])) continue;
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(W * SCALE);
      canvas.height = Math.round(H * SCALE);
      draw(canvas, c, i, look.dark, look.hidden, poster);
      drawn.set(keys[i], canvas);
      await breath();
    }
    const out = keys.map((k) => drawn.get(k)!);
    // Forget old ones, but keep a few: switching between day and night and back is common.
    for (const k of drawn.keys()) {
      if (drawn.size <= cards.length * 2) break;
      if (!keys.includes(k)) drawn.delete(k);
    }
    return out;
  });
  queue = job.catch(() => undefined);
  return job;
}
