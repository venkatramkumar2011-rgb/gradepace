"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { shoreline, type GradePoint } from "@/lib/gradeHistory";
import { cx } from "../ui";
import { archPath, Bower, clamp, easeOut, grain, mix, sprites } from "./flora";
import { artist } from "./gl";
import { STUCCO, paletteFor } from "./palettes";
import { brush, useBox, useLive } from "./useLive";
import { stirWater } from "./water";

export interface ArcadeClass {
  id: string;
  name: string;
  /** Points above (+) or below (-) the goal. Null with no grades yet. */
  gap: number | null;
}

/** Heights in the picture, top to bottom, in CSS px. The sky also runs UP px above it, behind banners. */
const UP = 320;
const TALL = { roof: 212, crown: 238, base: 408, foot: 478, shoreTop: 500, shoreBottom: 548, h: 612 };
/** The same picture on a phone lying on its side. */
const LOW: typeof TALL = { roof: 92, crown: 112, base: 222, foot: 286, shoreTop: 304, shoreBottom: 344, h: 404 };
export type HomeSize = typeof TALL;

/** How tall to build it: whole on most screens, lower on a short one so the shore still fits on it. */
export function homeSize(short: number | null): HomeSize {
  const k = short === null ? 1 : clamp((short - 400) / 300);
  return Object.fromEntries(Object.entries(TALL).map(([name, v]) => [name, Math.round(mix(LOW[name as keyof HomeSize], v, k))])) as HomeSize;
}
/** How wide the hello can be on a wide screen at night, so it stops before the moon. */
export const besideMoon = (size: HomeSize) =>
  `min(48rem, 100% - min(282px, 35.2vw) * ${((size.base - size.roof) / (TALL.base - TALL.roof)).toFixed(3)} - 12px)`;

const NARROW = 64; // slimmest an arch bay can get before the arcade scrolls sideways

export const signed = (v: number, decimals = 1) => {
  const n = v.toFixed(decimals);
  return Number(n) === 0 ? "0" : `${v > 0 ? "+" : "−"}${n.replace("-", "")}`;
};

interface Bays { width: number; left: number; pitch: number; arch: number }

/** Where the arches stand: spread over the text column, or a longer wall that scrolls. */
function bays(count: number, w: number, column: { left: number; width: number }): Bays {
  const n = Math.max(1, count);
  const fit = column.width / n;
  if (fit >= NARROW) return { width: w, left: column.left, pitch: fit, arch: Math.min(fit * 0.84, 156) };
  return { width: column.left * 2 + n * NARROW * 1.12, left: column.left, pitch: NARROW * 1.12, arch: NARROW * 0.95 };
}

/**
 * Home's picture: a white arcade on the shore with the sun behind it, as high as it
 * is outside. Each class is an arch, and every time you come home bougainvillea grows
 * up it from the ground: full to the top is your goal, and flowers spilling over the
 * wall are points to spare. The coastline in front is your average over the term,
 * with a pink dot on today.
 */
