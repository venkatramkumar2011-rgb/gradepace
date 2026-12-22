import assert from "node:assert/strict";
import { test } from "node:test";
import type { CalItem } from "./calendar.ts";
import { dayRays, weekHeadline } from "./weekRays.ts";

const days = ["2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24", "2026-12-25", "2026-12-26", "2026-12-27"];
const due = (date: string, title: string, weight = 5, done = false): CalItem =>
  ({ kind: "due", id: title, courseId: "c", title, courseName: "Chem", date, hue: 1, weight, done });
const study = (date: string, minutes: number): CalItem =>
  ({ kind: "study", id: date, courseId: "c", title: "Chem", date, start: 960, end: 960 + minutes, hue: 1 });
const rays = (...items: CalItem[]) => {
  const map = new Map<string, CalItem[]>();
  for (const i of items) map.set(i.date, [...(map.get(i.date) ?? []), i]);
  return dayRays(days, map);
};

test("a big test makes a longer ray than homework, and finished work makes none", () => {
  const r = rays(due("2026-12-23", "Problem set", 2), due("2026-12-26", "Midterm 2", 25), due("2026-12-24", "Essay", 10, true));
  assert.ok(r[5].load > r[2].load && r[2].load > 0);
  assert.equal(r[3].load, 0);
  assert.deepEqual(r.map((x) => x.test), [false, false, false, false, false, true, false]);
});

test("'latest' or 'contest' isn't a test", () => {
  assert.equal(rays(due("2026-12-23", "Contest entry"))[2].test, false);
});

test("the headline leads with today's studying", () => {
  assert.deepEqual(weekHeadline(rays(study("2026-12-22", 120), study("2026-12-23", 30)), "2026-12-22"),
    { big: "2 hours", rest: "of studying today, then it gets easier." });
  assert.equal(weekHeadline(rays(study("2026-12-22", 45), due("2026-12-26", "Midterm", 25)), "2026-12-22").rest,
    "of studying today. Saturday is the big one.");
  assert.equal(weekHeadline(rays(study("2026-12-27", 60)), "2026-12-27").rest, "of studying today.");
});

test("the headline covers what's due, empty weeks, and other weeks", () => {
  assert.deepEqual(weekHeadline(rays(due("2026-12-26", "Midterm")), "2026-12-22"),
    { big: "1 due", rest: "before the week's out. First up is Midterm on Saturday." });
  assert.equal(weekHeadline(rays(), "2026-12-22").big, "All clear");
  assert.equal(weekHeadline(rays(), "2027-01-05").big, "All done");
  assert.equal(weekHeadline(rays(due("2026-12-23", "Essay")), "2027-01-05").big, "1 late");
  assert.equal(weekHeadline(rays(), "2026-12-01").big, "Wide open");
  assert.equal(weekHeadline(rays(due("2026-12-23", "Essay")), "2026-12-01").rest, "that week, starting with Essay on Wednesday.");
});
