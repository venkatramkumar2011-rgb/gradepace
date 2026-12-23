"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { clipName, fitNames, wrapName, type Measure } from "@/lib/fitText";
import { shoreline, type GradePoint } from "@/lib/gradeHistory";
import { cx } from "../ui";
import { archPath, Bower, clamp, grain, mix, sprites } from "./flora";
import { artist, pane } from "./gl";
import { STUCCO, paletteFor } from "./palettes";
import { raiseSky, todayDot, UP } from "./sky";
import { brush, CALM, useBox, useLive } from "./useLive";
import { stirWater } from "./water";

export interface ArcadeClass {
  id: string;
  name: string;
  /** Points above (+) or below (-) the goal. Null with no grades yet. */
  gap: number | null;
}

/** Heights in the picture, top to bottom, in CSS px. The sky also runs UP px above it, behind banners. */
const TALL = { roof: 212, crown: 238, base: 408, foot: 478, shoreTop: 500, shoreBottom: 548, h: 612 };
/** The same picture on a phone lying on its side. */
const LOW: typeof TALL = { roof: 92, crown: 112, base: 222, foot: 286, shoreTop: 304, shoreBottom: 344, h: 404 };
/** With more than one floor: how tall each floor's arches and names are, and the wall between floors. */
const FLOOR = { arch: [72, 100], name: [60, 68], wall: [14, 20] } as const;

export interface HomeSize {
  /** Top of the wall, and the ground it stands on. */
  roof: number;
  foot: number;
  /** Each floor from the top down: the top of its arches, their bottom, and the bottom of the names under them. */
  floors: { crown: number; base: number; foot: number }[];
  shoreTop: number;
  shoreBottom: number;
  h: number;
  /** 1 on most screens, less on a low one. */
  fit: number;
}

/** How tall to build it: whole on most screens, lower on a short one so the shore still fits on it, and taller with every extra floor. */
export function homeSize(short: number | null, floors = 1): HomeSize {
  const k = short === null ? 1 : clamp((short - 400) / 300);
  const one = Object.fromEntries(Object.entries(TALL).map(([name, v]) => [name, Math.round(mix(LOW[name as keyof typeof TALL], v, k))])) as typeof TALL;
  const fit = (one.base - one.roof) / (TALL.base - TALL.roof);
  const all = [{ crown: one.crown, base: one.base, foot: one.foot }];
  if (floors > 1) {
    const [arch, name, wall] = [FLOOR.arch, FLOOR.name, FLOOR.wall].map(([lo, hi]) => Math.round(mix(lo, hi, k)));
    all.length = 0;
    for (let i = 0, y = one.crown; i < floors; i++, y += arch + name + wall) all.push({ crown: y, base: y + arch, foot: y + arch + name });
  }
  const foot = all[all.length - 1].foot;
  const down = foot - one.foot;
  return { roof: one.roof, foot, floors: all, shoreTop: one.shoreTop + down, shoreBottom: one.shoreBottom + down, h: one.h + down, fit };
}
/** How wide the hello can be on a wide screen at night, so it stops before the moon. */
export const besideMoon = (size: HomeSize) => `min(48rem, 100% - min(282px, 35.2vw) * ${size.fit.toFixed(3)} - 12px)`;

export const signed = (v: number, decimals = 1) => {
  const n = v.toFixed(decimals);
  return Number(n) === 0 ? "0" : `${v > 0 ? "+" : "−"}${n.replace("-", "")}`;
};

/** Where the arches stand, and how their names are set. */
export interface Arcade {
  /** How many arches each floor has, top floor first. */
  floors: number[];
  names: { size: number; lines: string[] }[];
}

/** The slimmest an arch and its name can be, on a phone and on a wide screen. */
const SLIM = { phone: 70, wide: 92 };
const SIZES = [15, 14, 13.5, 13, 12.5, 12, 11.5];

/**
 * Arranges the classes over as few floors as it can without crowding: every name is written
 * out in full, on two lines if it needs them. Upper floors get the extra arch, so the ground
 * floor's are the widest, the way buildings like this are.
 */
