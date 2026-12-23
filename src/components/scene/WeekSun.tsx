"use client";

import { useRef } from "react";
import { parseKey } from "@/lib/calendar";
import type { DayRay } from "@/lib/weekRays";
import { cx } from "../ui";
import { clamp, FLOWERS, grain, mix, spring } from "./flora";
import { artist, pane } from "./gl";
import { paletteFor } from "./palettes";
import { lotuses, raiseSky, UP } from "./sky";
import { brush, CALM, useBox, useLive, type Box } from "./useLive";
import { stirWater } from "./water";

const D = Math.PI / 180;
/** Half the width of a day's ray, in degrees. Seven of them, 26° apart, fill the sky. */
const HALF = 9.6;
const angle = (i: number) => (168 - i * 26) * D;

/** How wide the text column has to be for the big sun. */
const BIG = 560;

/** Sizes for the sun and its rays at this width. `beside` is how far they may reach when the sun stands at the right of the words. */
function sunFor(box: Box, beside: number) {
  if (beside > 0) {
    const r = beside * 0.35;
    return { wide: false, cx: box.left + box.width - beside * 0.95, r, r0: r + 8, min: r + 20, max: beside * 0.7 };
  }
  const wide = box.width >= BIG;
  const r = wide ? 104 : Math.min(70, box.w * 0.175);
  // Every ray shares one scale, so a longer ray always means a busier day. The longest leaves room for a tulip and the date.
  const max = wide ? 226 : Math.min((Math.min(box.w, box.width + 40) / 2 - 22) / Math.cos(12 * D) - 24, sunHeight(box.width) - 82);
  return { wide, cx: box.left + box.width / 2, r, r0: r + 9, min: r + 26, max };
}

/** How tall the sun and its labels stand, given the text column's width. */
export const sunHeight = (column: number) => (column >= BIG ? 326 : Math.min(222, column * 0.36 + 84));

/**
 * The week as a sun: one ray a day, longer when the day is busier. Days gone by
 * are pink, today burns red-orange, and a tulip opens on days with a test.
 */
