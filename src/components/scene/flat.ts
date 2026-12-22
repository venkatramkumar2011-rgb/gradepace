import type { Artist, SceneTextures } from "./gl";

type Three = [number, number, number];
const css = (c: unknown, a = 1) => `rgb(${(c as Three).map((x) => Math.round(x * 255)).join(" ")} / ${a})`;
const TAU = Math.PI * 2;

/**
 * The same scenes without WebGL: flat colors and plain shapes, no grain or ripples.
 * Used on browsers that can't run the shaders, so nobody gets an empty screen.
 */
export function flatArtist(): Artist {
  return {
    scene(g, { w, h }, part, u, tex, rows = [0, h]) {
      const n = (k: string, d = 0) => (typeof u[k] === "number" ? (u[k] as number) : d);
      const hz = n("uHz", h);
      const [sx, sy] = u.uSun as [number, number];
      g.save();
      g.beginPath();
      g.rect(0, rows[0], w, rows[1] - rows[0]);
      g.clip();
      if (part === 1) {
        const ys = (tex as SceneTextures & { ys?: ArrayLike<number> })?.ys ?? [h, h];
        const water = g.createLinearGradient(0, hz, 0, h);
        water.addColorStop(0, css(u.se0));
        water.addColorStop(0.5, css(u.se1));
        water.addColorStop(1, css(u.se2));
        g.fillStyle = water;
        g.fillRect(0, hz, w, h - hz);
        const shore = () => {
          g.beginPath();
          for (let i = 0; i < ys.length; i++) g.lineTo((i / (ys.length - 1)) * w, ys[i]);
        };
        shore();
        g.lineTo(w, h);
        g.lineTo(0, h);
        g.fillStyle = css(u.sand);
        g.fill();
        shore();
        g.strokeStyle = css(u.foam);
        g.lineWidth = 5;
        g.stroke();
        const drops = (u.drop ?? []) as ArrayLike<number>;
        g.lineWidth = 2;
        for (let i = 0; i < drops.length; i += 4) {
          if (drops[i + 3] <= 0) continue;
          g.globalAlpha = Math.max(0, 1 - drops[i + 2] / 2) * drops[i + 3];
          g.beginPath();
          g.ellipse(drops[i], drops[i + 1], 4 + drops[i + 2] * 60, 2 + drops[i + 2] * 22, 0, 0, TAU);
          g.stroke();
        }
        g.restore();
        return;
      }
      if (part === 3) {
        g.fillStyle = css(u.sand);
        g.fillRect(0, 0, w, h);
        g.restore();
        return;
      }
      const air = g.createLinearGradient(0, 0, 0, hz);
      air.addColorStop(0, css(u.sk0));
      air.addColorStop(0.6, css(u.sk1));
      air.addColorStop(1, css(u.sk2));
      g.fillStyle = air;
      g.fillRect(0, 0, w, h);
      const count = n("uRayN", 24);
      const far = part === 2 ? n("uRing1", 400) : 1400;
      const near = part === 2 ? n("uRing0", 100) : 0;
      for (let k = 0; k < count; k++) {
        const a = part === 2 ? -Math.PI / 2 + ((k + 0.5) / count) * TAU : (k / count) * TAU + n("uRot");
        const half = (TAU / count) * (part === 2 ? 0.31 : 0.25);
        const on = part === 2 && k < n("uLit") * count;
        g.fillStyle = on ? css(u.lit1 ?? u.sn1) : css(u.ray, part === 2 ? 0.3 : 0.45 * n("uRayA", 1));
        g.beginPath();
        g.arc(sx, sy, far, a - half, a + half);
        g.arc(sx, sy, near, a + half, a - half, true);
        g.fill();
      }
      const sun = g.createLinearGradient(0, sy - n("uSunR"), 0, sy + n("uSunR"));
      sun.addColorStop(0, css(u.sn0));
      sun.addColorStop(1, css(u.sn1));
      g.fillStyle = sun;
      g.beginPath();
      g.arc(sx, sy, n("uSunR"), 0, TAU);
      g.fill();
      g.restore();
    },
    flower(g, x, y, r, _scale, u) {
      const count = (u.N as number) || 5;
      const open = typeof u.O === "number" ? Math.max(0.08, u.O) : 1;
      const spread = count === 1 ? 0 : open * ((u.Smax as number) || 1);
      g.save();
      g.translate(x, y);
      g.rotate((u.Rt as number) || 0);
      for (let k = 0; k < count; k++) {
        g.save();
        g.rotate((k - (count - 1) / 2) * (TAU / count) * spread);
        const wide = r * ((u.Wd as number) || 0.4) * 1.5;
        for (const [c, side] of [[u.k1, 1], [u.k2, 0.55]] as const) {
          g.fillStyle = css(c);
          g.beginPath();
          g.moveTo(0, 0);
          g.bezierCurveTo(-wide * side, -r * 0.3, -wide * side * 0.8, -r, 0, -r);
          g.bezierCurveTo(wide * side * 0.8, -r, wide * side, -r * 0.3, 0, 0);
          g.fill();
        }
        g.restore();
      }
      if (u.Cen && open > 0.6) {
        g.fillStyle = css(u.kc ?? [1, 0.81, 0.18]);
        g.beginPath();
        g.arc(0, 0, r * 0.16, 0, TAU);
        g.fill();
      }
      g.restore();
    },
    textures() {
      const t: SceneTextures & { ys?: ArrayLike<number> } = {
        range: [0, 1], mirror() {}, bind() {}, free() {},
        coast(ys) {
          t.ys = ys;
        },
      };
      return t;
    },
  };
}
