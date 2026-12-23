"use client";

import { useRef } from "react";
import { easeOut, FLOWERS, grain, mix } from "./flora";
import { artist, type Artist } from "./gl";
import { paletteFor } from "./palettes";
import { brush, useBox, useLive } from "./useLive";
import { stirWater, type Water } from "./water";

/** How far a sky reaches up behind the app's header. */
export const UP = 320;

/** Lotuses that bob on the water, and the ripples (`ring`) to draw around them. */
export function lotuses(a: Artist, spots: { x: number; y: number; r: number }[], scale: number, dark: boolean) {
  const all = spots.map((l, i) => {
    const c = brush(document.createElement("canvas"), l.r * 2.8, l.r * 2.8, scale);
    a.flower(c, l.r * 1.4, l.r * 1.4, l.r, scale, { ...FLOWERS.lotus, O: 0.92 - i * 0.1, Sd: 4 + i * 2, Lt: [i ? -0.7 : 0.7, 0.7], Dim: dark ? 0.2 : 0 });
    return { ...l, img: c.canvas };
  });
  const ring = new Float32Array(12);
  all.forEach((l, i) => ring.set([l.x, l.y + 4, 0.9], i * 3));
  return {
    ring,
    /** They bob with the swell, and rock when a ripple gets to them. */
    draw(g: CanvasRenderingContext2D, time: number, water?: Water) {
      all.forEach((l, i) => {
        const { lift, lean } = water?.float(l.x, l.y) ?? { lift: 0, lean: 0 };
        g.save();
        g.translate(l.x, l.y + lift + Math.sin(time * 0.9 + i * 2) * 1.6);
        g.rotate(lean + Math.sin(time * 0.7 + i) * 0.04);
        // The water hides whatever hangs below its surface.
        g.beginPath();
        g.rect(-l.r * 2, -l.r * 2, l.r * 4, l.r * 2.2);
        g.clip();
        g.drawImage(l.img, -l.r * 1.4, -l.r * 1.4, l.r * 2.8, l.r * 2.8);
        g.restore();
      });
    },
  };
}

/**
 * A strip of sky, sun and sea for the top of a page whose content is a list or a
 * grid: the same world as the big scenes, with room to work underneath.
 */
export function SkyBand({ horizon, own = "noon", sunAt = 0.8, sunUp, grand, column }: {
  horizon: number;
  own?: Parameters<typeof paletteFor>[0];
  /** Where the sun stands across the column, 0 to 1. */
  sunAt?: number;
  /** How much of the sky a grand sun may fill, 0 to 1. Left out, most of it, but on a narrow screen it stays below the words. */
  sunUp?: number;
  /** A bigger sun, deeper water and lotuses, for a page that opens with it. */
  grand?: boolean;
  column: HTMLElement | null;
}) {
  const host = useRef<HTMLDivElement>(null);
  const back = useRef<HTMLCanvasElement>(null);
  const front = useRef<HTMLCanvasElement>(null);
  const box = useBox(host, column);
  const sea = grand ? { shore: 92, h: 150 } : { shore: 40, h: 84 };

  useLive(host, `band-${own}-${!!grand}`, JSON.stringify([horizon, sunAt, sunUp, box]), ({ w, scale, dark, sky, paper, still, host: el }) => {
    const [cb, cf] = [back.current, front.current];
    if (!cb || !cf || !box || horizon < 1) return null;
    const a = artist();
    const pal = paletteFor(own, { sky, paper });
    const g0 = brush(cb, w, UP + horizon + 6, scale);
    const g1 = brush(cf, w, sea.h + 6, scale);
    const words = grand && column ? column.getBoundingClientRect().bottom - el.getBoundingClientRect().top - 82 : 0; // the buttons are 60 tall, 28 below them
    const most = sunUp ? horizon * sunUp : w < 700 ? Math.max(84, Math.min(horizon * 0.62, horizon - words)) : horizon * 0.62;
    const sun = { x: box.left + box.width * sunAt, r: grand ? Math.min(210, w * 0.36, most) : box.width >= 640 ? 96 : 66 };
    const tex = a.textures();
    tex.coast(Array.from({ length: 65 }, (_, i) => 3 + sea.shore + 8 * Math.sin((i / 64) * w * 0.011 + 2)));
    const stir = stirWater(el, still, { top: horizon, bottom: horizon + sea.shore + 8 }, (y) => y + 3 - horizon);
    const lilies = grand
      ? lotuses(a, [{ x: box.left + box.width * 0.13, y: 3 + 62, r: 44 }, { x: box.left + box.width * 0.9, y: 3 + 74, r: 32 }], scale, dark)
      : null;
    let settled = -1;
    return {
      intro: 1.1,
      fps: 24,
      busy: stir.busy,
      draw(t, time) {
        if (settled < 1) {
          const rise = easeOut(t * 1.2);
          a.scene(g0, { w, h: UP + horizon + 6, scale }, 0, { ...pal, uSun: [sun.x, UP + mix(horizon + sun.r, horizon - 6, rise)], uSunR: sun.r, uHz: UP + horizon, uRayN: 26, uRot: 0.2 + (1 - rise) * 0.4 });
          grain(g0, 0.1, 0, 0, w, UP + horizon + 6);
          settled = t;
        }
        g1.clearRect(0, 0, w, sea.h + 6);
        a.scene(g1, { w, h: sea.h + 6, scale }, 1, { ...pal, uSun: [sun.x, 0], uSunR: sun.r, uHz: 3, T: time % 600, uFade: [sea.shore + 26, sea.h + 4], ...(lilies && { ring: lilies.ring }), ...stir.uniforms(time) }, tex);
        grain(g1, 0.1, 0, 6, w, sea.shore + 16);
        lilies?.draw(g1, time, stir);
      },
      free() {
        stir.free();
        tex.free();
      },
    };
  });

  return (
    <div ref={host} aria-hidden className="scene absolute inset-x-0 z-0" style={{ height: horizon + sea.h }} data-scene="band">
      <canvas ref={back} className="absolute left-0 w-full" style={{ top: -UP, height: UP + horizon + 6 }} />
      <canvas ref={front} className="absolute left-0 w-full" style={{ top: horizon - 3, height: sea.h + 6 }} />
    </div>
  );
}
