"use client";

import { useRef } from "react";
import { artist, pane } from "./gl";
import { paletteFor } from "./palettes";
import { lotuses, raiseSky, UP } from "./sky";
import { CALM, useBox, useLive } from "./useLive";
import { stirWater } from "./water";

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
  const front = useRef<HTMLDivElement>(null);
  const box = useBox(host, column);
  const sea = grand ? { shore: 92, h: 150 } : { shore: 40, h: 84 };

  useLive(host, `band-${own}-${!!grand}`, JSON.stringify([horizon, sunAt, sunUp, box]), ({ w, scale, dark, sky, paper, still, opening, host: el }) => {
    const [cb, slot] = [back.current, front.current];
    if (!cb || !slot || !box || horizon < 1) return null;
    const a = artist();
    const pal = paletteFor(own, { sky, paper });
    const words = grand && column ? column.getBoundingClientRect().bottom - el.getBoundingClientRect().top - 82 : 0; // the buttons are 60 tall, 28 below them
    const most = sunUp ? horizon * sunUp : w < 700 ? Math.max(84, Math.min(horizon * 0.62, horizon - words)) : horizon * 0.62;
    const sun = { x: box.left + box.width * sunAt, r: grand ? Math.min(210, w * 0.36, most) : box.width >= 640 ? 96 : 66 };
    const stop = raiseSky(cb, { w, h: UP + horizon + 6, scale }, { ...pal, uSun: [sun.x, UP + horizon - 6], uSunR: sun.r, uHz: UP + horizon, uRayN: 26 }, opening ? { by: sun.r + 6, seconds: 1.1 } : null);
    const water = pane(slot, 1, { w, h: sea.h + 6, scale });
    water.coast(Array.from({ length: 65 }, (_, i) => 3 + sea.shore + 8 * Math.sin((i / 64) * w * 0.011 + 2)));
    const stir = stirWater(el, still, { top: horizon, bottom: horizon + sea.shore + 8 }, (y) => y + 3 - horizon);
    const lilies = grand
      ? lotuses(a, slot, [{ x: box.left + box.width * 0.13, y: 3 + 62, r: 44 }, { x: box.left + box.width * 0.9, y: 3 + 74, r: 32 }], scale, dark)
      : null;
    return {
      fps: CALM,
      busy: stir.busy,
      draw(_, time) {
        water.draw({ ...pal, uSun: [sun.x, 0], uSunR: sun.r, uHz: 3, T: time % 600, uFade: [sea.shore + 26, sea.h + 4], ...(lilies && { ring: lilies.ring }), ...stir.uniforms(time) });
        lilies?.move(time, stir);
      },
      free() {
        stop();
        stir.free();
        water.free();
        lilies?.free();
      },
    };
  });

  return (
    <div ref={host} aria-hidden className="scene absolute inset-x-0 z-0" style={{ height: horizon + sea.h }} data-scene="band">
      <div className="absolute inset-x-0 overflow-hidden" style={{ top: -UP, height: UP + horizon + 6 }}><canvas ref={back} className="size-full" /></div>
      <div ref={front} className="absolute inset-x-0" style={{ top: horizon - 3, height: sea.h + 6 }} />
    </div>
  );
}
