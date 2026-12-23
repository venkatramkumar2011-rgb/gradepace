/**
 * The picture an iPhone or iPad shows while GradePace opens from its Home Screen icon:
 * the empty sky, instead of a white screen. It only takes one that is exactly the size of
 * its screen, so there is one per size, each in day and night, and iPads get one per way up.
 * It picks them when the icon is added, so a change needs the icon added again.
 *
 * New size? Add it here, then run `node scripts/launch-art.mjs` (dev server running).
 */
interface Screen {
  w: number;
  h: number;
  dpr: 2 | 3;
  /** Space the system keeps free at the bottom and the right. Left out, it goes by the shape. */
  bottom?: number;
  right?: number;
}
const ipad = (w: number, h: number): Screen[] => [{ w, h, dpr: 2, bottom: 20 }, { w: h, h: w, dpr: 2, bottom: 20 }];

export const SCREENS: Screen[] = [
  { w: 375, h: 667, dpr: 2 }, // 8, SE (2nd and 3rd)
  { w: 360, h: 780, dpr: 3 }, // 12 mini, 13 mini
  { w: 375, h: 812, dpr: 3 }, // X, Xs, 11 Pro
  { w: 390, h: 844, dpr: 3 }, // 12, 13, 14, 16e, 17e
  { w: 393, h: 852, dpr: 3 }, // 14 Pro, 15, 16
  { w: 402, h: 874, dpr: 3 }, // 16 Pro, 17, 17 Pro, 18 Pro
  { w: 414, h: 896, dpr: 2 }, // Xr, 11
  { w: 414, h: 896, dpr: 3 }, // Xs Max, 11 Pro Max
  { w: 420, h: 912, dpr: 3 }, // Air
  { w: 428, h: 926, dpr: 3 }, // 12 Pro Max, 13 Pro Max, 14 Plus
  { w: 430, h: 932, dpr: 3 }, // 14 Pro Max, 15 Plus, 15 Pro Max, 16 Plus
  { w: 440, h: 956, dpr: 3 }, // 16 Pro Max, 17 Pro Max, 18 Pro Max
  { w: 466, h: 678, dpr: 3, bottom: 34, right: 84 }, // iPhone Duo, closed (the clock is beside the page)
  ...ipad(756, 1158), // iPad mini (A20 Pro)
  ...ipad(820, 1180), // iPad (A16), iPad Air 11
  ...ipad(834, 1210), // iPad Pro 11 (M4, M5)
  ...ipad(1024, 1366), // iPad Air 13
  ...ipad(1032, 1376), // iPad Pro 13 (M4, M5)
];

export const launchFile = (s: (typeof SCREENS)[number], sky: "day" | "night") => `${sky}-${s.w * s.dpr}x${s.h * s.dpr}.jpg`;

/** For the page's <head>: every picture, with the screen it is for. */
export const LAUNCH_IMAGES = SCREENS.flatMap((s) => {
  // The device's own width and height don't change when it turns.
  const [short, long] = [Math.min(s.w, s.h), Math.max(s.w, s.h)];
  const screen = `(device-width: ${short}px) and (device-height: ${long}px) and (-webkit-device-pixel-ratio: ${s.dpr}) and (orientation: ${s.w > s.h ? "landscape" : "portrait"})`;
  return [
    { url: `/launch/${launchFile(s, "day")}`, media: `${screen} and (prefers-color-scheme: light)` },
    { url: `/launch/${launchFile(s, "night")}`, media: `${screen} and (prefers-color-scheme: dark)` },
  ];
});
