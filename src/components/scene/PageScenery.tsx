"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { RAIL, SHORT } from "@/lib/screen";
import { Bower, clamp, mix, smooth, sprites } from "./flora";
import { artist, pane } from "./gl";
import { paletteFor, rgb } from "./palettes";
import { lotuses } from "./sky";
import { brush, CALM, lessMotion, useLive } from "./useLive";
import { stirWater } from "./water";

/** How tall the tide stands at the bottom of the screen, above any phone's home bar: enough to show over the tab bar. */
const TIDE = { phone: 134, wide: 104, short: 72 };
/** A vine is painted in pieces this tall, each when you get to it: one long canvas would be sent to the screen whole on every frame it grows. */
const PIECE = 400;
/** How far (px) a vine grows while one of its blooms opens, and the longest it gets. */
const OPENING = 150;
const LONGEST = 12000;
/** Leaves open this far (px) ahead of the flowers, and the biggest one reaches this far from its middle. */
const LEAD = 60;
const LEAF = 34;

/**
 * Everything under a page's opening picture belongs to the same shore: sunbeams lie
 * across the sand, bougainvillea grows down both edges as you scroll, and once the
 * picture's own sea has gone by, the tide comes in along the bottom of the screen.
 */
export function PageScenery() {
  const root = useRef<HTMLDivElement>(null);
  return (
    <div ref={root} aria-hidden className="contents">
      <Sunbeams />
      <Vines side="left" />
      <Vines side="right" />
      <Tide />
    </div>
  );
}

/** Light falling across the sand, fixed behind the whole page. Painted once for each sky. */
function Sunbeams() {
  const host = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [tall, setTall] = useState(0);
  useLayoutEffect(() => {
    // Phones change height as the address bar comes and goes; only a real change is worth a repaint.
    const read = () => setTall((t) => (Math.abs(t - window.innerHeight) > 120 ? window.innerHeight : t));
    read();
    window.addEventListener("resize", read);
    return () => window.removeEventListener("resize", read);
  }, []);
  const h = tall + 120;
  useLive(host, "sunbeams", String(h), ({ w, sky, paper }) => {
    if (!canvas.current || !tall) return null;
    const scale = Math.min(1.5, window.devicePixelRatio || 1);
    const g = brush(canvas.current, w, h, scale);
    const ray = rgb(getComputedStyle(document.documentElement).getPropertyValue("--rays").trim());
    return {
      draw() {
        const x = w * mix(0.12, 0.88, clamp(sky.sun));
        artist().scene(g, { w, h, scale }, 3, { ...paletteFor("noon", { sky, paper }), ray, uSun: [x, -h * 0.12], uSunR: 40, uHz: h, uRayN: 22, uRayL: h * 1.5, uRayA: 0.46, uRot: 0.4 });
      },
    };
  });
  return (
    <div ref={host} className="pointer-events-none fixed inset-x-0 top-0 -z-20" style={{ height: h }}>
      <canvas ref={canvas} className="block w-full" style={{ height: h }} />
    </div>
  );
}

/** Where this page's opening picture ends, in page px, or null when it has none. */
function pictureEnd(from: Element | null): number | null {
  const scene = from?.querySelector(".scene[data-scene]");
  return scene ? scene.getBoundingClientRect().bottom + window.scrollY : null;
}

