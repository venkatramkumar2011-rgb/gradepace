import type { SkyNow, SkyTime } from "@/lib/theme";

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
  /** Three looks for the middle of the day, one per screen: Home, the class page, everything else. */
  gold: make({ ...SEA, sk0: "#fff1d6", sk1: "#ffdfa6", sk2: "#ff9b78", ray: "#ffc93a", sn0: "#ffd22e", sn1: "#ff7a2f", uRayA: 0.8, uGlow: 44 }),
  coral: make({ ...SEA, sk0: "#ffe6dc", sk1: "#ffbdb4", sk2: "#ff8a72", ray: "#ffd24a", sn0: "#ffe04a", sn1: "#ff5f4a", se0: "#2a2fc4", se1: "#5a72f2", se2: "#ffc0c4", uRayA: 0.82, uGlow: 48 }),
  noon: make({ ...SEA, sk0: "#8fd0ff", sk1: "#c9ebff", sk2: "#fff0cf", ray: "#ffffff", sn0: "#ffdd3c", sn1: "#ff9a2c", uRayA: 0.62, uGlow: 34 }),
  sunrise: make({ ...SEA, sk0: "#a9b6ff", sk1: "#e0c6ff", sk2: "#ffb7a8", ray: "#fff0b8", sn0: "#ffd95e", sn1: "#ff7a5c", se0: "#2a37b8", se1: "#5a78f0", se2: "#c9c2ff", uRayA: 0.9, uGlow: 46 }),
  sunset: make({ ...SEA, sk0: "#ffcdb4", sk1: "#ff9f86", sk2: "#ff6658", ray: "#ffcf57", sn0: "#ffe250", sn1: "#ff4a38", se0: "#2b249c", se1: "#7a5fe6", se2: "#ffb4a6", uRayA: 0.86, uGlow: 52 }),
  /** Deep blue, for the home-screen widgets (scripts/widget-art). */
  cobalt: make({ ...SEA, sk0: "#1746dc", sk1: "#3f86ff", sk2: "#ffd99a", ray: "#8dbcff", sn0: "#ffd22e", sn1: "#ff9a22", uRayA: 0.8, uGlow: 30 }),
  night: make({ sk0: "#0a0e33", sk1: "#151c56", sk2: "#3a3390", ray: "#4552b4", sn0: "#ffc2dd", sn1: "#9a6be0", se0: "#0b1246", se1: "#193494", se2: "#4470c4", sand: "#111741", foam: "#b9c8f7", uRayA: 0.5, uMoon: 1, uGlow: 38 }),
} as const;
export type PaletteName = keyof typeof PALETTES;

/** Focus's posters: the same four skies turned all the way up. */
export const POSTERS: Record<SkyTime, Palette> = {
  sunrise: make({ ...SEA, sk0: "#8b9bff", sk1: "#d8b0ff", sk2: "#ff9f93", ray: "#fff1c4", sn0: "#ffe14f", sn1: "#ff8a4a", lit0: "#ffe14f", lit1: "#ff9a5a", se0: "#2330b4", se1: "#4a63ee", se2: "#c9c2ff", uRayA: 1, uGlow: 30 }),
  day: make({ ...SEA, sk0: "#ffce24", sk1: "#ffbf1a", sk2: "#ff9a3a", ray: "#fff0a6", sn0: "#fffbe8", sn1: "#ffe88a", lit0: "#ff8a2e", lit1: "#ff5238", uRayA: 1, uGlow: 26 }),
  sunset: make({ ...SEA, sk0: "#ff9468", sk1: "#ff6b57", sk2: "#ff4b77", ray: "#ffc38a", sn0: "#ffe350", sn1: "#ffa52e", lit0: "#ffe350", lit1: "#ffb13a", se0: "#28208f", se1: "#6a4fe0", se2: "#ffb4a6", uRayA: 1, uGlow: 30 }),
  night: make({ sk0: "#0b1040", sk1: "#1d1c69", sk2: "#54309a", ray: "#5a57c8", sn0: "#ff7fbd", sn1: "#a52f93", lit0: "#a8439c", lit1: "#5a39b6", se0: "#0b1246", se1: "#1c2f92", se2: "#4470c4", sand: "#111741", foam: "#c9c4ff", uRayA: 1, uMoon: 1, uGlow: 34 }),
};

/** What a scene needs to know to pick its colors: the sky, and the page's own background. */
export interface Weather { sky: SkyNow; paper: RGB }

const between = (look: (t: SkyTime) => Palette, { sky, paper }: Weather): Palette => ({
  ...(sky.t <= 0 ? look(sky.from) : sky.t >= 1 ? look(sky.to) : blend(look(sky.from), look(sky.to), sky.t)),
  // The beach is always exactly the color of the page it runs into.
  sand: paper,
});

/** Which colors a screen wears: its own at midday, and everyone's sunrise, sunset or night. */
export const paletteFor = (own: "gold" | "coral" | "noon", w: Weather): Palette => between((t) => PALETTES[t === "day" ? own : t], w);
export const posterFor = (w: Weather): Palette => between((t) => POSTERS[t], w);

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

/** Plain colors for the walls that sit in front of a scene. */
export const STUCCO: Record<SkyTime, { wall: string; low: string; shade: string; ink: string }> = {
  sunrise: { wall: "#fff8f6", low: "#fbe2dc", shade: "#cfc9f4", ink: "#15110f" },
  day: { wall: "#fffaf0", low: "#fbecd6", shade: "#cfcdf0", ink: "#15110f" },
  sunset: { wall: "#fff2e8", low: "#ffd9c0", shade: "#d9bbe0", ink: "#15110f" },
  night: { wall: "#27317c", low: "#1c2563", shade: "#141b4c", ink: "#fdf1dc" },
};
