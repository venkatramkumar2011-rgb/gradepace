"use client";

/**
 * Paints the pictures inside the iPhone widget with the same scene engine as the app,
 * so the two always match. Only for making the files; it never ships.
 *
 * To run it again: copy page.tsx and save.ts to src/app/widget-art/page.tsx and
 * src/app/widget-art/save/route.ts, start `npm run dev`, open /widget-art, wait for
 * "Saved", then delete src/app/widget-art. GradePaceWidget.swift has the same numbers.
 */
import { useEffect, useRef, useState } from "react";
import { Bower, climb, FLOWERS, grain, sprites } from "@/components/scene/flora";
import { artist } from "@/components/scene/gl";
import { PALETTES } from "@/components/scene/palettes";

const W = 200;
const H = 172;
const SCALE = 3;
const ARCH = { x: 17, w: 166, crown: 20, base: 165 };
const SUN = { x: W / 2, y: 101, r: 46 };
const HORIZON = 142;
const RAYS = 40;
/** How far the flowers have climbed in each picture. */
const GROWTH = [0.24, 0.36, 0.48, 0.6, 0.72, 1];

export default function WidgetArt() {
  const box = useRef<HTMLDivElement>(null);
  const [said, say] = useState("Painting");
  useEffect(() => {
    const a = artist();
    const make = () => {
      const c = document.createElement("canvas");
      c.width = W * SCALE;
      c.height = H * SCALE;
      const g = c.getContext("2d")!;
      g.scale(SCALE, SCALE);
      box.current?.append(c);
      return { c, g };
    };
    const jobs: Promise<unknown>[] = [];
    const save = (c: HTMLCanvasElement, name: string, type: string) =>
      jobs.push(new Promise<void>((done) => c.toBlob(async (b) => {
        await fetch(`/widget-art/save?name=${name}`, { method: "POST", body: b });
        done();
      }, type, 0.92)));
    const size = { w: W, h: H, scale: SCALE };
    for (const mode of ["light", "dark"] as const) {
      const dark = mode === "dark";
      const pal = dark ? PALETTES.night : PALETTES.cobalt;
      const tex = a.textures();
      tex.coast(Array.from({ length: 33 }, (_, i) => ARCH.base - 4 + 2.4 * Math.sin((i / 32) * 5 + 0.6)));
      tex.mirror(null);
      for (const lit of [0, 1]) {
        const { c, g } = make();
        a.scene(g, size, 2, { ...pal, uSun: [SUN.x, SUN.y], uSunR: SUN.r, uHz: HORIZON, uRayN: RAYS, uLit: lit, uRing0: SUN.r + 5, uRing1: 130 });
        a.scene(g, size, 1, { ...pal, uSun: [SUN.x, HORIZON], uSunR: SUN.r, uHz: HORIZON, T: 7 }, tex, [HORIZON - 2, H]);
        a.flower(g, SUN.x, HORIZON + 14, 13, SCALE, { ...FLOWERS.lotus, O: 1, Sd: 4, Lt: [-0.5, 0.8], Dim: dark ? 0.2 : 0 });
        grain(g, 0.09, 0, 0, W, H);
        save(c, `${lit ? "Lit" : "Sky"}-${mode}.jpg`, "image/jpeg");
      }
      tex.free();
      GROWTH.forEach((t, i) => {
        const { c, g } = make();
        const vines = new Bower(W, H, SCALE);
        climb(vines, sprites(a, dark), ARCH, 210, 23, { deep: 12, tip: 6.5, size: 0.52 });
        vines.ready();
        vines.draw(g, t);
        save(c, `Flowers${i + 1}-${mode}.png`, "image/png");
      });
    }
    void Promise.all(jobs).then(() => say("Saved"));
  }, []);
  return (
    <main style={{ background: "#fffaf0", padding: 8 }}>
      <p>{said}</p>
      <div ref={box} className="[&_canvas]:inline-block [&_canvas]:w-[200px]" />
    </main>
  );
}
