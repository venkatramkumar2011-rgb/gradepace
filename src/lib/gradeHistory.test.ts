import assert from "node:assert/strict";
import { test } from "node:test";
import { averageHistory, gradeHistory, shoreAt, shoreline, smoothLine, thin } from "./gradeHistory.ts";
import { calculateTargetRequirements } from "./gradeEngine.ts";
import { createTestState } from "./testState.ts";
import type { Assignment, Course } from "./types.ts";

const work = (id: string, dueDate: string | null, earned: number | null): Assignment => ({
  id, categoryId: "c", title: id, dueDate, pointsEarned: earned, pointsPossible: 100, status: earned === null ? "upcoming" : "completed",
});
const course = (assignments: Assignment[]): Course => ({
  id: "x", name: "X", targetGrade: 90, difficulty: 3, createdAt: "2026-09-01T00:00:00Z",
  categories: [{ id: "c", name: "All", weight: 100, dropLowest: 0 }], assignments,
});

test("the grade after each graded day, in order", () => {
  const h = gradeHistory(course([work("b", "2026-10-02", 80), work("a", "2026-09-10", 100), work("later", "2026-11-01", null)]), "2026-10-20");
  assert.deepEqual(h, [{ date: "2026-09-10", grade: 100 }, { date: "2026-10-02", grade: 90 }]);
});

test("work graded early lands on today, undated work counts from the start", () => {
  const h = gradeHistory(course([work("early", "2026-12-01", 70), work("a", "2026-09-10", 100), work("undated", null, 80)]), "2026-10-20");
  assert.deepEqual(h.map((p) => p.date), ["2026-09-10", "2026-10-20"]);
  assert.equal(h[0].grade, 90);
});

test("no grades means no history", () => {
  assert.deepEqual(gradeHistory(course([work("a", "2026-09-10", null)]), "2026-10-20"), []);
  assert.deepEqual(averageHistory([], "2026-10-20"), []);
});

test("the last point is the grade shown everywhere else", () => {
  const now = new Date(2026, 9, 20);
  const { courses } = createTestState(now);
  for (const c of courses)
    assert.ok(Math.abs(gradeHistory(c, "2026-10-20").at(-1)!.grade - calculateTargetRequirements(c).currentGrade!) < 1e-9);
  const avg = averageHistory(courses, "2026-10-20").at(-1)!.grade;
  const want = courses.reduce((s, c) => s + calculateTargetRequirements(c).currentGrade!, 0) / courses.length;
  assert.ok(Math.abs(avg - want) < 1e-9);
});

test("the line passes through its points and never swings past them", () => {
  const knots = [{ x: 0, y: 10 }, { x: 20, y: 40 }, { x: 60, y: 38 }, { x: 100, y: 5 }];
  const ys = smoothLine(knots, 100, 101);
  for (const k of knots) assert.ok(Math.abs(ys[k.x] - k.y) < 1e-9);
  assert.ok(Math.min(...ys) >= 5 - 1e-9 && Math.max(...ys) <= 40 + 1e-9);
  assert.ok(ys.every(Number.isFinite));
});

test("a better grade is higher land, and today sits exactly on the shore", () => {
  const h = [{ date: "2026-09-10", grade: 80 }, { date: "2026-10-01", grade: 92 }, { date: "2026-10-18", grade: 88 }];
  const s = shoreline(h, { width: 400, top: 20, bottom: 80, todayX: 250, today: "2026-10-20", ahead: 95, now: 88 });
  assert.ok(s.yFor(95) < s.yFor(80));
  assert.ok(Math.abs(shoreAt(s, 400, 250) - s.today.y) < 0.6);
  assert.ok(s.ys.every((y) => y >= 20 - 1e-6 && y <= 80 + 1e-6));
  assert.ok(Math.abs(s.ys.at(-1)! - s.yFor(95)) < 1e-9);
});

test("one grade, or none, still makes a shore", () => {
  const base = { width: 400, top: 20, bottom: 80, todayX: 250, today: "2026-10-20" };
  for (const h of [[], [{ date: "2026-10-20", grade: 88 }]]) {
    const s = shoreline(h, base);
    assert.equal(s.real, false);
    assert.ok(s.ys.every((y) => Number.isFinite(y) && y >= 20 && y <= 80));
  }
});

test("thinning keeps the first and last points, in order", () => {
  const h = Array.from({ length: 40 }, (_, i) => ({ date: `2026-10-${String((i % 28) + 1).padStart(2, "0")}`, grade: i }));
  const t = thin(h, 9);
  assert.equal(t.length, 9);
  assert.equal(t[0].grade, 0);
  assert.equal(t.at(-1)!.grade, 39);
  assert.deepEqual(thin(h.slice(0, 3), 9), h.slice(0, 3));
});

test("the average line waits until half the classes have a grade", () => {
  const h = averageHistory([
    course([work("a", "2026-09-01", 50), work("b", "2026-10-05", 100)]),
    { ...course([work("a", "2026-10-01", 90)]), id: "y" },
    { ...course([work("a", "2026-10-03", 80)]), id: "z" },
  ], "2026-10-20");
  assert.deepEqual(h.map((p) => p.date), ["2026-10-01", "2026-10-03", "2026-10-05"]);
  assert.equal(h[0].grade, 70);
});