export function WeekSun({ rays, today, selected, horizon, column, beside = 0, onSelect }: {
  rays: DayRay[];
  today: string;
  selected: string;
  horizon: number;
  column: HTMLElement | null;
  /** On a short screen the sun stands at the right of the heading, and its rays and labels reach this far. */
  beside?: number;
  onSelect: (date: string) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const back = useRef<HTMLCanvasElement>(null);
  const front = useRef<HTMLDivElement>(null);
  const beams = useRef<HTMLCanvasElement>(null);
  const box = useBox(host, column);
  const top = Math.max(120, ...rays.map((r) => r.load));
  const s = box && sunFor(box, beside);
  const len = (r: DayRay) => (s ? mix(s.min, s.max, Math.pow(clamp(r.load / top), 0.8)) : 0);
  const sea = { shore: 58, h: 112 };

  useLive(host, "week", JSON.stringify([rays, today, horizon, box, beside]), ({ w, scale, dark, sky, paper, still, opening, host: el }) => {
    const [cb, cr, slot] = [back.current, beams.current, front.current];
    if (!cb || !cr || !slot || !s || horizon < 1) return null;
    const a = artist();
    const pal = paletteFor("noon", { sky, paper });
    // Past, today and what's coming. At night the sun is a moon, so its rays turn pink and violet.
    const [past, now, ahead] = dark
      ? [["#5b54c4", "#8f86f0"], ["#ff4f9e", "#ffb3d6"], ["#a65fe0", "#f0a6e8"]]
      : [["#ff2f86", "#ff9ec4"], ["#e8240f", "#ff8a1f"], ["#ff7a1f", "#ffd04a"]];
    const hz = UP + horizon;
    const stop = raiseSky(cb, { w, h: hz + 6, scale }, { ...pal, uSun: [s.cx, hz], uSunR: s.r, uHz: hz, uRayN: 28, uRot: 0.3 }, opening ? { by: s.r + 20, seconds: 1.1 } : null);
    // The days' rays have a canvas to themselves, only as tall as the longest of them can be.
    const high = Math.min(hz, Math.ceil(s.max + (s.wide ? 80 : 60)));
    const k = brush(cr, w, high + 6, scale);
    const mirror = document.createElement("canvas");
    const gm = brush(mirror, w, horizon + sea.h, 0.5);
    const water = pane(slot, 1, { w, h: horizon + sea.h, scale }, [horizon - 3, horizon + sea.h]);
    water.coast(Array.from({ length: 65 }, (_, i) => horizon + sea.shore + 7 * Math.sin((i / 64) * w * 0.012 + 0.8)));

    // Test days: the tulip's opening is painted once, as a few steps, and stamped from then on.
    const size = s.wide ? 34 : 25;
    const STEPS = 7;
    const buds = !rays.some((r) => r.test) ? [] : Array.from({ length: STEPS }, (_, i) => {
      if (!opening && i < STEPS - 1) return null;
      const c = brush(document.createElement("canvas"), size * 2.8, size * 2.8, scale);
      a.flower(c, size * 1.4, size * 1.4, size, scale, { ...FLOWERS.tulip, O: 0.82 * ((i + 1) / STEPS), Sd: 3, Dim: dark ? 0.16 : 0 });
      return c.canvas;
    });

    let mirrored = -1;
    const paint = (t: number) => {
      k.clearRect(0, 0, w, high + 6);
      rays.forEach((day, i) => {
        const e = spring((t - 0.3 - i * 0.05) / 0.42);
        if (t - 0.3 - i * 0.05 <= 0.02) return;
        const [an, h, r1] = [angle(i), HALF * D, Math.max(s.r0 + 6, mix(s.r0, len(day), e))];
        const colors = day.date < today ? past : day.date === today ? now : ahead;
        const paintRay = k.createRadialGradient(s.cx, high, s.r0, s.cx, high, r1);
        colors.forEach((c, j) => paintRay.addColorStop(j, c));
        const at = (r: number, b: number) => [s.cx + Math.cos(b) * r, high - Math.sin(b) * r] as const;
        const shape = new Path2D();
        shape.moveTo(...at(s.r0, an - h));
        shape.lineTo(...at(r1 - 8, an - h));
        shape.quadraticCurveTo(...at(r1 + 3, an - h * 0.98), ...at(r1 + 3, an - h * 0.6));
        shape.lineTo(...at(r1 + 5, an));
        shape.lineTo(...at(r1 + 3, an + h * 0.6));
        shape.quadraticCurveTo(...at(r1 + 3, an + h * 0.98), ...at(r1 - 8, an + h));
        shape.lineTo(...at(s.r0, an + h));
        shape.closePath();
        k.fillStyle = paintRay;
        k.globalAlpha = day.load > 0 || day.date === today ? 1 : 0.55;
        k.fill(shape);
        k.globalAlpha = 1;
        grain(k, 0.1, 0, 0, w, high + 6, shape);
        if (day.test) {
          const open = clamp((t - 0.55 - i * 0.03) / 0.35);
          const bud = buds[Math.min(STEPS - 1, Math.floor(open * STEPS))];
          if (open > 0 && bud) {
            const R = size * 1.4 * mix(0.5, 1, spring(open));
            k.save();
            k.translate(...at(r1 - 2, an));
            k.rotate(Math.PI / 2 - an);
            k.drawImage(bud, -R, -R, R * 2, R * 2);
            k.restore();
          }
        }
      });
      // The sea shows them too. A few times a second is plenty while they grow.
      if (t < 1 && t - mirrored < 0.08) return;
      mirrored = t;
      gm.clearRect(0, 0, w, horizon + sea.h);
      gm.drawImage(cr, 0, horizon - high, w, high + 6);
      water.mirror(mirror);
    };
    const lilies = lotuses(a, slot, ([[-0.4, 40, 34], [0.37, 48, 26]] as const).map(([x, y, r]) => ({ x: (beside ? w / 2 : s.cx) + x * Math.min(w, 900), y: y + 3, r: r * (s.wide ? 1.25 : 1) })), scale, dark, { off: horizon - 3 });

    const stir = stirWater(el, still, { top: horizon, bottom: horizon + sea.shore + 8 });
    let settled = -1;
    return {
      intro: 1.7,
      fps: CALM,
      busy: stir.busy,
      draw(t, time) {
        if (settled < 1) {
          paint(t);
          settled = t;
        }
        water.draw({ ...pal, uSun: [s.cx, horizon], uSunR: s.r, uHz: horizon, T: time % 600, uFade: [horizon + sea.shore + 24, horizon + sea.h], ring: lilies.ring, ...stir.uniforms(time) });
        lilies.move(time, stir);
      },
      free() {
        stop();
        stir.free();
        water.free();
        lilies.free();
      },
    };
  });
  const rayTop = s ? horizon - Math.min(UP + horizon, Math.ceil(s.max + (s.wide ? 80 : 60))) : 0;

  return (
    <div ref={host} className="scene absolute inset-x-0 z-0" style={{ height: horizon + sea.h }} data-scene="week">
      <div aria-hidden className="absolute inset-x-0 overflow-hidden" style={{ top: -UP, height: UP + horizon + 6 }}><canvas ref={back} className="size-full" /></div>
      <canvas ref={beams} aria-hidden className="absolute left-0 w-full" style={{ top: rayTop, height: horizon - rayTop + 6 }} />
      <div ref={front} aria-hidden className="absolute inset-x-0" style={{ top: horizon - 3, height: sea.h + 3 }} />
      {s && (
        <ul className="absolute inset-0">
          {rays.map((day, i) => {
            const d = parseKey(day.date);
            const r1 = len(day);
            // Labels stand two lines tall, so straight up they need a little more room.
            const at = r1 + (day.test ? (s.wide ? 56 : 43) : s.wide ? 32 : 23) + Math.sin(angle(i)) * (s.wide ? 12 : 9);
            const [x, y] = [s.cx + Math.cos(angle(i)) * at, Math.min(horizon - 20, horizon - Math.sin(angle(i)) * at)];
            const on = day.date === selected;
            const reach = r1 + 46;
            return (
              <li key={i}>
                {/* The whole ray is the button, out past its label. */}
                <button
                  type="button"
                  data-drop-date={day.date}
                  aria-pressed={on}
                  aria-label={`${d.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}: ${day.study ? `${day.study} minutes of study, ` : ""}${day.due.length ? `${day.due.length} due` : "nothing due"}${day.test ? ", test day" : ""}`}
                  onClick={() => onSelect(day.date)}
                  className="absolute rounded-xl"
                  style={{ left: s.cx, top: horizon - s.r * 0.3, width: reach, height: s.r * 0.6, paddingLeft: s.r0, transformOrigin: "0 50%", transform: `rotate(${-168 + i * 26}deg)`, clipPath: `inset(0 0 0 ${s.r0}px)` }}
                />
                <span
                  className={cx("pointer-events-none absolute flex w-12 -translate-x-1/2 -translate-y-1/2 flex-col items-center text-ink", day.date < today && !on && "opacity-80")}
                  style={{ left: clamp(x, 24, (box?.w ?? 0) - 24), top: y }}
                >
                  <span className={cx("poster rounded-full px-1.5 leading-[1.08] transition-colors duration-200", day.date === today ? (s.wide ? "text-[42px]" : "text-[31px]") : s.wide ? "text-[34px]" : "text-[25px]", on && "bg-ink text-paper")}>
                    {d.getDate()}
                  </span>
                  <span className="text-[13px] font-semibold leading-tight">{d.toLocaleDateString(undefined, { weekday: "narrow" })}</span>
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
