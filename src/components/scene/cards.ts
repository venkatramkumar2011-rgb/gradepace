/**
 * Draws each class as a small poster for the glass carousel, which can only show
 * images: the class's own arch from Home, seen up close. The sun holds your grade,
 * its lit rays are the points you have out of 100, and the bougainvillea has grown
 * around the arch as far as you've come toward your goal.
 */
import { shownGrade, type ClassCardData } from "@/lib/classCards";
import { archPath, Bower, clamp, climb, FLOWERS, grain, seeded, sprites } from "./flora";
import { artist } from "./gl";
import { PALETTES, STUCCO, rgb, type Palette, type RGB } from "./palettes";

const W = 240;
const H = 312;
const SCALE = 2;
const ARCH = { x: 21, w: 198, crown: 19, base: 234 };
const SUN = { x: W / 2, y: 121, r: 57 };

const hsl = (h: number, s: number, l: number): RGB => {
  const k = (n: number) => (n + h / 30) % 12;
  const f = (n: number) => l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return [f(0), f(8), f(4)];
};

/** The class color as a sky. Yellow and orange classes go deeper, so the lit rays still show. */
function skyFor(hue: number, dark: boolean): Palette {
  const h = ((hue % 360) + 360) % 360;
  const warm = h > 18 && h < 78;
  const base = PALETTES.noon;
  const at = (l: number, s = 0.78) => hsl(h, s, l);
  return {
    ...base,
    sk0: dark ? at(0.2, 0.55) : at(warm ? 0.38 : 0.46),
    sk1: dark ? at(0.26, 0.55) : at(warm ? 0.42 : 0.52),
    sk2: dark ? at(0.36, 0.5) : at(warm ? 0.5 : 0.62),
    ray: dark ? at(0.5, 0.5) : at(warm ? 0.6 : 0.72, 0.85),
    sn0: rgb("#ffd22e"), sn1: rgb(warm ? "#fff0c2" : "#ffb01f"),
    se0: rgb(dark ? "#0b1246" : "#1b3fd6"), se1: rgb(dark ? "#193494" : "#2f7bf5"),
    uMoon: 0, uGlow: 16,
  };
}

/** Splits a name into at most two lines that fit, ending in an ellipsis if cut. */
function wrap(ctx: CanvasRenderingContext2D, text: string, max: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (ctx.measureText(next).width <= max || !line) line = next;
    else {
      lines.push(line);
      line = w;
    }
  }
  if (line) lines.push(line);
  const out = lines.slice(0, 2);
  if (lines.length > 2 || out.some((l) => ctx.measureText(l).width > max)) {
    let last = lines.length > 2 ? `${out[1]} ${lines.slice(2).join(" ")}` : out[out.length - 1];
    while (last.length > 1 && ctx.measureText(`${last}…`).width > max) last = last.slice(0, -1);
    out[out.length - 1] = `${last.trimEnd()}…`;
  }
  return out;
}

const fontVar = (name: string, fallback: string) => {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return v ? `${v}, ${fallback}` : fallback;
};

/** How far up the arch the flowers have climbed: all the way round at your goal. */
const bloom = (gap: number | null) => (gap === null ? 0 : clamp(1 + Math.min(0, gap) / 14, 0.2, 1));

