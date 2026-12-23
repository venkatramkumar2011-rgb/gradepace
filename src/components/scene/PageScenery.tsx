"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { RAIL, SHORT } from "@/lib/screen";
import { Bower, clamp, mix, smooth, sprites } from "./flora";
import { artist } from "./gl";
import { paletteFor, rgb } from "./palettes";
import { lotuses } from "./SkyBand";
import { brush, lessMotion, useLive } from "./useLive";
import { stirWater } from "./water";

/** How tall the tide stands at the bottom of the screen, above any phone's home bar: enough to show over the tab bar. */
const TIDE = { phone: 134, wide: 104, short: 72 };
/** The longest a vine gets, so a very long page can't ask for a giant canvas. */
const LONGEST = 6000;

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
  const canvas = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState<{ w: number; top: number; h: number } | null>(null);
  /** How far down it has grown (px), kept when the page gets longer or shorter. */
  const reached = useRef(0);

  useLayoutEffect(() => {
    const page = host.current?.parentElement?.parentElement;
    if (!page) return;
    const read = () => {
      const end = pictureEnd(page);
      const top = Math.round((end ?? 360) - page.getBoundingClientRect().top - window.scrollY - 24);
      // The page stops above an iPhone's home bar. The flowers don't.
      const bar = parseFloat(getComputedStyle(document.body).paddingBottom) || 0;
      const h = Math.min(LONGEST, page.offsetHeight - top + bar);
      // On a big screen it fills whatever space there is beside the words, and no more.
      const [all, words] = [page.getBoundingClientRect(), page.querySelector("main")?.getBoundingClientRect()];
      const beside = !words ? parseFloat(getComputedStyle(page).getPropertyValue("--edge")) : side === "left" ? words.left - all.left : all.right - words.right;
      const w = page.clientWidth >= 640 ? Math.round(Math.min(74, Math.max(40, beside + 8))) : 26;
      setSize((s) => (h < 160 ? null : s && s.w === w && s.top === top && Math.abs(s.h - h) < 8 ? s : { w, top, h }));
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

  useEffect(() => {
    const c = canvas.current;
    if (!c || !size) return;
    const { w, top, h } = size;
    const root = document.documentElement;
    let grown = Math.min(1, reached.current / h);
    let stop = () => {};
    const make = () => {
      stop();
      const dark = root.dataset.theme === "dark";
      const scale = Math.min(2, window.devicePixelRatio || 1, 16000 / h);
      const g = brush(c, w, h, scale);
      const vine = new Bower(w, h, scale, 0, Math.min(0.5, 150 / h));
      const s = sprites(artist(), dark);
      const phone = w < 60;
      // Thick clumps with thinner stretches between them, mostly off the edge of the screen.
      vine.scatter(s, Math.round(h * (phone ? 0.13 : 0.3)), side === "left" ? 11 : 58, [0, 0, w, h], (x, y, rnd) => {
        const wave = 0.5 + 0.5 * Math.sin(y * 0.0135 + (side === "left" ? 0 : 2.4)) * Math.cos(y * 0.0047 + 1.3);
        const reach = (phone ? mix(0, 6, wave) : mix(8, Math.min(46, w - 28), wave)) * smooth(0, 90, y) + (phone ? 0 : 3);
        const off = side === "left" ? x : w - x;
        return off < reach * (0.55 + rnd() * 0.6) ? y / h : null;
      }, { size: phone ? 0.68 : 1.1 });
      vine.ready();

      const frontier = () => {
        const page = c.parentElement!.parentElement!.parentElement!;
        const y = -page.getBoundingClientRect().top - top + window.innerHeight * 0.9;
        return clamp(y / h);
      };
      const paint = () => {
        g.clearRect(0, 0, w, h);
        vine.draw(g, grown);
      };
      const still = lessMotion();
      if (still) grown = 1;
      paint();
      if (still) return;
      let raf = 0;
      let last = 0;
      const step = (now: number) => {
        const want = Math.max(grown, frontier());
        const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016);
        last = now;
        // Catches up with you quickly, then slows to a stop.
        const next = want - grown < 0.0008 ? want : grown + (want - grown) * (1 - Math.exp(-dt * 5));
        if (next !== grown) {
          grown = next;
          reached.current = grown * h;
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
      go();
      window.addEventListener("scroll", go, { passive: true });
      stop = () => {
        cancelAnimationFrame(raf);
        window.removeEventListener("scroll", go);
      };
    };
    make();
    const theme = new MutationObserver(make);
    theme.observe(root, { attributes: true, attributeFilter: ["data-theme", "data-reduce-motion"] });
    return () => {
      theme.disconnect();
      stop();
    };
  }, [size, side]);

  return (
    <div ref={host} className="pointer-events-none absolute -z-10" style={{ [side]: 0, top: size?.top ?? 0, width: size?.w ?? 0, height: size?.h ?? 0 }}>
      <canvas ref={canvas} className="block max-w-none" style={{ width: size?.w ?? 0, height: size?.h ?? 0 }} />
    </div>
  );
}

/** A strip of living sea behind the tab bar. It rises as the opening picture's own sea scrolls away. */
function Tide() {
  const host = useRef<HTMLDivElement>(null);
  const water = useRef<HTMLCanvasElement>(null);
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
    let raf = 0;
    const place = () => {
      raf = 0;
      const end = pictureEnd(page);
      const tall = window.innerHeight;
      const y = (end ?? 0) - window.scrollY;
      // Never two seas at once: it waits until the picture's shore is near the top of the screen.
      const up = end === null ? 1 : smooth(tall * 0.42, tall * 0.16, y) || 0;
      el.style.transform = up <= 0 ? `translateY(${h + 100}px)` : `translateY(${((1 - up) * h).toFixed(1)}px)`;
      el.style.visibility = up <= 0 ? "hidden" : "visible";
    };
    const go = () => {
      if (!raf) raf = requestAnimationFrame(place);
    };
    place();
    window.addEventListener("scroll", go, { passive: true });
    window.addEventListener("resize", go);
    const ro = new ResizeObserver(go);
    ro.observe(page);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", go);
      window.removeEventListener("resize", go);
      ro.disconnect();
    };
  }, [h]);

  useLive(host, "tide", String(h), ({ w, scale, dark, sky, paper, still, host: el }) => {
    if (!water.current) return null;
    const a = artist();
    const g = brush(water.current, w, h, scale);
    const pal = paletteFor("noon", { sky, paper });
    const tex = a.textures();
    // Painted upside down: the beach is at the top, and the sea gets deeper toward you.
    const shore = h - 38;
    tex.coast(Array.from({ length: 65 }, (_, i) => shore + 7 * Math.sin((i / 64) * w * 0.013 + 0.6)));
    const stir = stirWater(el, still, { top: 30, bottom: h }, (y) => h - y);
    const wide = w >= 640;
    const low = window.matchMedia(SHORT).matches;
    const lilies = lotuses(a, wide
      ? [{ x: w * 0.3, y: low ? 52 : 72, r: low ? 16 : 23 }, { x: w * 0.92, y: low ? 58 : 80, r: low ? 20 : 29 }]
      : [{ x: w * 0.86, y: 61, r: 17 }], scale, dark);
    const ring = new Float32Array(lilies.ring);
    for (let i = 0; i < 12; i += 3) if (ring[i + 2] > 0) ring[i + 1] = h - ring[i + 1];
    return {
      fps: 24,
      busy: stir.busy,
      draw(_, time) {
        g.clearRect(0, 0, w, h);
        g.save();
        g.translate(0, h);
        g.scale(1, -1);
        a.scene(g, { w, h, scale }, 1, { ...pal, uSun: [w * 0.5, 0], uSunR: 40, uHz: -26, uShine: 0, T: time % 600, uFade: [shore + 12, shore + 30], ring, ...stir.uniforms(time) }, tex);
        g.restore();
        lilies.draw(g, time, stir);
      },
      free() {
        stir.free();
        tex.free();
      },
    };
  });

  return (
    <div ref={host} className="fixed inset-x-0 bottom-0 z-20" style={{ height: h, visibility: "hidden" }} data-tide>
      <span ref={safe} className="absolute h-[env(safe-area-inset-bottom)] w-0" />
      <canvas ref={water} className="block w-full" style={{ height: h }} />
    </div>
  );
}
