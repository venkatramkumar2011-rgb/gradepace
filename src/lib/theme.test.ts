import assert from "node:assert/strict";
import { test } from "node:test";
import vm from "node:vm";
import { THEME_INIT_SCRIPT, isDark, skyTime, sunTimes } from "./theme.ts";

const at = (month: number, day: number, h: number, m = 0) => new Date(2026, month - 1, day, h, m);

test("days are longer in summer than in winter (or the other way round down south)", () => {
  const len = (d: Date) => sunTimes(d).set - sunTimes(d).rise;
  const jan = new Date(2026, 0, 1).getTimezoneOffset();
  const jul = new Date(2026, 6, 1).getTimezoneOffset();
  const [summer, winter] = jan < jul ? [at(12, 21, 12), at(6, 21, 12)] : [at(6, 21, 12), at(12, 21, 12)];
  assert.ok(len(summer) > 14 * 60 && len(summer) < 15.5 * 60);
  assert.ok(len(winter) > 9 * 60 - 1 && len(winter) < 10 * 60);
});

test("the sky goes night, dawn, day, sunset, night", () => {
  const d = at(3, 21, 12);
  const { rise, set } = sunTimes(d);
  const sky = (min: number) => skyTime(at(3, 21, Math.floor(min / 60), min % 60));
  assert.equal(sky(3 * 60), "night");
  assert.equal(sky(rise), "dawn");
  assert.equal(sky(12 * 60), "day");
  assert.equal(sky(set), "sunset");
  assert.equal(sky(23 * 60), "night");
  // Every minute of the day has an answer and the order never jumps back.
  const order: string[] = [];
  for (let m = 0; m < 1440; m++) if (order.at(-1) !== sky(m)) order.push(sky(m));
  assert.deepEqual(order, ["night", "dawn", "day", "sunset", "night"]);
});

test("light and dark ignore the clock, time of day follows it", () => {
  assert.equal(isDark("light", at(1, 5, 23)), false);
  assert.equal(isDark("dark", at(1, 5, 12)), true);
  assert.equal(isDark("time", at(1, 5, 23)), true);
  assert.equal(isDark("time", at(1, 5, 12)), false);
});

test("the script in <head> agrees with skyTime at every hour, all year", () => {
  for (let month = 1; month <= 12; month++)
    for (let h = 0; h < 24; h++) {
      const now = at(month, 11, h, 20);
      class Fixed extends Date {
        constructor(...a: unknown[]) {
          if (a.length) super(...(a as [number, number, number]));
          else super(now.getTime());
        }
      }
      const root = { dataset: {} as Record<string, string> };
      vm.runInNewContext(THEME_INIT_SCRIPT, {
        Date: Fixed, Math, localStorage: { getItem: () => null },
        document: { documentElement: root, querySelector: () => null },
      });
      assert.equal(root.dataset.sky, skyTime(now), `${month}/11 ${h}:20`);
      assert.equal(root.dataset.theme, isDark("time", now) ? "dark" : "light");
    }
});
