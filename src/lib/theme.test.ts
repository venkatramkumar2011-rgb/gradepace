import assert from "node:assert/strict";
import { test } from "node:test";
import vm from "node:vm";
import { THEME_INIT_SCRIPT, parseThemePreference, skyNow, skyTime, sunTimes } from "./theme.ts";

const at = (month: number, day: number, h: number, m = 0) => new Date(2026, month - 1, day, h, m);

test("days are longer in summer than in winter (or the other way round down south)", () => {
  const len = (d: Date) => sunTimes(d).set - sunTimes(d).rise;
  const jan = new Date(2026, 0, 1).getTimezoneOffset();
  const jul = new Date(2026, 6, 1).getTimezoneOffset();
  const [summer, winter] = jan < jul ? [at(12, 21, 12), at(6, 21, 12)] : [at(6, 21, 12), at(12, 21, 12)];
  assert.ok(len(summer) > 14 * 60 && len(summer) < 15.5 * 60);
  assert.ok(len(winter) > 9 * 60 - 1 && len(winter) < 10 * 60);
});

test("the sky goes night, sunrise, day, sunset, night", () => {
  const d = at(3, 21, 12);
  const { rise, set } = sunTimes(d);
  const sky = (min: number) => skyTime(at(3, 21, Math.floor(min / 60), min % 60));
  assert.equal(sky(3 * 60), "night");
  assert.equal(sky(rise), "sunrise");
  assert.equal(sky(12 * 60), "day");
  assert.equal(sky(set), "sunset");
  assert.equal(sky(23 * 60), "night");
  // Every minute of the day has an answer and the order never jumps back.
  const order: string[] = [];
  for (let m = 0; m < 1440; m++) if (order.at(-1) !== sky(m)) order.push(sky(m));
  assert.deepEqual(order, ["night", "sunrise", "day", "sunset", "night"]);
});

test("the sky changes slowly between sunrise and sunset, and only jumps at the edges of night", () => {
  let last = skyNow("auto", at(3, 21, 0));
  for (let m = 1; m < 1440; m++) {
    const now = at(3, 21, Math.floor(m / 60), m % 60);
    const s = skyNow("auto", now);
    assert.equal(s.time, skyTime(now));
    if (s.time !== "night" && last.time !== "night") {
      assert.ok(s.sun >= last.sun && s.sun - last.sun < 0.01, `sun jumped at ${m}`);
      // How much of the day's own look is showing: never a sudden change.
      const day = (x: typeof s) => (x.to === "day" ? x.t : 1 - x.t);
      assert.ok(Math.abs(day(s) - day(last)) < 0.04, `sky jumped at ${m}`);
      // The page's colors turn over when the picture is halfway there.
      if (s.time !== last.time) assert.ok(Math.abs(s.t - 0.5) < 0.05);
    }
    last = s;
  }
});

test("a picked sky ignores the clock", () => {
  for (const pick of ["sunrise", "day", "sunset", "night"] as const)
    for (const h of [3, 12, 19]) assert.deepEqual([skyNow(pick, at(1, 5, h)).time, skyNow(pick, at(1, 5, h)).t], [pick, 0]);
});

test("light and dark from before skies become day and night", () => {
  assert.deepEqual(["light", "dark", "time", "system", null, "sunset"].map(parseThemePreference), ["day", "night", "auto", "auto", "auto", "sunset"]);
});

function runInit(now: Date, saved: string | null) {
  class Fixed extends Date {
    constructor(...a: unknown[]) {
      if (a.length) super(...(a as [number, number, number]));
      else super(now.getTime());
    }
  }
  const root = { dataset: {} as Record<string, string> };
  vm.runInNewContext(THEME_INIT_SCRIPT, {
    Date: Fixed, Math, localStorage: { getItem: () => saved },
    document: { documentElement: root, querySelector: () => null },
  });
  return root.dataset;
}

test("the script in <head> agrees with skyTime at every hour, all year", () => {
  for (let month = 1; month <= 12; month++)
    for (let h = 0; h < 24; h++) {
      const now = at(month, 11, h, 20);
      const sky = skyTime(now);
      assert.deepEqual({ ...runInit(now, null) }, { sky, theme: sky === "night" ? "dark" : "light" }, `${month}/11 ${h}:20`);
    }
  assert.deepEqual({ ...runInit(at(6, 1, 12), "dark") }, { sky: "night", theme: "dark" });
  assert.deepEqual({ ...runInit(at(6, 1, 2), "sunset") }, { sky: "sunset", theme: "light" });
});