export function HomeScene({ classes, history, average, today, hidden, column, size, onOpen, children }: {
  classes: ArcadeClass[];
  history: GradePoint[];
  average: number | null;
  today: string;
  /** Grades are hidden in Settings: every arch looks the same. */
  hidden: boolean;
  /** The element whose left edge and width the arches line up with. */
  column: HTMLElement | null;
  size: HomeSize;
  onOpen: (id: string) => void;
  children?: ReactNode;
}) {
  const host = useRef<HTMLDivElement>(null);
  const back = useRef<HTMLCanvasElement>(null);
  const wall = useRef<HTMLCanvasElement>(null);
  const front = useRef<HTMLCanvasElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const box = useBox(host, column);

  const b = box && bays(classes.length, box.w, box);
  const shore = useMemo(
    () => (box ? shoreline(hidden ? [] : history, {
      width: box.w, top: size.shoreTop, bottom: size.shoreBottom, today, now: hidden ? null : average,
      todayX: Math.min(box.left + box.width * 0.72, box.w - 60),
    }) : null),
    [box, history, average, today, hidden, size],
  );
  const look = JSON.stringify([classes.map((c) => c.gap), history.length, average, hidden, b, size.h]);

  useLive(host, "home", look, ({ w, scale, dark, sky, paper, still, host: el0 }) => {
    const [cb, cw, cf] = [back.current, wall.current, front.current];
    if (!cb || !cw || !cf || !b || !shore) return null;
    const a = artist();
    const pal = paletteFor("gold", { sky, paper });
    const st = STUCCO[sky.time];
    const { roof, crown, base, foot, h } = size;
    const tall = base - crown;
    const fit = (base - roof) / (TALL.base - TALL.roof);
    const wide = w >= 640;
    const g0 = brush(cb, w, UP + foot + 6, scale);
    const g1 = brush(cw, b.width, foot + 6, Math.min(scale, 4000 / b.width));
    const g2 = brush(cf, w, h - foot + 6, scale);
    const wallScale = Math.min(scale, 4000 / b.width);
    // The sun crosses the picture as it crosses the day: low on the left, high at midday, low on the right.
    const high = dark ? 0 : Math.sin(Math.PI * clamp(sky.sun));
    const r = (wide ? Math.min(128, w * 0.16) : dark ? 84 : 92) * fit; // `besideMoon` above uses the wide size
    const across = Math.min(box!.width, 1080);
    const sun = {
      // On a wide screen the moon keeps to the right, off the hello: pale letters vanish on it.
      x: b.left + (wide ? (dark ? across - r * 1.1 : across * mix(0.5, 0.78, sky.sun)) : across * (dark ? 0.62 : mix(0.26, 0.7, sky.sun))),
      // On a phone the moon has only just come up, so it stays under your name.
      y: roof + (wide ? mix(4, -70, high) : dark ? 24 : mix(2, -46, high)) * fit,
      r,
    };
    const sky0 = { w, h: UP + foot + 6, scale };
    const sea0 = { w, h, scale };

    // How full each arch is. A quarter-full arch is a long way off; it never looks dead.
    const reach = Math.max(9, ...classes.map((c) => Math.min(30, -(c.gap ?? 0)) * 1.12));
    const level = (gap: number | null) => (hidden ? 0.8 : gap === null ? 0 : clamp(1 + Math.min(0, gap) / reach, 0.14, 1));
    const spill = (gap: number | null) => (hidden || gap === null || gap <= 0 ? 0 : (26 + Math.min(gap, 8) * 7.5) * fit);
    const x = (i: number) => b.left + i * b.pitch + (b.pitch - b.arch) / 2;

    const paths = classes.map((_, i) => archPath(x(i), b.arch, crown, base));
    const s = sprites(a, dark);
    const inside = new Bower(b.width, foot + 6, wallScale, 0, 0.09);
    const holes = new Path2D();
    paths.forEach((p) => holes.addPath(p));
    const over = new Bower(b.width, foot + 6, wallScale, 0, 0.12);
    classes.forEach((c, i) => {
      const full = level(c.gap) * tall;
      const top = base - full;
      if (full > 0)
        inside.scatter(s, Math.round((b.arch * full) / 58), 31 + i * 7, [x(i) - 3, top - 3, b.arch + 6, full + 8],
          (_x, y, r) => (y < top + 3 + r() * 10 ? null : clamp((base - y) / tall) * 0.6 + r() * 0.045));
      const o = spill(c.gap);
      if (o > 0) {
        const mid = x(i) + b.arch / 2;
        const [rx, ry] = [b.arch / 2 + o * 0.34, o * 0.82];
        const cy = crown + 14;
        over.scatter(s, Math.round(rx * ry * 0.052), 90 + i, [mid - rx, cy - ry, rx * 2, ry + 52], (px, py) => {
          if (py > cy) {
            const side = Math.abs(px - mid);
            return side > b.arch / 2 - 8 && side < b.arch / 2 + 4 + o * 0.1 && py < cy + 14 + o * 0.42 ? 0.78 + (0.1 * (py - cy)) / 40 : null;
          }
          return ((px - mid) / rx) ** 2 + ((py - cy) / ry) ** 2 < 1 ? 0.62 + 0.26 * Math.hypot((px - mid) / rx, (cy - py) / ry) : null;
        });
      }
    });
    inside.ready();
    over.ready();

    const tex = a.textures();
    tex.coast(shore.ys);
    const mirror = document.createElement("canvas");
    const gm = brush(mirror, w, h, 1);
    const gt = brush(document.createElement("canvas"), b.width, foot + 6, wallScale);

    const paintWall = (t: number) => {
      g1.clearRect(0, 0, b.width, foot + 6);
      const face = g1.createLinearGradient(0, roof, 0, foot);
      face.addColorStop(0, st.wall);
      face.addColorStop(1, st.low);
      g1.fillStyle = face;
      g1.fillRect(0, roof, b.width, foot + 6 - roof);
      g1.fillStyle = st.shade;
      g1.fillRect(0, roof + 9, b.width, 4.5);
      // Cut the arches out so the sky shows through, then shade the thickness of the wall.
      g1.globalCompositeOperation = "destination-out";
      paths.forEach((p) => g1.fill(p));
      g1.globalCompositeOperation = "source-over";
      classes.forEach((_, i) => {
        g1.save();
        g1.clip(paths[i]);
        // At night the arches are lit from inside, like lamps along a seafront.
        if (dark) {
          const lamp = g1.createLinearGradient(0, crown, 0, base);
          lamp.addColorStop(0, "#5a3fb0");
          lamp.addColorStop(1, "#c9a0ff");
          g1.fillStyle = lamp;
          g1.fillRect(x(i), crown, b.arch, tall);
        }
        const reveal = new Path2D();
        reveal.rect(x(i) - 2, crown - 2, b.arch + 4, tall + 4);
        reveal.addPath(archPath(x(i) + Math.min(7, b.arch * 0.09), b.arch, crown + 7, base + 40));
        g1.fillStyle = st.shade;
        g1.fill(reveal, "evenodd");
        g1.restore();
      });
      // The flowers inside, trimmed to the arches in one go. (Clipping every bloom left stripes on Android.)
      gt.globalCompositeOperation = "source-over";
      gt.clearRect(0, 0, b.width, foot + 6);
      inside.draw(gt, t);
      gt.globalCompositeOperation = "destination-in";
      gt.fill(holes);
      g1.drawImage(gt.canvas, 0, 0, b.width, foot + 6);
      g1.fillStyle = st.shade;
      g1.fillRect(0, base, b.width, 5.5);
      over.draw(g1, t);
      // Grain on a copy, then trimmed back to the wall's shape so the open sky stays clean.
      gt.globalCompositeOperation = "copy";
      gt.drawImage(cw, 0, 0, b.width, foot + 6);
      gt.globalCompositeOperation = "source-over";
      grain(gt, 0.1, 0, 0, b.width, foot + 6);
      gt.globalCompositeOperation = "destination-in";
      gt.drawImage(cw, 0, 0, b.width, foot + 6);
      g1.globalCompositeOperation = "copy";
      g1.drawImage(gt.canvas, 0, 0, b.width, foot + 6);
      g1.globalCompositeOperation = "source-over";
    };
    const reflect = () => {
      gm.clearRect(0, 0, w, h);
      gm.drawImage(cw, -(scroller.current?.scrollLeft ?? 0), 0, b.width, foot + 6);
      tex.mirror(mirror);
    };
    const paintSky = (rise: number) => {
      a.scene(g0, sky0, 0, { ...pal, uSun: [sun.x, UP + mix(foot, sun.y, rise)], uSunR: sun.r, uHz: UP + foot, uRot: 0.2 + (1 - rise) * 0.5, uRayA: pal.uRayA * mix(0.2, 1, rise) });
      grain(g0, 0.1, 0, 0, w, UP + foot + 6);
    };
    const paintSea = (time: number) => {
      g2.clearRect(0, 0, w, h);
      g2.save();
      g2.translate(0, -foot + 3);
      a.scene(g2, sea0, 1, { ...pal, uSun: [sun.x, roof], uSunR: sun.r, uHz: foot, T: time % 600, uFade: [size.shoreBottom + 22, h - 2], ...water.uniforms(time) }, tex, [foot - 3, h]);
      g2.restore();
      grain(g2, 0.1, 0, 6, w, size.shoreBottom + 18 - foot);
      if (shore.real) {
        const { x: dx, y: dy } = shore.today;
        g2.fillStyle = st.wall;
        g2.beginPath();
        g2.arc(dx, dy - foot + 3, 10.5, 0, Math.PI * 2);
        g2.fill();
        g2.fillStyle = "#f5257d";
        g2.beginPath();
        g2.arc(dx, dy - foot + 3, 7, 0, Math.PI * 2);
        g2.fill();
      }
    };
    const water = stirWater(el0, still, { top: foot, bottom: size.shoreBottom + 10 });
    const onScroll = () => reflect();
    const el = scroller.current;
    el?.addEventListener("scroll", onScroll, { passive: true });

    let settled = -1;
    return {
      intro: 2.9,
      fps: 24,
      replay: true,
      busy: water.busy,
      draw(t, time) {
        if (settled < 1) {
          if (settled < 0.72) paintSky(easeOut(t * 1.4));
          // Up from the ground at a steady climb, easing off as the last of it tumbles over the wall.
          // It waits for the screen to finish sliding in, so you see it from the first leaf.
          const k = clamp((t - 0.13) / 0.87);
          paintWall(1 - Math.pow(1 - k, 1.55));
          reflect();
          settled = t;
        }
        paintSea(time);
      },
      free() {
        el?.removeEventListener("scroll", onScroll);
        water.free();
        tex.free();
      },
    };
  });

  // The night/dawn/day sky colors sit under the canvas, so nothing flashes white before it paints.
  const empty = classes.length === 0;
  return (
    <div ref={host} className="scene absolute inset-x-0 z-0" style={{ height: size.h }} data-scene="home">
      <canvas ref={back} aria-hidden className="absolute left-0 w-full" style={{ top: -UP, height: UP + size.foot + 6 }} />
      <div ref={scroller} className="no-bar absolute inset-x-0 top-0 overflow-x-auto overflow-y-hidden" style={{ height: size.foot + 6 }}>
        <div className="relative" style={{ width: b?.width ?? "100%", height: size.foot + 6 }}>
          <canvas ref={wall} aria-hidden className="absolute left-0 top-0" style={{ width: b?.width, height: size.foot + 6 }} />
          {b && !empty && (
            <ul className="absolute inset-x-0 z-10" style={{ top: size.crown }}>
              {classes.map((c, i) => (
                <li key={c.id} className="absolute" style={{ left: b.left + i * b.pitch, width: b.pitch, height: size.foot - size.crown }}>
                  <button
                    type="button"
                    onClick={() => onOpen(c.id)}
                    aria-label={`Open ${c.name}: ${c.gap === null ? "no grades yet" : `${Math.abs(c.gap).toFixed(1)} points ${c.gap < 0 ? "below" : "above"} your goal`}`}
                    className="arch-button group flex size-full flex-col items-center justify-end rounded-t-full"
                  >
                    <ArchLabel name={c.name} gap={c.gap} wide={b.pitch > 120} height={size.foot - size.base - 6} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
      <canvas ref={front} aria-hidden className="pointer-events-none absolute left-0 w-full" style={{ top: size.foot - 3, height: size.h - size.foot + 6 }} />
      {children}
    </div>
  );
}

/** "AP World History" is "AP World" under a narrow arch: whole words, as many as fit. */
export function shortName(name: string, room = 11): string {
  const words = name.split(/\s+/).filter(Boolean);
  while (words.length > 1 && words.join(" ").length > room) words.pop();
  return words.join(" ");
}

function ArchLabel({ name, gap, wide, height }: { name: string; gap: number | null; wide: boolean; height: number }) {
  return (
    <span className="block w-full px-0.5 text-center" style={{ height }}>
      <span className={cx("block truncate pt-1 font-semibold leading-tight tracking-[-0.01em] text-ink", wide ? "text-[15px]" : "text-[12.5px]")}>{wide ? name : shortName(name)}</span>
      <span className={cx("poster pv mt-0.5 inline-block leading-none", wide ? "text-[34px]" : "text-[27px]", gap !== null && gap > 0 ? "text-bloom" : "text-ink")}>
        {gap === null ? "new" : signed(gap)}
      </span>
    </span>
  );
}

/** A greeting, then your name as big as the page allows: each line is sized to fill its own width. */
export function NameTitle({ hello, name, maxHeight }: { hello: string; name: string; maxHeight: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [size, setSize] = useState<[number, number]>([44, 84]);
  useEffect(() => {
    const el = ref.current?.parentElement;
    if (!el) return;
    let live = true;
    const measure = () => {
      if (!live || !ref.current) return;
      const g = document.createElement("canvas").getContext("2d")!;
      g.font = `100px ${getComputedStyle(ref.current).fontFamily}`;
      const room = el.clientWidth * 0.965;
      const fit = (s: string) => room / Math.max(0.1, g.measureText(s.toUpperCase()).width / 100);
      const small = Math.min(fit(hello), 60);
      setSize([small, Math.max(small * 0.8, Math.min(fit(name), maxHeight / 0.88 - small, 190))].map((v) => Math.floor(v * 10) / 10) as [number, number]);
    };
    measure();
    void document.fonts.ready.then(measure);
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => {
      live = false;
      ro.disconnect();
    };
  }, [hello, name, maxHeight]);
  return (
    <span ref={ref} className="poster block uppercase" style={{ lineHeight: 0.88 }}>
      <span className="block whitespace-nowrap" style={{ fontSize: size[0] }}>{hello} </span>
      <span className="block truncate pb-[0.02em]" style={{ fontSize: size[1] }}>{name}</span>
    </span>
  );
}

/** Lettering sized to fill its line: one line, or two when that lets it be bigger. */
export function FitTitle({ text, max, maxHeight, className }: { text: string; max: number; maxHeight: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [fit, setFit] = useState<{ size: number; lines: string[] }>({ size: max * 0.6, lines: [text] });
  useEffect(() => {
    const el = ref.current?.parentElement;
    if (!el) return;
    let live = true;
    const measure = () => {
      if (!live || !ref.current) return;
      const g = document.createElement("canvas").getContext("2d")!;
      g.font = `100px ${getComputedStyle(ref.current).fontFamily}`;
      const room = el.clientWidth * 0.965; // the letters are spaced a hair apart
      const words = text.split(/\s+/).filter(Boolean);
      const wide = (s: string) => g.measureText(s.toUpperCase()).width / 100;
      const options = [[words.join(" ")]];
      for (let i = 1; i < words.length; i++) options.push([words.slice(0, i).join(" "), words.slice(i).join(" ")]);
      const sized = options.map((lines) => ({
        lines, size: Math.min(max, room / Math.max(0.1, ...lines.map(wide)), maxHeight / (lines.length * 0.9)),
      }));
      // Two lines only when it's clearly bigger than one.
      const one = sized[0];
      const two = sized.slice(1).reduce((p, c) => (c.size > p.size + 0.5 ? c : p), one);
      const best = two.size > one.size * 1.18 ? two : one;
      setFit({ size: Math.floor(best.size * 10) / 10, lines: best.lines });
    };
    measure();
    void document.fonts.ready.then(measure);
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => {
      live = false;
      ro.disconnect();
    };
  }, [text, max, maxHeight]);
  return (
    <span ref={ref} className={cx("poster block uppercase", className)} style={{ fontSize: fit.size, lineHeight: 0.9 }}>
      {fit.lines.map((l, i) => <span key={i} className="block truncate pb-[0.02em]">{l}{i < fit.lines.length - 1 ? " " : ""}</span>)}
    </span>
  );
}
