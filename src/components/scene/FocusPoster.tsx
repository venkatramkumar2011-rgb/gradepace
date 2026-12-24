"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { cx } from "../ui";
import { Bower, clamp, climb, easeOut, FLOWERS, mix, smooth, spring, sprites } from "./flora";
import { artist, pane, type Uniforms } from "./gl";
import { posterFor } from "./palettes";
import { brush, CALM, lessMotion, useLive } from "./useLive";
import { stirWater } from "./water";

/** Tanker's measurements, as shares of its font size. */
interface Lettering { digit: number; plus: number; colon: number; cap: number; drop: number; family: string }

function useLettering(): Lettering | null {
  const [m, setM] = useState<Lettering | null>(null);
  useEffect(() => {
    let live = true;
    const family = `${getComputedStyle(document.documentElement).getPropertyValue("--font-tanker").trim() || "sans-serif"}, sans-serif`;
    const measure = () => {
      if (!live) return;
      const g = document.createElement("canvas").getContext("2d")!;
      g.font = `100px ${family}`;
      const wide = (t: string) => g.measureText(t).width / 100;
      const o = g.measureText("0");
      const [up, down] = [o.fontBoundingBoxAscent / 100, o.fontBoundingBoxDescent / 100];
      const cap = o.actualBoundingBoxAscent / 100;
      setM({ digit: Math.max(...[..."0123456789"].map(wide)), plus: wide("+"), colon: wide(":"), cap, drop: (1 - up - down) / 2 + up - cap, family });
    };
    void document.fonts.load(`100px ${family}`).catch(() => undefined).then(measure);
    return () => {
      live = false;
    };
  }, []);
  return m;
}

const LINE_GAP = 0.05;
const advance = (m: Lettering, c: string) => (c === "+" ? m.plus : c === ":" ? m.colon : m.digit);

/**
 * Focus's picture, full bleed: the time in letters as big as the screen, standing in
 * the sea with the sun behind them. Each ray is a slice of the session and lights up as
 * it passes, a flower grows up through the numbers and opens, and bougainvillea climbs
 * the edges until it meets at the top.
 */