function draw(canvas: HTMLCanvasElement, c: ClassCardData, dark: boolean, hidden: boolean, sans: string, poster: string) {
  const g = canvas.getContext("2d");
  if (!g) return;
  const a = artist();
  const st = STUCCO[dark ? "dark" : "light"];
  const { currentGrade: grade, targetGrade } = c.req;
  const pal = skyFor(c.hue, dark);
  const size = { w: W, h: H, scale: SCALE };
  g.setTransform(SCALE, 0, 0, SCALE, 0, 0);
  a.scene(g, size, 2, {
    ...pal, uSun: [SUN.x, SUN.y], uSunR: SUN.r, uHz: ARCH.base - 22, uRayN: 40, uRing0: SUN.r + 7, uRing1: 190,
    uLit: hidden || grade === null ? 0 : clamp(grade / 100),
  });
  a.scene(g, size, 1, { ...pal, uSun: [SUN.x, 0], uSunR: SUN.r, uHz: ARCH.base - 22, T: 7 + c.hue, uCoastR: [H + 90, 0] }, undefined, [ARCH.base - 25, H]);

  // The wall, with the arch cut out of it.
  const wall = document.createElement("canvas");
  wall.width = canvas.width;
  wall.height = canvas.height;
  const s = wall.getContext("2d")!;
  s.scale(SCALE, SCALE);
  const face = s.createLinearGradient(0, 0, 0, H);
  face.addColorStop(0, st.wall);
  face.addColorStop(1, st.low);
  s.fillStyle = face;
  s.fillRect(0, 0, W, H);
  const hole = archPath(ARCH.x, ARCH.w, ARCH.crown, ARCH.base);
  s.globalCompositeOperation = "destination-out";
  s.fill(hole);
  s.globalCompositeOperation = "source-over";
  s.save();
  s.clip(hole);
  const thick = new Path2D();
  thick.rect(0, 0, W, H);
  thick.addPath(archPath(ARCH.x + 8, ARCH.w, ARCH.crown + 7, H));
  s.fillStyle = st.shade;
  s.fill(thick, "evenodd");
  s.restore();
  g.drawImage(wall, 0, 0, W, H);

  // Bougainvillea climbs both sides of the arch and meets at the top when you reach your goal.
  const b = new Bower(W, H, SCALE);
  const up = hidden ? 0.8 : bloom(grade === null ? null : grade - targetGrade);
  if (up > 0) {
    climb(b, sprites(a, dark), ARCH, 150, 11 + Math.round(c.hue), { size: 0.86 });
    b.ready();
    b.draw(g, up);
    const rnd = seeded(5 + Math.round(c.hue));
    for (const [fx, fy, fr] of [[24, 219, 21], [214, 226, 17], [44, 236, 14]] as const)
      a.flower(g, fx, fy, fr, SCALE, { ...FLOWERS.hibiscus, Rt: rnd() * 6, Sd: 1 + rnd() * 9, Sep: 0, Dim: dark ? 0.16 : 0 });
  }
  grain(g, 0.09, 0, 0, W, H);

  // Your grade, on the sun.
  g.textAlign = "center";
  g.textBaseline = "alphabetic";
  g.fillStyle = "#15110f";
  const big = shownGrade(grade);
  let px = 60;
  g.font = `400 ${px}px ${poster}`;
  px = Math.min(px, (px * (SUN.r * 1.62)) / g.measureText(big).width);
  g.font = `400 ${px}px ${poster}`;
  g.fillText(big, SUN.x, SUN.y + px * 0.36);

  // The class name on the wall.
  g.fillStyle = st.ink;
  let name = 25;
  g.font = `700 ${name}px ${sans}`;
  let lines = wrap(g, c.name, W - 28);
  if (lines.length > 1) {
    name = 21.5;
    g.font = `700 ${name}px ${sans}`;
    lines = wrap(g, c.name, W - 28);
  }
  const mid = (ARCH.base + 6 + H) / 2;
  lines.forEach((l, i) => g.fillText(l, W / 2, mid + name * 0.35 + (i - (lines.length - 1) / 2) * name * 1.12));
}

/** Draws every card and returns object URLs, in order. Revoke them when done. */
export async function drawClassCards(cards: ClassCardData[], { dark, hidden }: { dark: boolean; hidden: boolean }): Promise<string[]> {
  const sans = fontVar("--font-geist-sans", "ui-sans-serif, system-ui, sans-serif");
  const poster = fontVar("--font-tanker", "sans-serif");
  await Promise.all([document.fonts.load(`700 22px ${sans}`), document.fonts.load(`400 38px ${poster}`)]).catch(() => undefined);
  const urls: Promise<string>[] = [];
  for (const c of cards) {
    const canvas = document.createElement("canvas");
    canvas.width = W * SCALE;
    canvas.height = H * SCALE;
    draw(canvas, c, dark, hidden, sans, poster);
    urls.push(new Promise((resolve) => canvas.toBlob((blob) => resolve(blob ? URL.createObjectURL(blob) : ""), "image/png")));
    // One card at a time, so taps and scrolling keep working in between.
    await new Promise((next) => setTimeout(next));
  }
  return Promise.all(urls);
}
