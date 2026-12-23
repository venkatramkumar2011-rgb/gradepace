"use client";

import { useLayoutEffect, useMemo, useRef } from "react";
import type { TargetRequirements } from "@/lib/gradeEngine";
import { shoreAt, shoreline, type GradePoint, type Shore } from "@/lib/gradeHistory";
import { cx } from "../ui";
import { easeOut, mix } from "./flora";
import { artist, pane } from "./gl";
import { STUCCO, paletteFor } from "./palettes";
import { lotuses, raiseSky, todayDot, UP } from "./sky";
import { brush, CALM, lessMotion, useBox, useLive } from "./useLive";
import { stirWater } from "./water";

/** How far below the horizon things sit, in CSS px. */
const SEA = { top: 52, bottom: 110, h: 196 };
export const COURSE_SEA = SEA.h;

/** Seconds the coast takes to flow from one class's grades into the next one's. */
const FLOW = 0.6;
const SETTLE = "cubic-bezier(0.165, 0.84, 0.44, 1)";

const month = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { month: "short" });

/**
 * The class page's picture: a sunset behind the carousel, and under it the sea,
 * whose coastline is this class's grade over the term. The pink dot is today.
 * To its right the sun fans out over everywhere you can still finish, with a
 * dotted line to your goal. Another class is the same sea with another coast, so
 * swiping to one only moves the water.
 */