/** Bougainvillea down one edge of the page. It grows as you scroll and never shrinks back. */
function Vines({ side }: { side: "left" | "right" }) {
  const host = useRef<HTMLDivElement>(null);
  /** `y`: where it starts, from the top of the page. */
  const [size, setSize] = useState<{ w: number; top: number; h: number; y: number } | null>(null);
  /** How far down it has grown (px), kept when the page gets longer or shorter. */
  const reached = useRef(0);

  useLayoutEffect(() => {
    const page = host.current?.parentElement?.parentElement;
    if (!page) return;
    const read = () => {
      const all = page.getBoundingClientRect();
      const zoom = all.width / Math.max(1, page.offsetWidth);
      const end = pictureEnd(page);
      const top = Math.round(((end ?? 360) - all.top - window.scrollY) / zoom - 24);
      // The page stops above an iPhone's home bar. The flowers don't.
      const bar = parseFloat(getComputedStyle(document.body).paddingBottom) || 0;
      const h = Math.min(LONGEST, page.offsetHeight - top + bar);
      // On a big screen it fills whatever space there is beside the words, and no more.
      const words = page.querySelector("main")?.getBoundingClientRect();
      const beside = !words ? parseFloat(getComputedStyle(page).getPropertyValue("--edge")) : side === "left" ? words.left - all.left : all.right - words.right;
      const w = page.clientWidth >= 640 ? Math.round(Math.min(74, Math.max(40, beside + 8))) : 26;
      const y = Math.round((all.top + window.scrollY) / zoom + top);
      setSize((s) => (h < 160 ? null : s && s.w === w && s.top === top && s.y === y && Math.abs(s.h - h) < 8 ? s : { w, top, h, y }));
    };
    read();
    const ro = new ResizeObserver(read);
    ro.observe(page);
    // The picture arrives a moment after the page does.
    const scene = new MutationObserver(read);
    scene.observe(page.querySelector("main") ?? page, { childList: true, subtree: true });
    return () => {
      ro.disconnect();
      scene.disconnect();
    };
  }, [side]);

  const w = size?.w ?? 0;
  const latest = useRef(size);
  useLayoutEffect(() => {
    latest.current = size;
  });
  const wake = useRef(() => {});
  useEffect(() => wake.current(), [size]);

  useEffect(() => {
    const el = host.current;
    if (!el || !w) return;
    const root = document.documentElement;
    let stop = () => {};
    const make = () => {
      stop();
      const dark = root.dataset.theme === "dark";
      const still = lessMotion();
      const scale = Math.min(2, window.devicePixelRatio || 1);
      const phone = w < 60;
      const s = sprites(artist(), dark);
      const left = side === "left";
      const pieces: { g: CanvasRenderingContext2D; vine: Bower | null; from: number }[] = [];

      /** Thick clumps with thinner stretches between them, mostly off the edge of the screen. The same ones every time for a stretch of the page. */
      const plant = (n: number) => {
        const from = n * PIECE;
        const vine = new Bower(w, PIECE, scale, 0, OPENING / LONGEST, from);
        // The pieces above and below are scattered too, for the blooms that reach into this one.
        for (let i = Math.max(0, n - 1); i <= n + 1; i++)
          vine.scatter(s, Math.round(PIECE * (phone ? 0.13 : 0.3)), (left ? 11 : 58) + i * 101, [0, i * PIECE, w, PIECE], (x, y, rnd) => {
            // Any higher and the top of the vine would be cut off flat.
            if (y < (phone ? LEAF * 0.62 : LEAF)) return null;
            const wave = 0.5 + 0.5 * Math.sin(y * 0.0135 + (left ? 0 : 2.4)) * Math.cos(y * 0.0047 + 1.3);
            const reach = (phone ? mix(0, 6, wave) : mix(8, Math.min(46, w - 28), wave)) * smooth(10, 110, y) + (phone ? 0 : 3);
            const off = left ? x : w - x;
            return off < reach * (0.55 + rnd() * 0.6) ? y / LONGEST : null;
          }, { size: phone ? 0.68 : 1.1, within: [from, from + PIECE], lead: LEAD / LONGEST });
        vine.ready();
        const g = brush(document.createElement("canvas"), w, PIECE, scale);
        g.translate(0, -from);
        g.canvas.style.cssText = `position:absolute;left:0;top:${from}px;width:${w}px;height:${PIECE}px;max-width:none`;
        el.append(g.canvas);
        pieces.push({ g, vine, from });
      };

      let grown = reached.current;
      const paint = () => {
        const { h } = latest.current ?? { h: 0 };
        // The first leaves of the next piece reach up into this one.
        const ahead = grown + LEAD + LEAF;
        while (pieces.length * PIECE < Math.min(ahead, h)) plant(pieces.length);
        for (const p of pieces) {
          if (!p.vine || p.from > ahead) continue;
          p.vine.grow(p.g, grown / LONGEST);
          if (p.vine.full) p.vine = null; // all open: the picture on screen is all that's needed now
        }
      };
      /** How far down the page you've seen, less a little so it's still opening as it comes into view. */
      const frontier = () => {
        const { h, y } = latest.current ?? { h: 0, y: 0 };
        const seen = window.scrollY + window.innerHeight - y;
        return still || seen > h - 4 ? h + OPENING + 40 : clamp(seen - window.innerHeight * 0.1, 0, h);
      };
      let raf = 0;
      let last = 0;
      const step = (now: number) => {
        const want = Math.max(grown, frontier());
        const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016);
        last = now;
        // Catches up with you quickly, then slows to a stop.
        const next = still || want - grown < 3 ? want : grown + (want - grown) * (1 - Math.exp(-dt * 5));
        if (next !== grown) {
          grown = reached.current = next;
          paint();
          raf = requestAnimationFrame(step);
        } else {
          raf = 0;
          last = 0;
        }
      };
      const go = () => {
        if (!raf) raf = requestAnimationFrame(step);
      };
      paint();
      go();
      wake.current = go;
      window.addEventListener("scroll", go, { passive: true });
      stop = () => {
        cancelAnimationFrame(raf);
        window.removeEventListener("scroll", go);
        pieces.forEach((p) => p.g.canvas.remove());
      };
    };
    make();
    const theme = new MutationObserver(make);
    theme.observe(root, { attributes: true, attributeFilter: ["data-theme", "data-reduce-motion"] });
    return () => {
      theme.disconnect();
      stop();
      wake.current = () => {};
    };
  }, [w, side]);

  return <div ref={host} className="pointer-events-none absolute -z-10 overflow-hidden" style={{ [side]: 0, top: size?.top ?? 0, width: w, height: size?.h ?? 0 }} />;
}

