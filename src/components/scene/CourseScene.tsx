"use client";

import { useMemo, useRef } from "react";
import type { TargetRequirements } from "@/lib/gradeEngine";
import { shoreAt, shoreline, type GradePoint } from "@/lib/gradeHistory";
import { cx } from "../ui";
import { easeOut, FLOWERS, grain, mix } from "./flora";
import { artist } from "./gl";
import { STUCCO, paletteFor } from "./palettes";
import { brush, useBox, useLive } from "./useLive";
import { stirWater } from "./water";

const UP = 320;
/** How far below the horizon things sit, in CSS px. */
const SEA = { top: 52, bottom: 110, h: 196 };
export const COURSE_SEA = SEA.h;

const month = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { month: "short" });

/**
 * The class page's picture: a sunset behind the carousel, and under it the sea,
 * whose coastline is this class's grade over the term. The pink dot is today.
 * To its right the sun fans out over everywhere you can still finish, with a
 * dotted line to your goal.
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
  const front = useRef<HTMLCanvasElement>(null);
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
  const look = JSON.stringify([horizon, history, req.currentGrade, req.targetGrade, req.minAchievable, req.maxAchievable, hidden, box]);

  useLive(host, "course", look, ({ w, scale, dark, sky, paper, still, host: el }) => {
    const [cb, cf] = [back.current, front.current];
    if (!cb || !cf || !shore || !box || horizon < 1) return null;
    const a = artist();
    const pal = paletteFor("coral", { sky, paper });
    const st = STUCCO[sky.time];
    const wide = w >= 640;
    const g0 = brush(cb, w, UP + horizon + 6, scale);
    const g1 = brush(cf, w, SEA.h + 6, scale);
    const sun = { x: box.left + box.width / 2, y: horizon + 4, r: Math.min(wide ? 148 : 116, horizon * 0.42) };
    const sky0 = { w, h: UP + horizon + 6, scale };
    const tex = a.textures();
    tex.coast(shore.ys);
    const { x: tx, y: ty } = shore.today;

    // Everywhere you can still finish: a fan of light from today to the far side.
    const fan = document.createElement("canvas");
    const gf = brush(fan, w, SEA.h + 6, scale);
    if (open) {
      const [y0, y1] = [shore.yFor(Math.min(req.maxAchievable, 104)), shore.yFor(req.minAchievable)];
      const far = wide ? end + 40 : Math.max(end + 40, w + 2);
      const n = 9;
      const reach = (y: number) => ty + ((y - ty) * (far - tx)) / (end - tx);
      for (let i = 0; i < n * 2; i++) {
        gf.fillStyle = dark ? (i % 2 ? "rgb(190 140 255 / 0.4)" : "rgb(255 134 184 / 0.82)") : i % 2 ? "rgb(255 214 70 / 0.62)" : "rgb(255 196 20 / 0.96)";
        gf.beginPath();
        gf.moveTo(tx, ty);
        gf.lineTo(far, reach(mix(y0, y1, i / (n * 2))));
        gf.lineTo(far, reach(mix(y0, y1, (i + 1.04) / (n * 2))));
        gf.fill();
      }
      gf.globalCompositeOperation = "destination-in";
      const fade = gf.createLinearGradient(0, 0, 0, SEA.h);
      fade.addColorStop(0, "#0000");
      fade.addColorStop(0.1, "#000");
      fade.addColorStop(0.56, "#000");
      fade.addColorStop(0.8, "#0008");
      fade.addColorStop(0.97, "#0000");
      gf.fillStyle = fade;
      gf.fillRect(0, 0, w, SEA.h + 6);
      const side = gf.createLinearGradient(wide ? end - 60 : w, 0, wide ? end + 36 : w + 1, 0);
      side.addColorStop(0, "#000");
      side.addColorStop(1, wide ? "#0000" : "#000");
      gf.fillStyle = side;
      gf.fillRect(0, 0, w, SEA.h + 6);
      gf.globalCompositeOperation = "source-over";
    }

    const paintSky = (rise: number) => {
      a.scene(g0, sky0, 0, { ...pal, uSun: [sun.x, UP + mix(horizon + 70, sun.y, rise)], uSunR: sun.r, uHz: UP + horizon, uRayN: 28, uRot: 0.3 + (1 - rise) * 0.5, uRayA: pal.uRayA * mix(0.2, 1, rise) });
      grain(g0, 0.1, 0, 0, w, UP + horizon + 6);
    };
    const lily = document.createElement("canvas");
    const L = wide ? 34 : 25;
    const gl = brush(lily, L * 2.8, L * 2.8, scale);
    a.flower(gl, L * 1.4, L * 1.4, L, scale, { ...FLOWERS.lotus, Dim: dark ? 0.2 : 0 });

    // The lily floats where the water is deepest.
    const spots = Array.from({ length: 24 }, (_, i) => mix(box.left + L * 1.2, tx - L * 2.4, i / 23));
    const lx = spots.reduce((p, x) => (shoreAt(shore, w, x) > shoreAt(shore, w, p) + 1 ? x : p), spots[4]);
    const ly = Math.max(L + 6, shoreAt(shore, w, lx) * 0.52);

    const paintSea = (t: number, time: number) => {
      g1.clearRect(0, 0, w, SEA.h + 6);
      a.scene(g1, { w, h: SEA.h + 6, scale }, 1, { ...pal, uSun: [sun.x, 0], uSunR: sun.r, uHz: 3, T: time % 600, uFade: [SEA.bottom + 34, SEA.h - 2], ...stir.uniforms(time) }, tex);
      if (open) {
        g1.save();
        g1.beginPath();
        g1.rect(tx - 1, 0, (w - tx + 2) * easeOut(t * 1.2 - 0.2), SEA.h);
        g1.clip();
        g1.drawImage(fan, 0, 0, w, SEA.h + 6);
        g1.strokeStyle = st.ink;
        g1.lineWidth = 3.4;
        g1.lineCap = "round";
        g1.setLineDash([0.1, 9]);
        g1.beginPath();
        g1.moveTo(tx + 15, ty + ((shore.yFor(req.targetGrade) - ty) * 15) / (end - tx));
        g1.lineTo(end - 6, ty + ((shore.yFor(req.targetGrade) - ty) * (end - 6 - tx)) / (end - tx));
        g1.stroke();
        g1.restore();
      }
      grain(g1, 0.1, 0, 6, w, SEA.h - 40);
      // One water lily, rocking a little, and more when a ripple reaches it.
      const { lift, lean } = stir.float(lx, ly);
      g1.save();
      g1.translate(lx, ly + lift + Math.sin(time * 0.9) * 1.6);
      g1.rotate(lean + Math.sin(time * 0.7) * 0.04);
      g1.beginPath();
      g1.rect(-L * 2, -L * 2, L * 4, L * 2 + L * 0.16);
      g1.clip();
      g1.drawImage(lily, -L * 1.4, -L * 1.4 + L * 0.02, L * 2.8, L * 2.8);
      g1.restore();
      if (shore.real || open) {
        g1.fillStyle = st.wall;
        g1.beginPath();
        g1.arc(tx, ty, 11, 0, Math.PI * 2);
        g1.fill();
        g1.fillStyle = "#f5257d";
        g1.beginPath();
        g1.arc(tx, ty, 7.5, 0, Math.PI * 2);
        g1.fill();
      }
    };
    const stir = stirWater(el, still, { top: horizon, bottom: horizon + SEA.bottom + 6 }, (y) => y + 3 - horizon);
    let settled = -1;
    return {
      intro: 1.3,
      fps: 24,
      busy: stir.busy,
      draw(t, time) {
        if (settled < 1) {
          paintSky(easeOut(t * 1.2));
          settled = t;
        }
        paintSea(t, time);
      },
      free() {
        stir.free();
        tex.free();
      },
    };
  });

  const goalY = shore ? Math.min(SEA.h - 34, Math.max(12, shore.yFor(req.targetGrade))) : 0;
  return (
    <div ref={host} className="scene absolute inset-x-0 z-0" style={{ height: horizon + SEA.h }} data-scene="course">
      <canvas ref={back} aria-hidden className="absolute left-0 w-full" style={{ top: -UP, height: UP + horizon + 6 }} />
      <canvas ref={front} aria-hidden className="absolute left-0 w-full" style={{ top: horizon - 3, height: SEA.h + 6 }} />
      {shore && box && (shore.real || open) && (
        <div className="absolute inset-x-0 text-[14px] font-semibold leading-none" style={{ top: horizon }}>
          <p className={cx("absolute text-ink", open && "-translate-x-full pr-4 text-right")} style={{ left: shore.today.x + (open ? 0 : 16), top: shore.today.y + 16 }}>
            <span className="pv">{now}</span> today
          </p>
          {history.length > 1 && !hidden && shore.today.x - box.left > 210 && (
            <p className="absolute font-medium text-ink-soft" style={{ left: box.left, top: Math.max(SEA.bottom, shore.ys[8]) + 22 }}>{month(history[0].date)}</p>
          )}
          {open && (
            <p className="absolute -translate-y-1/2 rounded-full bg-card px-2.5 py-1.5 text-ink" style={{ right: box.w - end, top: goalY - 2 }}>
              {goal}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