export function CourseScene({ horizon, history, req, today, goal, now, hidden, column }: {
  /** How far down the horizon sits. */
  horizon: number;
  history: GradePoint[];
  req: TargetRequirements;
  today: string;
  /** Short labels for the goal and today's grade. */
  goal: string;
  now: string;
  hidden: boolean;
  column: HTMLElement | null;
}) {
  const host = useRef<HTMLDivElement>(null);
  const back = useRef<HTMLCanvasElement>(null);
  const front = useRef<HTMLDivElement>(null);
  const box = useBox(host, column);

  const end = box ? box.left + box.width : 0;
  const open = !hidden && req.currentGrade !== null && req.remainingWeight > 0;
  const shore = useMemo(
    () => (box ? shoreline(hidden ? [] : history, {
      width: box.w, top: SEA.top, bottom: SEA.bottom, today, now: hidden ? null : req.currentGrade,
      todayX: box.left + box.width * 0.6, knots: Math.max(4, Math.min(9, Math.round((box.width * 0.6) / 48))), ahead: open ? req.targetGrade : null,
    }) : null),
    [box, history, req, today, hidden, open],
  );
  const want = useRef<{ shore: Shore; req: TargetRequirements; open: boolean } | null>(null);
  useLayoutEffect(() => {
    want.current = shore && { shore, req, open };
  });
  const place = JSON.stringify([horizon, box]);
  // With motion off nothing repaints by itself, so every change is a new picture.
  const look = typeof window !== "undefined" && lessMotion() ? JSON.stringify([history, req.currentGrade, req.targetGrade, req.minAchievable, req.maxAchievable, hidden]) : "";

  useLive(host, "course-sky", place, ({ w, scale, sky, paper, opening }) => {
    if (!back.current || !box || horizon < 1) return null;
    const pal = paletteFor("coral", { sky, paper });
    const r = Math.min(w >= 640 ? 148 : 116, horizon * 0.42);
    const stop = raiseSky(back.current, { w, h: UP + horizon + 6, scale }, { ...pal, uSun: [box.left + box.width / 2, UP + horizon + 4], uSunR: r, uHz: UP + horizon, uRayN: 28, uRot: 0.3 }, opening ? { by: 66, seconds: 1.3 } : null);
    return { draw() {}, fps: 0, free: stop };
  });

  useLive(host, "course-sea", place + look, ({ w, scale, dark, sky, paper, still, opening, host: el }) => {
    const slot = front.current;
    const first = want.current;
    if (!slot || !first || !box || horizon < 1) return null;
    const pal = paletteFor("coral", { sky, paper });
    const st = STUCCO[sky.time];
    const wide = w >= 640;
    const sun = { x: box.left + box.width / 2, r: Math.min(wide ? 148 : 116, horizon * 0.42) };
    const water = pane(slot, 1, { w, h: SEA.h + 6, scale });
    const tx = first.shore.today.x;

    /** Everywhere you can still finish: a fan of light from today to the far side. It opens out of today's dot. */
    const fan = ({ shore: to, req: r }: NonNullable<typeof want.current>, wait: number | null) => {
      const g = brush(document.createElement("canvas"), w, SEA.h + 6, scale);
      const ty = to.today.y;
      const [y0, y1] = [to.yFor(Math.min(r.maxAchievable, 104)), to.yFor(r.minAchievable)];
      const far = wide ? end + 40 : Math.max(end + 40, w + 2);
      const n = 9;
      const reach = (y: number) => ty + ((y - ty) * (far - tx)) / (end - tx);
      for (let i = 0; i < n * 2; i++) {
        g.fillStyle = dark ? (i % 2 ? "rgb(190 140 255 / 0.4)" : "rgb(255 134 184 / 0.82)") : i % 2 ? "rgb(255 214 70 / 0.62)" : "rgb(255 196 20 / 0.96)";
        g.beginPath();
        g.moveTo(tx, ty);
        g.lineTo(far, reach(mix(y0, y1, i / (n * 2))));
        g.lineTo(far, reach(mix(y0, y1, (i + 1.04) / (n * 2))));
        g.fill();
      }
      g.globalCompositeOperation = "destination-in";
      const fade = g.createLinearGradient(0, 0, 0, SEA.h);
      fade.addColorStop(0, "#0000");
      fade.addColorStop(0.1, "#000");
      fade.addColorStop(0.56, "#000");
      fade.addColorStop(0.8, "#0008");
      fade.addColorStop(0.97, "#0000");
      g.fillStyle = fade;
      g.fillRect(0, 0, w, SEA.h + 6);
      const side = g.createLinearGradient(wide ? end - 60 : w, 0, wide ? end + 36 : w + 1, 0);
      side.addColorStop(0, "#000");
      side.addColorStop(1, wide ? "#0000" : "#000");
      g.fillStyle = side;
      g.fillRect(0, 0, w, SEA.h + 6);
      g.globalCompositeOperation = "source-over";
      g.strokeStyle = st.ink;
      g.lineWidth = 3.4;
      g.lineCap = "round";
      g.setLineDash([0.1, 9]);
      g.beginPath();
      const slope = (to.yFor(r.targetGrade) - ty) / (end - tx);
      g.moveTo(tx + 15, ty + slope * 15);
      g.lineTo(end - 6, ty + slope * (end - 6 - tx));
      g.stroke();
      const c = g.canvas;
      c.style.cssText = `position:absolute;left:0;top:0;width:100%;height:${SEA.h + 6}px;transform-origin:${tx}px ${ty}px`;
      sea.after(c);
      if (wait !== null) {
        // It opens like a hand fan. Its far end is off the screen all along, so no edge shows.
        c.animate([{ transform: "scaleY(0)", opacity: 0 }, { opacity: 1, offset: 0.3 }, { transform: "scaleY(1)", opacity: 1 }], { duration: 760, delay: wait, easing: SETTLE, fill: "backwards" });
      }
      return c;
    };

    /** The lily floats where the water is deepest. */
    const L = wide ? 34 : 25;
    const deepest = (to: Shore) => {
      const spots = Array.from({ length: 24 }, (_, i) => mix(box.left + L * 1.2, tx - L * 2.4, i / 23));
      const x = spots.reduce((p, at) => (shoreAt(to, w, at) > shoreAt(to, w, p) + 1 ? at : p), spots[4]);
      return { x, y: Math.max(L + 6, shoreAt(to, w, x) * 0.52) };
    };

    const sea = slot.firstElementChild!;
    let shown = first;
    let light = first.open ? fan(first, opening ? 260 : null) : null;
    const lily = lotuses(artist(), slot, [{ ...deepest(first.shore), r: L, O: 1 }], scale, dark, { down: 0.15 });
    const dot = todayDot(slot, tx, first.shore.today.y, st.wall, 7.5);
    dot.show(first.shore.real || first.open);
    let line = first.shore.ys;
    water.coast(line);
    /** The move under way: where everything was, and when it set off. */
    let flow: { ys: number[]; dot: number; lily: { x: number; y: number }; at: number } | null = null;

    const stir = stirWater(el, still, { top: horizon, bottom: horizon + SEA.bottom + 6 }, (y) => y + 3 - horizon);
    return {
      fps: CALM,
      busy: () => flow !== null || stir.busy(),
      draw(_, time) {
        const to = want.current;
        if (to && (to.shore !== shown.shore || to.open !== shown.open)) {
          flow = { ys: line, dot: dot.y, lily: { ...lily.spots[0] }, at: time };
          const old = light;
          old?.animate({ opacity: [1, 0] }, { duration: 160, fill: "forwards" }).finished.then(() => old.remove(), () => old.remove());
          light = to.open ? fan(to, 200) : null;
          dot.show(to.shore.real || to.open);
          shown = to;
        }
        if (flow) {
          const k = easeOut((time - flow.at) / FLOW);
          const [was, goal] = [flow, deepest(shown.shore)];
          line = shown.shore.ys.map((y, i) => mix(was.ys[i] ?? y, y, k));
          water.coast(line);
          dot.to(mix(was.dot, shown.shore.today.y, k));
          lily.to(0, mix(was.lily.x, goal.x, k), mix(was.lily.y, goal.y, k));
          if (time - flow.at >= FLOW) flow = null;
        }
        water.draw({ ...pal, uSun: [sun.x, 0], uSunR: sun.r, uHz: 3, T: time % 600, uFade: [SEA.bottom + 34, SEA.h - 2], ...stir.uniforms(time) });
        lily.move(time, stir);
      },
      free() {
        stir.free();
        water.free();
        light?.remove();
        lily.free();
        dot.free();
      },
    };
  });

  const goalY = shore ? Math.min(SEA.h - 34, Math.max(12, shore.yFor(req.targetGrade))) : 0;
  return (
    <div ref={host} className="scene absolute inset-x-0 z-0" style={{ height: horizon + SEA.h }} data-scene="course">
      <div aria-hidden className="absolute inset-x-0 overflow-hidden" style={{ top: -UP, height: UP + horizon + 6 }}><canvas ref={back} className="size-full" /></div>
      <div ref={front} aria-hidden className="absolute inset-x-0" style={{ top: horizon - 3, height: SEA.h + 6 }} />
      {shore && box && (shore.real || open) && (
        <div className="absolute inset-x-0 text-[14px] font-semibold leading-none" style={{ top: horizon }}>
          <div className="shore-label absolute top-0" style={{ left: shore.today.x + (open ? 0 : 16), transform: `translateY(${shore.today.y + 16}px)` }}>
            <p className={cx("whitespace-nowrap text-ink", open && "-translate-x-full pr-4 text-right")}>
              <span className="pv">{now}</span> today
            </p>
          </div>
          {history.length > 1 && !hidden && shore.today.x - box.left > 210 && (
            <p className="absolute font-medium text-ink-soft" style={{ left: box.left, top: Math.max(SEA.bottom, shore.ys[8]) + 22 }}>{month(history[0].date)}</p>
          )}
          {open && (
            <div className="shore-label absolute top-0" style={{ right: box.w - end, transform: `translateY(${goalY - 2}px)` }}>
              <p className="-translate-y-1/2 whitespace-nowrap rounded-full bg-card px-2.5 py-1.5 text-ink">{goal}</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