export function FocusPoster({ id, w, h, mid = w / 2, span = w, pad = 0, top, horizon, shore, text, rays, lit, bloom, grow, sunUp = 1, className }: {
  id: string;
  w: number;
  h: number;
  /** Where everything stands across the picture, and how much room there is for it. The middle and all of it, unless something is beside it. */
  mid?: number;
  span?: number;
  /** Extra sky above the top edge, for behind a phone's clock. */
  pad?: number;
  /** The letters stand between here and the waterline. */
  top: number;
  horizon: number;
  /** Where the sea meets the sand. Past the bottom edge, it's all sea. */
  shore: number;
  /** One or two lines of digits, or one with a colon. */
  text: string[];
  /** How many rays there are. */
  rays: number;
  /** How much of the time has passed, 0 to 1. */
  lit: number;
  /** How far the bougainvillea has climbed, 0 to 1. */
  bloom: number;
  /** How far the flower has grown, 0 to 1. */
  grow: number;
  /** How far the sun has come up, 0 to 1. */
  sunUp?: number;
  className?: string;
}) {
  const host = useRef<HTMLDivElement>(null);
  const back = useRef<HTMLDivElement>(null);
  const sea = useRef<HTMLDivElement>(null);
  const flower = useRef<HTMLCanvasElement>(null);
  const vines = useRef<HTMLCanvasElement>(null);
  const type = useLettering();

  // The biggest the letters can be: to the edges, or as tall as the space.
  const n = text.length;
  const wide = text[0].length > 3 ? Math.min(span - 72, 860) : Math.min(span - 36, 600);
  const longest = type ? Math.max(...text.map((t) => [...t].reduce((x, c) => x + advance(type, c), 0))) : 1;
  const size = type ? Math.min(wide / longest, (horizon + 5 - top) / (n * type.cap + (n - 1) * LINE_GAP)) : 0;
  const cap = type ? type.cap * size : 0;
  const first = horizon + 5 - (n * cap + (n - 1) * LINE_GAP * size);

  const live = useRef({ lit, bloom, grow, rays, sunUp, text });
  useEffect(() => {
    live.current = { lit, bloom, grow, rays, sunUp, text };
  });
  // With motion off the picture is still, so it's drawn again as each ray fills.
  const step = typeof window !== "undefined" && lessMotion() ? `${rays}-${Math.floor(lit * rays)}-${text.join()}-${grow.toFixed(2)}` : "";

  useLive(host, id, JSON.stringify([w, h, mid, span, pad, Math.round(top), Math.round(horizon), Math.round(shore), n, Math.round(size), step]), ({ scale, dark, sky, paper, still, host: el }) => {
    const [cb, cs, cf, cv] = [back.current, sea.current, flower.current, vines.current];
    if (!cb || !cs || !cf || !cv || !type || w < 80 || h < 160 || horizon < 60) return null;
    const pal = posterFor({ sky, paper });
    const s = sprites(artist(), dark);
    const seaTop = horizon - 6;
    // The sky changes as often as the sea while rays light up or fan round, so both go straight to the screen.
    const air = pane(cb, 2, { w, h: pad + horizon + 8, scale });
    const water = pane(cs, 1, { w, h, scale }, [seaTop, h]);
    water.coast(Array.from({ length: 33 }, (_, i) => shore + 7 * Math.sin((i / 32) * w * 0.012 + 0.7)));
    const g3 = brush(cv, w, h, scale);
    const mirror = document.createElement("canvas");
    const gm = brush(mirror, w, h, 0.5);

    // Never so wide that the flower hides short numbers.
    const across = Math.min(span, 620, (horizon - top) * 1.5);
    const sun = { x: mid, r: Math.min(across * 0.36, (horizon - top) * 0.46) };
    const sunY = (up: number) => mix(horizon + sun.r * 0.25, Math.max(top + sun.r * 0.7, horizon - (horizon - top) * 0.56), up);
    // The flower stands in the water a little way out from the horizon.
    const base = { x: mid, y: horizon + Math.min(54, (Math.min(shore, h) - horizon) * 0.26) };
    const headUp = (g: number) => mix(horizon - 8, n > 1 ? first + cap + size * LINE_GAP * 0.5 : horizon - cap * 0.34, g);
    const headR = (g: number) => across * mix(0.085, n > 1 ? 0.155 : 0.13, g);
    const box = { x: base.x - across * 0.42, y: Math.max(0, headUp(1) - headR(1) * 1.5), w: across * 0.84, h: 0 };
    box.h = base.y + 14 - box.y;
    const g2 = brush(cf, box.w, box.h, scale);
    Object.assign(cf.style, { left: `${box.x}px`, top: `${box.y}px`, width: `${box.w}px`, height: `${box.h}px`, transformOrigin: `50% ${((base.y - box.y) / box.h) * 100}%` });
    const ring = new Float32Array(12);
    ring.set([base.x, base.y, 1]);

    // The bougainvillea is an arch as wide as the screen, so it frames everything.
    const phone = w <= 640;
    const slim = phone || h <= 700; // on a short screen the controls come close to the edge
    const tip = slim ? 11 : 20;
    const petals = slim ? 1.05 : 1.25;
    // It hangs above the numbers, and its shoulders pass outside them and stop at the sea.
    const crown = Math.min(phone ? Math.max(30, top - 104) : 26, first - tip - 14 * petals);
    const longLine = Math.max(...live.current.text.map((l) => [...l].reduce((x, c) => x + advance(type, c), 0)));
    const [beside, above] = [(w - size * longLine) / 2 + 4, first - crown];
    const loose = beside + above - tip;
    const clear = loose + Math.sqrt(Math.max(0, loose * loose - beside * beside - above * above + tip * tip));
    const arch = { x: -4, w: w + 8, crown, base: h + 6, round: Math.max(40, Math.min(horizon - crown, clear)) };
    const vine = new Bower(w, h, scale, 0, 0.12);
    climb(vine, s, arch, Math.round(phone ? w * 0.5 + h * 0.34 : w * 0.9 + h * 0.7), 23, {
      deep: slim ? 25 : 44, tip, size: petals, full: true,
      foot: shore < h ? (phone ? 150 : 190) : 0, // sand at the bottom means the page goes on from here
    });
    vine.ready();

    const paintSky = (shown: number, count: number, up: number) =>
      air.draw({
        ...pal, uSun: [sun.x, pad + sunY(up)], uSunR: sun.r, uHz: pad + horizon, uRayN: count, uLit: shown,
        uRing0: sun.r + 9, uRing1: Math.hypot(Math.max(mid, w - mid), horizon) * 1.05, uFaint: 2,
      });

    // The flower opens in small steps, each painted once at full size, so growing it only moves pictures around.
    const STEPS = 14;
    const R = headR(1);
    const open: (HTMLCanvasElement | undefined)[] = [];
    const bake = (r: number, u: Uniforms) => {
      const g = brush(document.createElement("canvas"), r * 2.8, r * 2.8, scale);
      artist().flower(g, r * 1.4, r * 1.4, r, scale, u);
      return g.canvas;
    };
    const head = (o: number) => {
      const i = Math.round(clamp(o) * STEPS);
      return (open[i] ??= bake(R, { ...FLOWERS.anemone, O: Math.max(0.12, i / STEPS), Sd: 3, Lt: [-0.5, 0.8], Dim: dark ? 0.1 : 0 }));
    };
    const leaves = [
      { img: bake(across * 0.26, { ...FLOWERS.leaf, Wd: 0.17, Rt: -1.02, Sd: 2, Dim: dark ? 0.18 : 0 }), r: across * 0.26, x: -2, y: -across * 0.03, least: 0.35 },
      { img: bake(across * 0.23, { ...FLOWERS.leaf, Wd: 0.17, Rt: 0.95, Sd: 5, Dim: dark ? 0.18 : 0 }), r: across * 0.23, x: 1, y: -across * 0.05, least: 0.3 },
    ];
    const stamp = (img: HTMLCanvasElement, x: number, y: number, r: number) => g2.drawImage(img, x - r * 1.4, y - r * 1.4, r * 2.8, r * 2.8);
    const paintFlower = (g: number) => {
      g2.clearRect(0, 0, box.w, box.h);
      g2.save();
      g2.translate(-box.x, -box.y);
      const [hx, hy, r] = [base.x, headUp(g), headR(g)];
      const thick = across * 0.02;
      const side = smooth(0, 0.6, g);
      const leaf = (l: (typeof leaves)[number]) => stamp(l.img, base.x + l.x, base.y + l.y, l.r * mix(l.least, 1, side));
      const line = (width: number, color: string | CanvasGradient, dx: number) => {
        g2.strokeStyle = color;
        g2.lineWidth = width;
        g2.lineCap = "round";
        g2.beginPath();
        g2.moveTo(base.x + dx, base.y + 2);
        g2.quadraticCurveTo(base.x - across * 0.03 + dx, mix(base.y, hy, 0.5), hx + dx * 0.7, hy);
        g2.stroke();
      };
      leaf(leaves[0]);
      const green = g2.createLinearGradient(0, base.y, 0, hy);
      green.addColorStop(0, dark ? "#0b4650" : "#0c5a48");
      green.addColorStop(1, dark ? "#1a6d63" : "#1f8a5e");
      line(thick, green, 0);
      line(thick * 0.28, dark ? "rgb(150 220 210 / 0.35)" : "rgb(160 230 160 / 0.55)", -thick * 0.2);
      leaf(leaves[1]);
      stamp(head(mix(0.12, 1, smooth(0.02, 0.95, g))), hx, hy, r);
      g2.restore();
    };
    const reflect = (words: string[]) => {
      gm.clearRect(0, 0, w, h);
      gm.fillStyle = dark ? "#7c84dd" : "#15110f";
      gm.font = `400 ${size}px ${type.family}`;
      gm.textAlign = "center";
      words.forEach((line, i) => gm.fillText(line, mid, first + cap + i * (cap + size * LINE_GAP)));
      gm.drawImage(cf, box.x, box.y, box.w, box.h);
      water.mirror(mirror);
    };

    const stir = stirWater(el, still, { top: horizon, bottom: Math.min(shore + 8, h) });
    // What's on screen eases toward what's true, so changing the minutes fans the rays round.
    const now = { lit: live.current.lit, bloom: live.current.bloom, grow: live.current.grow, up: live.current.sunUp, rays: live.current.rays };
    const last = { sky: "", grow: -1, vine: -1, words: "", at: -10, time: 0, mirrored: -10 };
    let easing = false;
    return {
      intro: 1.7,
      fps: CALM,
      busy: () => easing || stir.busy(),
      draw(t, time) {
        const want = live.current;
        const dt = Math.min(0.1, last.time ? time - last.time : 0);
        last.time = time;
        if (want.rays !== now.rays) {
          // New rays light up one after another; when there are fewer, the rest just make room.
          now.lit = Math.min(now.lit, (now.lit * now.rays) / want.rays);
          now.rays = want.rays;
        }
        const k = still ? 1 : 1 - Math.exp(-dt * 7);
        const ease = (from: number, to: number) => (Math.abs(to - from) < 0.0008 ? to : from + (to - from) * k);
        const jump = Math.abs(want.lit - now.lit) > 0.02;
        now.lit = jump ? ease(now.lit, want.lit) : want.lit;
        now.bloom = ease(now.bloom, want.bloom);
        now.grow = ease(now.grow, want.grow);
        now.up = ease(now.up, want.sunUp);
        easing = jump || now.bloom !== want.bloom || now.grow !== want.grow || Math.abs(now.up - want.sunUp) > 0.004;

        const rise = easeOut(t * 1.15);
        const look = `${now.rays}|${(now.lit * rise).toFixed(5)}|${(now.up * rise).toFixed(3)}`;
        if (look !== last.sky && (t < 1 || jump || time - last.at > 0.9)) {
          paintSky(now.lit * rise, now.rays, now.up * rise);
          last.sky = look;
          last.at = time;
        }
        const g = now.grow * spring(clamp(t * 1.1));
        if (Math.abs(g - last.grow) > 0.002) {
          paintFlower(Math.max(0, g));
          last.grow = g;
          last.words = "";
        }
        const v = Math.max(0.12, now.bloom) * easeOut(t);
        if (Math.abs(v - last.vine) > 0.0015) {
          vine.grow(g3, v);
          last.vine = v;
        }
        const words = want.text.join("|");
        if (words !== last.words && time - last.mirrored > 0.12) {
          reflect(want.text);
          last.words = words;
          last.mirrored = time;
        }
        water.draw({
          ...pal, uSun: [sun.x, horizon], uSunR: sun.r * 0.8, uHz: horizon, T: time % 600, ring, uShine: 0.8,
          uFade: shore < h ? [Math.min(shore + 24, h - 12), h - 2] : [1e5, 1e6], ...stir.uniforms(time),
        });
        const { lift, lean } = stir.float(base.x, base.y);
        cf.style.transform = `translateY(${(lift * 0.5).toFixed(2)}px) rotate(${(Math.sin(time * 0.75) * 0.011 + lean * 0.35).toFixed(4)}rad)`;
      },
      free() {
        stir.free();
        air.free();
        water.free();
      },
    };
  });

  return (
    <div ref={host} aria-hidden className={cx("scene", className)} style={{ width: w, height: h }} data-scene="focus">
      <div ref={back} className="absolute left-0" style={{ top: -pad, width: w, height: pad + horizon + 8 }} />
      {type && (
        <div className="poster absolute top-0 text-ink" style={{ left: mid - w / 2, width: w, fontSize: size, lineHeight: 1 }}>
          {text.map((line, i) => (
            <span key={i} className="absolute inset-x-0 flex justify-center" style={{ top: first + i * (cap + size * LINE_GAP), height: cap }}>
              {[...line].map((c, j) => (
                <BigDigit key={line.length - j} c={c} width={advance(type, c) * size} drop={type.drop * size} />
              ))}
            </span>
          ))}
        </div>
      )}
      <div ref={sea} className="absolute left-0" style={{ top: horizon - 6, width: w, height: h - horizon + 6 }} />
      <canvas ref={flower} className="absolute" />
      <canvas ref={vines} className="absolute left-0 top-0" style={{ width: w, height: h }} />
    </div>
  );
}

/** One giant digit in its own window. A new one pushes the old one out: up when it's more, down when it's less. */
function BigDigit({ c, width, drop }: { c: string; width: number; drop: number }) {
  const [now, setNow] = useState({ c, old: null as string | null, n: 0 });
  if (c !== now.c) setNow({ c, old: now.c, n: now.n + 1 });
  // Counting down, 0 becomes 9: that's still down.
  const up = now.old !== null && (Number(now.c) - Number(now.old) + 10) % 10 <= 5;
  return (
    <span className="big-digit" style={{ width, "--from": up ? 1 : -1 } as CSSProperties}>
      {now.old !== null && <span key={`old${now.n}`} className="is-old" style={{ top: -drop }}>{now.old}</span>}
      <span key={now.n} className={now.old === null ? undefined : "is-new"} style={{ top: -drop }}>{now.c}</span>
    </span>
  );
}
