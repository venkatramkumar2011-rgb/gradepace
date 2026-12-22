"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { archPath, Bower, clamp, climb, easeOut, FLOWERS, grain, mix, spring, sprites } from "./flora";
import { artist } from "./gl";
import { blend, PALETTES, STUCCO } from "./palettes";
import { brush, lessMotion, useLive } from "./useLive";

/** The arch and everything in it, for a picture this big. */
export function archLayout(w: number, h: number) {
  const m = Math.min(26, w * 0.065);
  const arch = { x: m, w: w - m * 2, crown: m + 8, base: h - 14 };
  const r = arch.w / 2;
  const cy = arch.crown + r;
  const horizon = Math.max(cy + r * 0.72, arch.base - Math.max(46, (arch.base - cy) * 0.3));
  // The sun shares its center with the top of the arch, so its rays reach the stone evenly.
  const sun = { x: w / 2, y: cy, r: Math.min(r * 0.58, (horizon - cy) * 0.72) };
  return { arch, horizon: Math.min(horizon, arch.base - 24), sun };
}

/** How far the flowers may spill past the picture's sides. */
const BLEED = 16;

/**
 * Focus's picture: an arch looking out to sea, with the sun as a clock. Each ray
 * is a slice of the session and lights up as it passes. Bougainvillea climbs the
 * arch on the way, a lotus opens on the water, and first light turns into day.
 */
