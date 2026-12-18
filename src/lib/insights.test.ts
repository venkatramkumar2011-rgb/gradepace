import assert from "node:assert/strict";
import { test } from "node:test";
import { allocateWeeklyStudyHours } from "./gradeEngine.ts";
import { daysLeftInWeek, dueAcrossCourses, formatMinutes, gradeReaction, pastDue, todaysBlocks, weekRecap } from "./insights.ts";
import type { Assignment, Course } from "./types.ts";

const now = new Date(2026, 11, 16, 12); // Wednesday
const day = (offset: number) => {
  const d = new Date(2026, 11, 16 + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const asg = (id: string, due: string | null, earned: number | null = null, possible = 100): Assignment => ({
  id, categoryId: "c", title: id, dueDate: due, pointsEarned: earned, pointsPossible: possible,
  status: earned === null ? "upcoming" : "completed",
});
const course = (id: string, assignments: Assignment[], targetGrade = 90): Course => ({
  id, name: id.toUpperCase(), targetGrade, difficulty: 3, createdAt: "",
  categories: [{ id: "c", name: "All", weight: 100, dropLowest: 0 }], assignments,
});

test("due list merges classes, keeps overdue, drops far-off and undated work", () => {
  const items = dueAcrossCourses([
    course("math", [asg("m1", day(3)), asg("m2", day(30)), asg("m3", null), asg("m4", day(-1))]),
    course("bio", [asg("b1", day(0)), asg("b2", day(3), null, 300)]),
  ], now);
  assert.deepEqual(items.map((i) => i.assignment.id), ["m4", "b1", "b2", "m1"]);
  assert.equal(items[0].courseName, "MATH");
});

test("a grade under what you needed is rough, well above is great", () => {
  // Needs 82.5% on each of the two left.
  const c = course("x", [asg("a", day(-5), 90), asg("b", day(1)), asg("c", day(5))], 85);
  assert.equal(gradeReaction(c, "b", 70)!.mood, "rough");
  assert.equal(gradeReaction(c, "b", 99)!.mood, "great");
  assert.equal(gradeReaction(c, "b", 85)!.mood, "steady");
  const r = gradeReaction(c, "b", 70)!;
  assert.ok((r.after.requiredAverage ?? 0) > (r.before.requiredAverage ?? 0));
});

test("a grade that makes the target impossible says so", () => {
  const c = course("x", [asg("a", day(-5), 95), asg("b", day(1)), asg("c", day(5))], 90);
  const r = gradeReaction(c, "b", 40)!;
  assert.equal(r.mood, "out-of-reach");
  assert.ok(r.after.maxAchievable < 90);
});

test("days left in the week count today", () => {
  assert.equal(daysLeftInWeek(new Date(2026, 11, 14, 9)), 7); // Monday
  assert.equal(daysLeftInWeek(now), 5); // Wednesday
  assert.equal(daysLeftInWeek(new Date(2026, 11, 20, 22)), 1); // Sunday
});

test("today's blocks spread what's left over the remaining days", () => {
  const courses = [course("math", [asg("m", day(2))]), course("bio", [asg("b", day(9))])];
  const plan = allocateWeeklyStudyHours(courses, 10, now);
  const studied = new Map([["bio", 60 * 20]]); // bio already done
  const blocks = todaysBlocks(plan.allocations, studied, now);
  assert.equal(blocks.length, 1);
  assert.equal(blocks[0].courseId, "math");
  const left = plan.allocations.find((a) => a.courseId === "math")!.hours * 60;
  assert.equal(blocks[0].minutes, Math.ceil(left / 5 / 15) * 15);
  assert.equal(blocks[0].minutes % 15, 0);
});

test("minutes read naturally", () => {
  assert.equal(formatMinutes(45), "45 min");
  assert.equal(formatMinutes(60), "1 hr");
  assert.equal(formatMinutes(90), "1 hr 30 min");
});

test("past-due work is ungraded work whose date has passed, oldest first", () => {
  const items = pastDue([course("a", [asg("late", day(-3)), asg("later", day(-1)), asg("soon", day(2)), asg("graded", day(-2), 90)])], now);
  assert.deepEqual(items.map((i) => i.assignment.id), ["late", "later"]);
});

test("the weekly recap counts this week's work, grades and study time", () => {
  // Week of Mon Dec 14 to Sun Dec 20, 2026.
  const c = course("a", [asg("mon", day(-2), 95), asg("fri", day(2)), asg("lastweek", day(-7), 50), asg("tue", day(-1), 80)]);
  const sessions = [
    { id: "1", courseId: "a", startedAt: new Date(2026, 11, 15, 18).toISOString(), minutes: 60 },
    { id: "2", courseId: "a", startedAt: new Date(2026, 11, 9, 18).toISOString(), minutes: 30 },
  ];
  const r = weekRecap([c], sessions, now);
  assert.equal(r.weekKey, "2026-12-14");
  assert.equal(r.studiedMinutes, 60);
  assert.equal(r.lastWeekMinutes, 30);
  assert.equal(r.dueThisWeek, 3);
  assert.equal(r.doneThisWeek, 2);
  assert.equal(r.allDone, false);
  assert.equal(r.gradedCount, 2);
  assert.equal(r.averagePercent, 87.5);
  assert.deepEqual(r.best, { title: "mon", courseName: "A", percent: 95 });
});

test("the week counts as all done only when there was work and all of it is in", () => {
  assert.equal(weekRecap([course("a", [asg("x", day(-1), 90)])], [], now).allDone, true);
  assert.equal(weekRecap([course("a", [])], [], now).allDone, false);
});
