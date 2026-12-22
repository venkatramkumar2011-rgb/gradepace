import type { SkyTime } from "@/lib/theme";

/** Every color a scene is painted with, as 0..1 RGB triples ready for the shaders. */
export interface Palette {
  sk0: RGB; sk1: RGB; sk2: RGB; ray: RGB; sn0: RGB; sn1: RGB;
  se0: RGB; se1: RGB; se2: RGB; sand: RGB; foam: RGB;
  uRayA: number; uMoon: number; uGlow: number;
  [key: string]: RGB | number;
}
export type RGB = [number, number, number];

export const rgb = (hex: string): RGB => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as RGB;
export const css = (c: RGB, a = 1) => `rgb(${c.map((x) => Math.round(x * 255)).join(" ")} / ${a})`;
export const mixRgb = (a: RGB, b: RGB, t: number): RGB => a.map((x, i) => x + (b[i] - x) * t) as RGB;

type Raw = { [K in keyof Palette]: string | number };
const make = (o: Record<string, string | number>): Palette =>
  Object.fromEntries(Object.entries(o as Raw).map(([k, v]) => [k, typeof v === "string" ? rgb(v) : v])) as Palette;

const SEA = { se0: "#1b3fd6", se1: "#2f7bf5", se2: "#9fe0ea", sand: "#f8edd5", foam: "#fffaf0", uMoon: 0 };

export const PALETTES = {
  /** Late-afternoon gold: Home and the default daylight look. */
  gold: make({ ...SEA, sk0: "#fff1d6", sk1: "#ffdfa6", sk2: "#ff9b78", ray: "#ffc93a", sn0: "#ffd22e", sn1: "#ff7a2f", uRayA: 0.8, uGlow: 44 }),
  dawn: make({ ...SEA, sk0: "#b3bfff", sk1: "#dccdff", sk2: "#ffbdb6", ray: "#fff0b8", sn0: "#ffd66b", sn1: "#ff7a5c", se0: "#2235b8", se1: "#3a5fe6", se2: "#8fb4f8", uRayA: 0.85, uGlow: 44 }),
  noon: make({ ...SEA, sk0: "#8fd0ff", sk1: "#c9ebff", sk2: "#fff0cf", ray: "#ffffff", sn0: "#ffdd3c", sn1: "#ff9a2c", uRayA: 0.62, uGlow: 34 }),
  sunset: make({ ...SEA, sk0: "#ffe6dc", sk1: "#ffbdb4", sk2: "#ff8a72", ray: "#ffd24a", sn0: "#ffe04a", sn1: "#ff5f4a", se0: "#2a2fc4", se1: "#5a72f2", se2: "#ffc0c4", uRayA: 0.82, uGlow: 48 }),
  /** Focus: first light, which turns into full day as the session goes on. */
  first: make({ ...SEA, sk0: "#1c2a9c", sk1: "#5a55d6", sk2: "#ff9fb4", ray: "#8f9cff", sn0: "#ffd22e", sn1: "#ff7a2f", se0: "#141f86", se1: "#2f4fd8", se2: "#8fa6f8", uRayA: 0.8, uGlow: 30 }),
  day: make({ ...SEA, sk0: "#1746dc", sk1: "#3f86ff", sk2: "#ffd99a", ray: "#8dbcff", sn0: "#ffd22e", sn1: "#ff9a22", uRayA: 0.8, uGlow: 30 }),
  night: make({ sk0: "#0a0e33", sk1: "#151c56", sk2: "#33358c", ray: "#4552b4", sn0: "#c9a2f0", sn1: "#6660d4", se0: "#0b1246", se1: "#193494", se2: "#4470c4", sand: "#111741", foam: "#b9c8f7", uRayA: 0.5, uMoon: 1, uGlow: 38 }),
} as const;
export type PaletteName = keyof typeof PALETTES;

/** Which palette a screen wears: its own by day, the clock's in "time of day", night in dark. */
export function paletteFor(own: "gold" | "dawn" | "noon" | "sunset", dark: boolean, sky: SkyTime | null): PaletteName {
  if (dark) return "night";
  if (!sky || sky === "night") return own;
  return sky === "dawn" ? "dawn" : sky === "day" ? (own === "gold" ? "gold" : "noon") : "sunset";
}

/** Between two palettes, for a sky that changes slowly (Focus: dawn into day). */
export function blend(a: Palette, b: Palette, t: number): Palette {
  return Object.fromEntries(
    Object.keys(a).map((k) => {
      const x = a[k];
      const y = b[k];
      return [k, typeof x === "number" ? x + ((y as number) - x) * t : mixRgb(x, y as RGB, t)];
    }),
  ) as Palette;
}

/** Plain colors for the walls and lettering that sit in front of a scene. */
export const STUCCO = {
  light: { wall: "#fffaf0", low: "#fbecd6", shade: "#cfcdf0", deep: "#aab0e6", ink: "#15110f" },
  dark: { wall: "#27317c", low: "#1c2563", shade: "#141b4c", deep: "#0d1238", ink: "#fdf1dc" },
};