export function arrange(names: string[], width: number, measure: Measure): Arcade {
  const n = Math.max(1, names.length);
  const slim = width < 500 ? SLIM.phone : SLIM.wide;
  const split = (rows: number) => Array.from({ length: rows }, (_, i) => Math.floor(n / rows) + (i < n % rows ? 1 : 0));
  const most = Math.ceil(n / 3); // never fewer than three to a full floor
  let rows = Math.max(1, Math.min(most, Math.ceil(n / Math.max(3, Math.floor(width / slim)))));
  // On more than one floor the numbers need the height that bigger names would take.
  const fit = (r: number) => fitNames(names, width / Math.ceil(n / r) - 6, r > 1 && width < 500 ? SIZES.slice(2) : SIZES, 2, measure);
  let set = fit(rows);
  // A long word that won't fit under a slim arch gets a wider one. Only a floor more, though: three lines beat a tower.
  if (!set && rows < most) {
    set = fit(rows + 1);
    if (set) rows += 1;
  }
  const room = width / Math.ceil(n / rows) - 6;
  return {
    floors: split(rows),
    names: names.map((name, i) => {
      if (set) return { size: set.size, lines: set.lines[i] };
      for (const size of [12, 11.5, 11, 10.5, 10]) {
        const lines = wrapName(name, room, size > 11 ? 2 : 3, (t) => measure(t, size));
        if (lines) return { size, lines };
      }
      return { size: 10.5, lines: clipName(name, room, 3, (t) => measure(t, 10.5)) };
    }),
  };
}