/** Newer browsers move the tide with the page by themselves (.tide in globals.css), so it can't fall behind a finger. */
const follows = () => typeof CSS !== "undefined" && CSS.supports("animation-timeline: scroll()");

/** A strip of living sea behind the tab bar. It rises as the opening picture's own sea scrolls away. */
function Tide() {
  const host = useRef<HTMLDivElement>(null);
  const safe = useRef<HTMLSpanElement>(null);
  const [h, setH] = useState(TIDE.phone);

  useLayoutEffect(() => {
    const [short, rail] = [SHORT, RAIL].map((q) => window.matchMedia(q));
    const read = () => setH((short.matches ? TIDE.short : rail.matches ? TIDE.wide : TIDE.phone) + (safe.current?.offsetHeight ?? 0));
    read();
    // Unfolding an iPhone Duo sends "resize" before these questions have their new answers.
    const asks: EventTarget[] = [window, short, rail];
    for (const ask of asks) ask.addEventListener(ask === window ? "resize" : "change", read);
    // The strip for the home bar can change on its own too, when the phone turns.
    const ro = new ResizeObserver(read);
    if (safe.current) ro.observe(safe.current);
    return () => {
      for (const ask of asks) ask.removeEventListener(ask === window ? "resize" : "change", read);
      ro.disconnect();
    };
  }, []);

  useLayoutEffect(() => {
    const el = host.current;
    const page = el?.parentElement?.parentElement;
    if (!el || !page) return;
    // Never two seas at once: it waits until the picture's shore is near the top of the screen.
    let [from, to] = [0, 0];
    const own = follows();
    let raf = 0;
    const place = () => {
      raf = 0;
      const up = from === to ? 1 : smooth(from, to, window.scrollY);
      // A little past its own height, so it counts as off the screen and stops painting.
      el.style.transform = `translateY(${up <= 0 ? h + 4 : (1 - up) * h}px)`;
    };
    const go = () => {
      if (!raf) raf = requestAnimationFrame(place);
    };
    const measure = () => {
      const end = pictureEnd(page);
      const tall = window.innerHeight;
      [from, to] = end === null ? [0, 0] : [Math.max(1, end - tall * 0.42), Math.max(2, end - tall * 0.16)];
      el.dataset.tide = end === null ? "in" : own ? "follow" : "";
      if (own) {
        el.style.setProperty("--tide-from", `${from}px`);
        el.style.setProperty("--tide-to", `${to}px`);
        el.style.transform = "";
      } else place();
    };
    measure();
    if (!own) window.addEventListener("scroll", go, { passive: true });
    window.addEventListener("resize", measure);
    const ro = new ResizeObserver(measure);
    ro.observe(page);
    const scene = new MutationObserver(measure);
    scene.observe(page.querySelector("main") ?? page, { childList: true, subtree: true });
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", go);
      window.removeEventListener("resize", measure);
      ro.disconnect();
      scene.disconnect();
    };
  }, [h]);

  useLive(host, "tide", String(h), ({ w, scale, dark, sky, paper, still, host: el }) => {
    const pal = paletteFor("noon", { sky, paper });
    // Painted upside down: the beach is at the top, and the sea gets deeper toward you.
    const shore = h - 38;
    const water = pane(el, 1, { w, h, scale }, [0, h], true);
    water.coast(Array.from({ length: 65 }, (_, i) => shore + 7 * Math.sin((i / 64) * w * 0.013 + 0.6)));
    const stir = stirWater(el, still, { top: 30, bottom: h }, (y) => h - y);
    const wide = w >= 640;
    const low = window.matchMedia(SHORT).matches;
    const lilies = lotuses(artist(), el, wide
      ? [{ x: w * 0.3, y: low ? 52 : 72, r: low ? 16 : 23 }, { x: w * 0.92, y: low ? 58 : 80, r: low ? 20 : 29 }]
      : [{ x: w * 0.86, y: 61, r: 17 }], scale, dark);
    const ring = new Float32Array(lilies.ring);
    for (let i = 0; i < 12; i += 3) if (ring[i + 2] > 0) ring[i + 1] = h - ring[i + 1];
    return {
      fps: CALM,
      busy: stir.busy,
      draw(_, time) {
        water.draw({ ...pal, uSun: [w * 0.5, 0], uSunR: 40, uHz: -26, uShine: 0, T: time % 600, uFade: [shore + 12, shore + 30], ring, ...stir.uniforms(time) });
        lilies.move(time, stir);
      },
      free() {
        stir.free();
        water.free();
        lilies.free();
      },
    };
  }, { margin: "0px" });

  return (
    <div ref={host} className="tide pointer-events-none fixed inset-x-0 bottom-0 z-20" style={{ height: h }} data-tide="">
      <span ref={safe} className="absolute h-[env(safe-area-inset-bottom)] w-0" />
      {/* You can touch the water where it covers the page, but not where the page still shows through. */}
      <span className="pointer-events-auto absolute inset-x-0 bottom-0 top-6" />
    </div>
  );
}
