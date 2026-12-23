"use client";

/**
 * Paints the GradePace logo with the app's own scene engine: the lotus at sunrise (and under
 * the moon), and the name with its two arch A's. Only for making the files; it never ships.
 *
 * To run it again: copy page.tsx and save.ts to src/app/logo-art/page.tsx and
 * src/app/logo-art/save/route.ts, start `npm run dev`, open /logo-art, wait for "Saved",
 * then delete src/app/logo-art and run `python3 scripts/logo-art/make.py`.
 */
import { useEffect, useRef, useState } from "react";
import { FLOWERS } from "@/components/scene/flora";
import { artist, type Uniforms } from "@/components/scene/gl";
import { PALETTES } from "@/components/scene/palettes";

const PX = 1024;
type G = CanvasRenderingContext2D;
/** A square picture `w` units wide, with the logo (drawn for 170) moved by dx, dy. */
interface Frame { w: number; dx: number; dy: number }
const ICON: Frame = { w: 170, dx: 0, dy: 0 };
/** Android's round icons show the middle 2/3 of the picture, so the petals stay inside that. */
const LAYER: Frame = { w: 304, dx: 67, dy: 61 };
/** The website's version of the same: only the middle 80% is safe. */
const MASK: Frame = { w: 220, dx: 25, dy: 19 };
/** Closer in, for browser tabs. */
const TAB: Frame = { w: 152, dx: -9, dy: -12 };

export default function LogoArt() {
  const box = useRef<HTMLDivElement>(null);
  const [said, say] = useState("Painting");
  useEffect(() => {
    const a = artist();
    const tex = a.textures();
    const jobs: Promise<unknown>[] = [];
    const make = (w: number, h = w, px = PX) => {
      const c = document.createElement("canvas");
      const k = px / w;
      c.width = px;
      c.height = Math.round(h * k);
      const g = c.getContext("2d")!;
      g.scale(k, k);
      return { c, g, k };
    };
    const save = (c: HTMLCanvasElement, name: string) => {
      box.current?.append(c);
      jobs.push(new Promise<void>((done, fail) => c.toBlob(async (b) => {
        const r = await fetch(`/logo-art/save?name=${name}`, { method: "POST", body: b });
        if (r.ok) done();
        else fail(new Error(name));
      }, "image/png")));
    };

    const look = (dark: boolean) => (dark ? PALETTES.night : PALETTES.sunrise);
    const scene = (g: G, k: number, dark: boolean, f: Frame) => {
      const size = { w: f.w, h: f.w, scale: k };
      const sun: [number, number] = [85 + f.dx, 84 + f.dy];
      const hz = 116 + f.dy;
      const u = { ...look(dark), uSun: sun, uSunR: 48, uHz: hz, uRayN: 20, uRot: 0.25, uGlow: 14, T: 3 } as Uniforms;
      a.scene(g, size, 0, u);
      tex.coast(Array.from({ length: 33 }, () => f.w + 40));
      tex.mirror(null);
      a.scene(g, size, 1, { ...u, uSun: [sun[0], hz] }, tex, [hz - 2, f.w]);
    };
    /** One half painted, then mirrored, so both sides match. */
    const lotus = (g: G, k: number, dark: boolean, f: Frame) => {
      const o = make(f.w);
      const x = 85 + f.dx;
      a.flower(o.g, x, 133 + f.dy, 67, k, { ...FLOWERS.lotus, Sd: 4, Lt: [-0.2, 0.9], Dim: dark ? 0.16 : 0 });
      for (const flip of [1, -1]) {
        g.save();
        g.translate(x, 0);
        g.scale(flip, 1);
        g.beginPath();
        g.rect(-f.w, 0, f.w + 0.1, f.w);
        g.clip();
        g.drawImage(o.c, -x, 0, f.w, f.w);
        g.restore();
      }
    };

    /** The name. The A's are arches with a small sun coming up inside (LogoMark.tsx has the same shape). */
    const tanker = getComputedStyle(document.documentElement).getPropertyValue("--font-tanker");
    const word = (dark: boolean) => {
      const m = document.createElement("canvas").getContext("2d")!;
      m.font = `100px ${tanker}`;
      const cap = m.measureText("E").actualBoundingBoxAscent;
      const aw = (cap * 62) / 100;
      const gap = 3.5;
      const parts = ["GR", null, "DEP", null, "CE"];
      const w = parts.reduce((s, p) => s + (p ? m.measureText(p).width : aw + gap * 2), 0);
      const { c, g } = make(w + 4, cap + 8, 1600);
      g.font = m.font;
      g.fillStyle = dark ? "#fdf1dc" : "#15110f";
      const suns = dark ? ["#c9a2ff", "#ff8fc0"] : ["#ff8a2c", "#e8177d"];
      let x = 2;
      for (const p of parts) {
        if (p) {
          g.fillText(p, x, cap + 4);
          x += m.measureText(p).width;
          continue;
        }
        g.save();
        g.translate(x + gap, 4);
        g.scale(cap / 100, cap / 100);
        g.fill(new Path2D("M0 100V31a31 31 0 0 1 62 0v69H45V74H17v26zM17 60h28V31a14 14 0 0 0-28 0z"), "evenodd");
        g.fillStyle = suns.shift()!;
        g.fill(new Path2D("M19 60a12 12 0 0 1 24 0z"));
        g.restore();
        x += aw + gap * 2;
      }
      console.log("cap height", cap / 100, "em");
      return c;
    };

    void document.fonts.load(`100px ${tanker}`, "GRADEPACE").then(async () => {
      for (const dark of [false, true]) {
        const mode = dark ? "night" : "day";
        for (const [name, f] of [["icon", ICON], ["mask", MASK], ["tab", TAB]] as const) {
          const { c, g, k } = make(f.w);
          scene(g, k, dark, f);
          lotus(g, k, dark, f);
          save(c, `${name}-${mode}`);
        }
        const back = make(LAYER.w);
        scene(back.g, back.k, dark, LAYER);
        save(back.c, `back-${mode}`);
        const bloom = make(LAYER.w);
        lotus(bloom.g, bloom.k, dark, LAYER);
        save(bloom.c, `bloom-${mode}`);

        // The sun and the lotus with nothing behind them, for the opening screens.
        const mark = make(ICON.w);
        mark.g.save();
        mark.g.beginPath();
        mark.g.arc(85, 84, 47.6, 0, 7);
        mark.g.clip();
        const sky = make(ICON.w);
        a.scene(sky.g, { w: 170, h: 170, scale: sky.k }, 0, { ...look(dark), uSun: [85, 84], uSunR: 48, uHz: 400, uRayN: 20, uRot: 0.25, uGlow: 14, T: 3 } as Uniforms);
        mark.g.drawImage(sky.c, 0, 0, 170, 170);
        mark.g.restore();
        lotus(mark.g, mark.k, dark, ICON);
        save(mark.c, `mark-${mode}`);
        save(word(dark), `word-${mode}`);
      }
      await Promise.all(jobs);
      tex.free();
      say("Saved");
    });
  }, []);
  return (
    <main style={{ background: "#9aa3bf", padding: 8 }}>
      <p>{said}</p>
      <div ref={box} className="[&_canvas]:m-1 [&_canvas]:inline-block [&_canvas]:w-[180px]" />
    </main>
  );
}