/** Works out the arcade for these classes as wide as the screen's column, again once the fonts are in. */
export function useArcade(names: string[], width: number): Arcade {
  const [fonts, setFonts] = useState(false);
  useEffect(() => {
    let live = true;
    void document.fonts.ready.then(() => { if (live) setFonts(true); });
    return () => {
      live = false;
    };
  }, []);
  const key = names.join("\n");
  return useMemo(() => {
    const list = key ? key.split("\n") : [];
    if (width < 1) return { floors: [Math.max(1, list.length)], names: list.map((n) => ({ size: 12.5, lines: [n] })) };
    const g = document.createElement("canvas").getContext("2d")!;
    const family = getComputedStyle(document.body).fontFamily;
    // The labels are set a hair tight (-0.01em); a little is left over so nothing touches.
    return arrange(list, width, (t, size) => {
      g.font = `600 ${size}px ${family}`;
      return g.measureText(t).width + size * 0.1;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `fonts`: measure again with the real letters
  }, [key, width, fonts]);
}

interface Bay { floor: number; left: number; pitch: number; arch: number }

/** Each class's place: its floor, and the stretch of the text column it has there. */
const bays = (floors: number[], column: { left: number; width: number }): Bay[] =>
  floors.flatMap((n, floor) => {
    const pitch = column.width / Math.max(1, n);
    return Array.from({ length: n }, (_, i) => ({ floor, left: column.left + i * pitch, pitch, arch: Math.min(pitch * 0.84, 156) }));
  });

/**
 * Home's picture: a white arcade on the shore with the sun behind it, as high as it
 * is outside. Each class is an arch, and every time you come home bougainvillea grows
 * up it from the ground: full to the top is your goal, and flowers spilling over the
 * wall are points to spare. The coastline in front is your average over the term,
 * with a pink dot on today. More classes than fit side by side get another floor.
 */
export function HomeScene({ classes, arcade, history, average, today, hidden, column, size, onOpen, children }: {
  classes: ArcadeClass[];
  arcade: Arcade;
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
  /** Back to front: the shade inside the arches, the flowers in them, the wall with holes for both, and what spills over it. */
  const shade = useRef<HTMLCanvasElement>(null);
  const grown = useRef<HTMLCanvasElement>(null);
  const wall = useRef<HTMLCanvasElement>(null);
  const spilled = useRef<HTMLCanvasElement>(null);
  const front = useRef<HTMLDivElement>(null);
  const box = useBox(host, column);

  const places = box && bays(arcade.floors, box);
  const shore = useMemo(
    () => (box ? shoreline(hidden ? [] : history, {
      width: box.w, top: size.shoreTop, bottom: size.shoreBottom, today, now: hidden ? null : average,
      todayX: Math.min(box.left + box.width * 0.72, box.w - 60),
    }) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `size` is a new object every time; its height says which one it is
    [box, history, average, today, hidden, size.h, size.foot],
  );
  const look = JSON.stringify([classes.map((c) => c.gap), history.length, average, hidden, box, arcade.floors, size.h]);

  useLive(host, "home", look, ({ w, scale, dark, sky, paper, still, opening, host: el0 }) => {
    const [cb, cs, cg, cw, co, slot] = [back.current, shade.current, grown.current, wall.current, spilled.current, front.current];
    if (!cb || !cs || !cg || !cw || !co || !slot || !places || !box || !shore) return null;
    const a = artist();
    const pal = paletteFor("gold", { sky, paper });
    const st = STUCCO[sky.time];
    const { roof, foot, floors, h, fit } = size;
    const top = floors[0];
    const wide = w >= 640;
    // The sun crosses the picture as it crosses the day: low on the left, high at midday, low on the right.
    const high = dark ? 0 : Math.sin(Math.PI * clamp(sky.sun));
    const r = (wide ? Math.min(128, w * 0.16) : dark ? 84 : 92) * fit; // `besideMoon` above uses the wide size
    const across = Math.min(box.width, 1080);
    const sun = {
      // On a wide screen the moon keeps to the right, off the hello: pale letters vanish on it.
      x: box.left + (wide ? (dark ? across - r * 1.1 : across * mix(0.5, 0.78, sky.sun)) : across * (dark ? 0.62 : mix(0.26, 0.7, sky.sun))),
      // On a phone the moon has only just come up, so it stays under your name.
      y: roof + (wide ? mix(4, -70, high) : dark ? 24 : mix(2, -46, high)) * fit,
      r,
    };
    const stop = raiseSky(cb, { w, h: UP + foot + 6, scale }, { ...pal, uSun: [sun.x, UP + sun.y], uSunR: sun.r, uHz: UP + foot }, opening ? { by: top.foot - sun.y, seconds: 2 } : null);

    // How full each arch is. A quarter-full arch is a long way off; it never looks dead.
    const reach = Math.max(9, ...classes.map((c) => Math.min(30, -(c.gap ?? 0)) * 1.12));
    const level = (gap: number | null) => (hidden ? 0.8 : gap === null ? 0 : clamp(1 + Math.min(0, gap) / reach, 0.14, 1));
    const arches = places.slice(0, classes.length).map((p, i) => ({ ...p, ...floors[p.floor], x: p.left + (p.pitch - p.arch) / 2, gap: classes[i].gap, i }));
    /** Flowers over the wall. Between floors there's only room for a tuft, or it would cover the numbers above. */
    const spill = (gap: number | null, floor: number) => {
      const o = hidden || gap === null || gap <= 0 ? 0 : (26 + Math.min(gap, 8) * 7.5) * fit;
      return floor > 0 ? Math.min(o, 15) : o;
    };
    const lip = (floor: number) => (floor > 0 ? 24 : 14);

    // The wall and the shade inside its arches hold still, so they're painted once.
    const g1 = brush(cw, w, foot + 6, scale);
    const face = g1.createLinearGradient(0, roof, 0, foot);
    face.addColorStop(0, st.wall);
    face.addColorStop(1, st.low);
    g1.fillStyle = face;
    g1.fillRect(0, roof, w, foot + 6 - roof);
    g1.fillStyle = st.shade;
    g1.fillRect(0, roof + 9, w, 4.5);
    floors.forEach((f) => g1.fillRect(0, f.base, w, 5.5));
    grain(g1, 0.1, 0, roof, w, foot + 6 - roof);
    g1.globalCompositeOperation = "destination-out";
    arches.forEach((p) => g1.fill(archPath(p.x, p.arch, p.crown, p.base)));
    g1.globalCompositeOperation = "source-over";
    const gs = brush(cs, w, foot + 6, scale);
    arches.forEach((p) => {
      const tall = p.base - p.crown;
      // At night the arches are lit from inside, like lamps along a seafront.
      if (dark) {
        const lamp = gs.createLinearGradient(0, p.crown, 0, p.base);
        lamp.addColorStop(0, "#5a3fb0");
        lamp.addColorStop(1, "#c9a0ff");
        gs.fillStyle = lamp;
        gs.fillRect(p.x, p.crown, p.arch, tall);
      }
      const reveal = new Path2D();
      reveal.rect(p.x, p.crown, p.arch, tall);
      reveal.addPath(archPath(p.x + Math.min(7, p.arch * 0.09), p.arch, p.crown + 7, p.base + 40));
      gs.save();
      gs.beginPath();
      gs.rect(p.x, p.crown, p.arch, tall);
      gs.clip();
      gs.fillStyle = st.shade;
      gs.fill(reveal, "evenodd");
      gs.restore();
    });

    // The flowers grow behind the wall, which hides whatever sticks out of the arches, and then over the top of it.
    // Each floor is a mass of its own, so every frame only touches the rows where something is opening.
    const s = sprites(a, dark);
    const g2 = brush(cg, w, foot + 6, scale);
    const g3 = brush(co, w, foot + 6, scale);
    const late = floors.length > 1 ? 0.1 : 0; // upper floors start a moment after the ground floor
    const inside: Bower[] = [];
    const over: Bower[] = [];
    floors.forEach((f, row) => {
      const mine = arches.filter((p) => p.floor === row);
      const tall = f.base - f.crown;
      const wait = late * (floors.length - 1 - row);
      const within = new Bower(w, tall + 56, scale, 0, 0.09, f.crown - 28);
      const most = Math.max(0, ...mine.map((p) => spill(p.gap, row)));
      const from = Math.floor(f.crown + lip(row) - most * 0.82 - 28);
      const above = most > 0 ? new Bower(w, f.crown + lip(row) + 84 - from, scale, 0, 0.12, from) : null;
      mine.forEach((p) => {
        const full = level(p.gap) * tall;
        const tip = f.base - full;
        if (full > 0)
          within.scatter(s, Math.round((p.arch * full) / 58), 31 + p.i * 7, [p.x - 3, tip - 3, p.arch + 6, full + 8],
            (_x, y, rnd) => (y < tip + 3 + rnd() * 10 ? null : wait + clamp((f.base - y) / tall) * 0.6 + rnd() * 0.045));
        const o = spill(p.gap, row);
        if (o > 0 && above) {
          const mid = p.x + p.arch / 2;
          const [rx, ry] = [p.arch / 2 + o * 0.34, o * 0.82];
          const cy = f.crown + lip(row);
          above.scatter(s, Math.round(rx * ry * 0.052), 90 + p.i, [mid - rx, cy - ry, rx * 2, ry + 52], (px, py) => {
            if (py > cy) {
              const side = Math.abs(px - mid);
              return side > p.arch / 2 - 8 && side < p.arch / 2 + 4 + o * 0.1 && py < cy + 14 + o * 0.42 ? wait + 0.78 + (0.1 * (py - cy)) / 40 : null;
            }
            return ((px - mid) / rx) ** 2 + ((py - cy) / ry) ** 2 < 1 ? wait + 0.62 + 0.26 * Math.hypot((px - mid) / rx, (cy - py) / ry) : null;
          });
        }
      });
      within.ready();
      inside.push(within);
      if (above) {
        above.ready();
        over.push(above);
      }
    });

    const water = pane(slot, 1, { w, h, scale }, [foot - 3, h]);
    water.coast(shore.ys);
    const dot = shore.real ? todayDot(slot, shore.today.x, shore.today.y - foot + 3, st.wall) : null;
    const mirror = document.createElement("canvas");
    const gm = brush(mirror, w, h, 0.5);
    const layers = [cs, cg, cw, co];
    const reflect = () => {
      gm.clearRect(0, 0, w, h);
      for (const c of layers) if (c.width > 1) gm.drawImage(c, 0, 0, w, foot + 6);
      water.mirror(mirror);
    };
    /** Everything has grown: from here on it's one picture, which costs nothing to scroll. */
    const finish = () => {
      g1.globalCompositeOperation = "destination-over";
      g1.drawImage(cg, 0, 0, w, foot + 6);
      g1.drawImage(cs, 0, 0, w, foot + 6);
      g1.globalCompositeOperation = "source-over";
      g1.drawImage(co, 0, 0, w, foot + 6);
      for (const c of [cs, cg, co]) c.width = 1;
    };

    const stir = stirWater(el0, still, { top: foot, bottom: size.shoreBottom + 10 });
    let settled = -1;
    let mirrored = -1;
    return {
      intro: 2.9,
      fps: CALM,
      busy: stir.busy,
      draw(t, time) {
        if (settled < 1) {
          // Up from the ground at a steady climb, easing off as the last of it tumbles over the wall.
          // It waits for the screen to finish sliding in, so you see it from the first leaf.
          const k = clamp((t - 0.13) / 0.87);
          const up = 1 - Math.pow(1 - k, 1.55);
          inside.forEach((b) => b.grow(g2, up));
          over.forEach((b) => b.grow(g3, up));
          settled = t;
          if (t >= 1) finish();
          // The sea shows the flowers too. A few times a second is plenty for a reflection.
          if (t >= 1 || mirrored < 0 || t - mirrored > 0.06) {
            reflect();
            mirrored = t;
          }
        }
        water.draw({ ...pal, uSun: [sun.x, roof], uSunR: sun.r, uHz: foot, T: time % 600, uFade: [size.shoreBottom + 22, h - 2], ...stir.uniforms(time) });
      },
      free() {
        stop();
        stir.free();
        water.free();
        dot?.free();
      },
    };
  }, { replay: true });

  // The night/dawn/day sky colors sit under the canvas, so nothing flashes white before it paints.
  const picture = { height: size.foot + 6 };
  const layer = "pointer-events-none absolute left-0 top-0 w-full";
  const deepest = arcade.floors.map((n, row) => {
    const from = arcade.floors.slice(0, row).reduce((x, y) => x + y, 0);
    return Math.max(1, ...arcade.names.slice(from, from + n).map((l) => l.lines.length));
  });
  return (
    <div ref={host} className="scene absolute inset-x-0 z-0" style={{ height: size.h }} data-scene="home">
      <div aria-hidden className="absolute inset-x-0 overflow-hidden" style={{ top: -UP, height: UP + size.foot + 6 }}><canvas ref={back} className="size-full" /></div>
      <canvas ref={shade} aria-hidden className={layer} style={picture} />
      <canvas ref={grown} aria-hidden className={layer} style={picture} />
      <canvas ref={wall} aria-hidden className={layer} style={picture} />
      <canvas ref={spilled} aria-hidden className={layer} style={picture} />
      {places && classes.length > 0 && (
        <ul>
          {classes.map((c, i) => {
            const p = places[i];
            const f = p && size.floors[p.floor];
            if (!f) return null;
            return (
              <li key={c.id} className="absolute z-10" style={{ left: p.left, width: p.pitch, top: f.crown, height: f.foot - f.crown }}>
                <button
                  type="button"
                  onClick={() => onOpen(c.id)}
                  aria-label={`Open ${c.name}: ${c.gap === null ? "no grades yet" : `${Math.abs(c.gap).toFixed(1)} points ${c.gap < 0 ? "below" : "above"} your goal`}`}
                  className="arch-button group flex size-full flex-col items-center justify-end rounded-t-full"
                >
                  <ArchLabel name={arcade.names[i]} rows={deepest[p.floor]} gap={c.gap} wide={p.pitch > 120} height={f.foot - f.base - 6} />
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <div ref={front} aria-hidden className="pointer-events-none absolute inset-x-0" style={{ top: size.foot - 3, height: size.h - size.foot + 3 }} />
      {children}
    </div>
  );
}

/** A class's name, whole, over how far it is from its goal. `rows`: the most lines a name on this floor has, so the numbers line up. */
function ArchLabel({ name, rows, gap, wide, height }: { name: Arcade["names"][number]; rows: number; gap: number | null; wide: boolean; height: number }) {
  const line = name.size * 1.12;
  const number = Math.min(wide ? 34 : 27, height - rows * line - 5);
  return (
    <span className="flex w-full flex-col items-center text-center" style={{ height }}>
      <span className="flex flex-col justify-center pt-[3px] font-semibold tracking-[-0.01em] text-ink" style={{ fontSize: name.size, lineHeight: `${line}px`, minHeight: rows * line + 3 }}>
        {name.lines.map((l, i) => <span key={i} className="block whitespace-nowrap">{l}</span>)}
      </span>
      <span className={cx("poster pv mt-0.5 leading-none", gap !== null && gap > 0 ? "text-bloom" : "text-ink")} style={{ fontSize: number }}>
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
      setSize([small, Math.max(24, Math.min(fit(name), maxHeight / 0.88 - small, 190))].map((v) => Math.floor(v * 10) / 10) as [number, number]);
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