export function FocusArch({ id, w, h, rays, lit, bloom, night, children }: {
  id: string;
  w: number;
  h: number;
  /** How many rays there are. */
  rays: number;
  /** How much of the time has passed, 0 to 1. */
  lit: number;
  /** How far the flowers have climbed, 0 to 1. */
  bloom: number;
  night?: boolean;
  /** What's written on the sun. */
  children?: ReactNode;
}) {
  const host = useRef<HTMLDivElement>(null);
  const back = useRef<HTMLCanvasElement>(null);
  const water = useRef<HTMLCanvasElement>(null);
  const front = useRef<HTMLCanvasElement>(null);
  const live = useRef({ lit, bloom, rays });
  useEffect(() => {
    live.current = { lit, bloom, rays };
  }, [lit, bloom, rays]);
  const { arch, horizon, sun } = archLayout(w, h);
  // The water's canvas starts a little above the horizon, so the lotus isn't cut off there.
  const sea = { y: horizon - 30, h: arch.base - horizon + 30 };
  // With motion off the picture is still, so it's drawn again as each ray fills.
  const step = typeof window !== "undefined" && lessMotion() ? `${rays}-${Math.floor(lit * rays)}` : "";

  useLive(host, id, JSON.stringify([w, h, step]), ({ scale, dark: darkTheme }) => {
    const [cb, cw, cf] = [back.current, water.current, front.current];
    if (!cb || !cw || !cf || w < 80 || h < 120) return null;
    const dark = night || darkTheme;
    const a = artist();
    const st = STUCCO[dark ? "dark" : "light"];
    const s = sprites(a, dark);
    const tex = a.textures();
    // A strip of beach along the sill, so the water runs from deep blue to foam.
    tex.coast(Array.from({ length: 33 }, (_, i) => arch.base - 5 + 4 * Math.sin((i / 32) * 5 + 0.6)));
    tex.mirror(null);
    const g0 = brush(cb, w, horizon + 4, scale);
    const g1 = brush(cw, w, sea.h, scale);
    const g2 = brush(cf, w + BLEED * 2, h, scale);
    g2.translate(BLEED, 0);
    const hole = archPath(arch.x, arch.w, arch.crown, arch.base);
    const vines = new Bower(w + BLEED * 2, h, scale, [], BLEED);
    climb(vines, s, arch, Math.round(arch.w * 0.95 + h * 0.2), 23, { deep: Math.max(20, w * 0.066), tip: 9, size: Math.min(1.1, w / 380) });
    vines.ready();
    const L = Math.min(46, w * 0.115);
    const lily = brush(document.createElement("canvas"), L * 2.8, L * 2.8, scale);
    const deep = { x: w / 2, y: horizon + (arch.base - horizon) * 0.6 };
    const ring = new Float32Array(12);
    ring.set([deep.x, deep.y + 3, 1.1]);
    const last = { sky: -1, rise: -1, rays: 0, vines: -1, lotus: -1, at: -10 };

    const paintSky = (shown: number, count: number, rise: number): ReturnType<typeof blend> => {
      const pal = dark ? PALETTES.night : blend(PALETTES.first, PALETTES.day, clamp(shown * 1.15));
      a.scene(g0, { w, h: horizon + 4, scale }, 2, {
        ...pal, uSun: [sun.x, mix(horizon + sun.r * 0.7, sun.y, rise)], uSunR: sun.r, uHz: horizon,
        uRayN: count, uLit: shown * rise, uRing0: sun.r + 8, uRing1: arch.w * 0.62,
      });
      grain(g0, 0.09, 0, 0, w, horizon + 4);
      return pal;
    };
    const paintFront = (t: number) => {
      g2.clearRect(-BLEED, 0, w + BLEED * 2, h);
      // The arch's white frame, standing a little proud of the wall.
      const f = Math.min(12, arch.x * 0.62);
      const frame = new Path2D();
      frame.addPath(archPath(arch.x - f, arch.w + f * 2, arch.crown - f, arch.base + 2));
      frame.addPath(hole);
      g2.save();
      g2.shadowColor = dark ? "rgb(5 8 40 / 0.5)" : "rgb(120 84 30 / 0.22)";
      g2.shadowBlur = 18 * scale;
      g2.shadowOffsetY = 5 * scale;
      const coatOfPaint = g2.createLinearGradient(0, 0, 0, h);
      coatOfPaint.addColorStop(0, st.wall);
      coatOfPaint.addColorStop(1, st.low);
      g2.fillStyle = coatOfPaint;
      g2.fill(frame, "evenodd");
      // And a sill under it for the flowers to grow from.
      g2.beginPath();
      g2.roundRect(arch.x - f - 5, arch.base, arch.w + f * 2 + 10, 10, 3);
      g2.fillStyle = st.wall;
      g2.fill();
      g2.restore();
      // The thickness of the wall, lit from the left.
      g2.save();
      g2.clip(hole);
      const edge = new Path2D();
      edge.rect(0, 0, w, h);
      const d = Math.min(12, w * 0.028);
      edge.addPath(archPath(arch.x + d, arch.w, arch.crown + d, h + 40));
      g2.fillStyle = st.shade;
      g2.fill(edge, "evenodd");
      g2.restore();
      vines.draw(g2, clamp(t));
    };

    let pal: ReturnType<typeof blend> = PALETTES.day;
    return {
      intro: 1.5,
      fps: 15,
      draw(t, time) {
        const now = live.current;
        const rise = easeOut(t * 1.15);
        if (rise !== last.rise || now.rays !== last.rays || (Math.abs(now.lit - last.sky) > 1e-5 && time - last.at > 0.9)) {
          pal = paintSky(now.lit, now.rays, rise);
          Object.assign(last, { sky: now.lit, rise, rays: now.rays, at: time });
        }
        const grown = Math.max(0.16, now.bloom) * rise;
        if (Math.abs(grown - last.vines) > 0.0015) {
          paintFront(grown);
          last.vines = grown;
        }
        const open = mix(0.3, 1, clamp(now.bloom)) * rise;
        if (Math.abs(open - last.lotus) > 0.012) {
          lily.clearRect(0, 0, L * 2.8, L * 2.8);
          a.flower(lily, L * 1.4, L * 1.4, L * mix(0.6, 1, spring(rise)), scale, { ...FLOWERS.lotus, O: open, Sd: 4, Lt: [-0.5, 0.8], Dim: dark ? 0.2 : 0 });
          last.lotus = open;
        }
        g1.clearRect(0, 0, w, sea.h);
        g1.save();
        g1.translate(0, -sea.y);
        a.scene(g1, { w, h, scale }, 1, { ...pal, uSun: [sun.x, horizon], uSunR: sun.r, uHz: horizon, T: time % 600, ring }, tex, [sea.y, sea.y + sea.h]);
        g1.translate(deep.x, deep.y + Math.sin(time * 0.8) * 1.3);
        g1.rotate(Math.sin(time * 0.6) * 0.025);
        g1.drawImage(lily.canvas, -L * 1.4, -L * 1.4, L * 2.8, L * 2.8);
        g1.restore();
        grain(g1, 0.09, 0, 30, w, sea.h - 30);
      },
      free: () => tex.free(),
    };
  });

  const clip = `path("M${arch.x} ${arch.base}V${arch.crown + arch.w / 2}A${arch.w / 2} ${arch.w / 2} 0 0 1 ${arch.x + arch.w} ${arch.crown + arch.w / 2}V${arch.base}Z")`;
  return (
    <div ref={host} className="scene relative shrink-0" style={{ width: w, height: h }} data-scene="focus">
      <div aria-hidden className="absolute inset-0" style={{ clipPath: clip }}>
        <canvas ref={back} className="absolute left-0 top-0" style={{ width: w, height: horizon + 4 }} />
        <canvas ref={water} className="absolute left-0" style={{ width: w, top: sea.y, height: sea.h }} />
      </div>
      <canvas ref={front} aria-hidden className="pointer-events-none absolute top-0 max-w-none" style={{ left: -BLEED, width: w + BLEED * 2, height: h }} />
      <div className="absolute flex flex-col items-center justify-center text-center text-[#15110f]" style={{ left: sun.x - sun.r, top: sun.y - sun.r, width: sun.r * 2, height: sun.r * 2 }}>
        {children}
      </div>
    </div>
  );
}
