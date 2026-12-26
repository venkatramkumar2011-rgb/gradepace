import assert from "node:assert/strict";
import { test } from "node:test";
import {
  allocateWeeklyStudyHours,
  calculateCategoryResult,
  calculateOverallSummary,
  calculateTargetRequirements, lateCheck, missingQuestions,
  calculateUpcomingWeights,
  daysUntil,
  percentToGpa,
} from "./gradeEngine.ts";
import { createTestState } from "./testState.ts";
import { setActivePrefs } from "./prefs.ts";
import { DEFAULT_SETTINGS } from "./types.ts";
import type { Assignment, Course } from "./types.ts";

const NOW = new Date(2026, 10, 17, 15, 30);
const near = (a: number | null, b: number, tol = 1e-6) =>
  assert.ok(a !== null && Math.abs(a - b) < tol, `expected ${a} ≈ ${b}`);

let n = 0;
const a = (
  categoryId: string, earned: number | null, possible: number, due: string | null = null,
  title = `A${++n}`,
): Assignment => ({
  id: `a${++n}`, categoryId, title, dueDate: due, pointsEarned: earned, pointsPossible: possible,
  status: earned === null ? "upcoming" : "completed",
});

const course = (over: Partial<Course>): Course => ({
  id: "c", name: "Course", targetGrade: 90, difficulty: 3, createdAt: "", categories: [],
  assignments: [], ...over,
});

test("current grade is normalised by graded category weights", () => {
  const c = course({
    categories: [
      { id: "ex", name: "Exams", weight: 50, dropLowest: 0 },
      { id: "lab", name: "Labs", weight: 30, dropLowest: 0 },
      { id: "hw", name: "Homework", weight: 20, dropLowest: 0 },
    ],
    assignments: [a("ex", 80, 100), a("hw", 18, 20)],
  });
  // (50×80 + 20×90) / 70
  near(calculateTargetRequirements(c).currentGrade, 5800 / 70);
});

test("required average, STRETCH", () => {
  const c = course({
    targetGrade: 90,
    categories: [{ id: "ex", name: "Exams", weight: 100, dropLowest: 0 }],
    assignments: [a("ex", 80, 100), a("ex", null, 100)],
  });
  const r = calculateTargetRequirements(c);
  near(r.currentGrade, 80);
  near(r.requiredAverage, 100);
  assert.equal(r.status, "STRETCH");
  near(r.maxAchievable, 90);
  near(r.gradeGap, 20);
});

test("ON_TRACK when required <= current, and secured targets clamp to 0", () => {
  const cats = [{ id: "ex", name: "Exams", weight: 100, dropLowest: 0 }];
  const r = calculateTargetRequirements(
    course({ targetGrade: 85, categories: cats, assignments: [a("ex", 95, 100), a("ex", null, 100)] }),
  );
  near(r.requiredAverage, 75);
  assert.equal(r.status, "ON_TRACK");
  assert.equal(r.gradeGap, 0);

  const s = calculateTargetRequirements(
    course({ targetGrade: 40, categories: cats, assignments: [a("ex", 95, 100), a("ex", null, 100)] }),
  );
  assert.equal(s.requiredAverage, 0);
  assert.equal(s.targetSecured, true);
});

test("IMPOSSIBLE reports the maximum achievable grade", () => {
  const c = course({
    targetGrade: 93,
    categories: [{ id: "ex", name: "Exams", weight: 100, dropLowest: 0 }],
    assignments: [a("ex", 60, 100), a("ex", 70, 100), a("ex", null, 100)],
  });
  const r = calculateTargetRequirements(c);
  assert.equal(r.status, "IMPOSSIBLE");
  near(r.requiredAverage, 149);
  near(r.maxAchievable, 230 / 3);
  // Lowering the target to the max makes it exactly reachable.
  const fixed = calculateTargetRequirements({ ...c, targetGrade: r.maxAchievable });
  assert.equal(fixed.status, "STRETCH");
  near(fixed.requiredAverage, 100);
});

test("empty categories count as fully remaining", () => {
  const c = course({
    targetGrade: 90,
    categories: [
      { id: "ex", name: "Exams", weight: 60, dropLowest: 0 },
      { id: "final", name: "Final", weight: 40, dropLowest: 0 },
    ],
    assignments: [a("ex", 80, 100)],
  });
  const r = calculateTargetRequirements(c);
  near(r.remainingWeight, 40);
  near(r.requiredAverage, ((90 - 48) / 40) * 100); // 105
  assert.equal(r.status, "IMPOSSIBLE");
  near(r.maxAchievable, 88);
});

test("no grades yet: required equals the target", () => {
  const r = calculateTargetRequirements(
    course({
      targetGrade: 93,
      categories: [{ id: "ex", name: "Exams", weight: 100, dropLowest: 0 }],
      assignments: [a("ex", null, 100)],
    }),
  );
  assert.equal(r.currentGrade, null);
  near(r.requiredAverage, 93);
  assert.equal(r.status, "ON_TRACK");
});

test("finished course has no required average", () => {
  const cats = [{ id: "ex", name: "Exams", weight: 100, dropLowest: 0 }];
  const r = calculateTargetRequirements(
    course({ targetGrade: 90, categories: cats, assignments: [a("ex", 85, 100)] }),
  );
  assert.equal(r.requiredAverage, null);
  assert.equal(r.status, "IMPOSSIBLE");
  near(r.maxAchievable, 85);
});

test("drop lowest N", () => {
  const cat = { id: "q", name: "Quizzes", weight: 20, dropLowest: 1 };
  const low = a("q", 5, 10);
  const r = calculateCategoryResult(cat, [a("q", 9, 10), low, a("q", 10, 10), a("q", null, 10)]);
  near(r.currentScore, 95);
  assert.deepEqual(r.droppedIds, [low.id]);
  near(r.lockedFraction, 2 / 3);
  near(r.earnedPoints, 20 * (2 / 3) * 0.95);

  // A single graded quiz still shows in the current score, but is dropped
  // from projections because upcoming work can replace it.
  const single = calculateCategoryResult(cat, [a("q", 5, 10), a("q", null, 10)]);
  near(single.currentScore, 50);
  assert.equal(single.lockedFraction, 0);
  near(single.remainingPoints, 20);
});

test("weights that do not sum to 100 are normalised", () => {
  const c = course({
    targetGrade: 90,
    categories: [
      { id: "x", name: "X", weight: 30, dropLowest: 0 },
      { id: "y", name: "Y", weight: 20, dropLowest: 0 },
    ],
    assignments: [a("x", 80, 100), a("y", null, 100)],
  });
  const r = calculateTargetRequirements(c);
  near(r.remainingWeight, 40);
  near(r.requiredAverage, ((90 - 48) / 40) * 100);
});

test("upcoming weights and daysUntil", () => {
  assert.equal(daysUntil("2026-11-21", NOW), 4);
  assert.equal(daysUntil("2026-11-17", NOW), 0);
  assert.equal(daysUntil("2026-11-15", NOW), -2);
  assert.equal(daysUntil(null, NOW), null);
  const c = course({
    categories: [
      { id: "ex", name: "Exams", weight: 50, dropLowest: 0 },
      { id: "hw", name: "Homework", weight: 50, dropLowest: 0 },
    ],
    assignments: [a("ex", 80, 100), a("ex", null, 100, "2026-11-21", "Midterm")],
  });
  const [u] = calculateUpcomingWeights(c, NOW);
  near(u.weight, 25);
  assert.equal(u.daysUntil, 4);
});

test("allocation sums to the budget in half-hour steps", () => {
  const { courses } = createTestState(NOW);
  for (const budget of [5, 12.5, 15, 23, 40]) {
    const plan = allocateWeeklyStudyHours(courses, budget, NOW);
    assert.equal(plan.totalAllocated, budget);
    for (const al of plan.allocations) assert.equal((al.hours * 2) % 1, 0);
  }
});

test("seed data: Orgo is a stretch and gets most of the week", () => {
  const { courses } = createTestState(NOW);
  const [orgo, psych] = courses.map(calculateTargetRequirements);
  assert.equal(orgo.status, "STRETCH");
  near(orgo.currentGrade, 88.0625);
  near(orgo.requiredAverage, ((90 - 35.225) / 60) * 100);
  assert.equal(psych.status, "ON_TRACK");

  const plan = allocateWeeklyStudyHours(courses, 15, NOW);
  const [o, p] = plan.allocations;
  assert.ok(o.hours > p.hours);
  assert.equal(o.topAssignment?.assignment.title, "Midterm 2");
  near(o.factors.upcomingWeight, 25 + 5 + 2.5);
  assert.match(
    o.explanation,
    /^\d+(\.5)? hrs — Midterm 2 \(25% weight\) due in 4 days \+ need 91\.3% average to hit your 90% target$/,
  );
});

test("more urgency, pressure or difficulty never reduces a course's hours", () => {
  const cats = [{ id: "ex", name: "Exams", weight: 100, dropLowest: 0 }];
  const mk = (id: string, over: Partial<Course>, earned = 85, due: string | null = null) =>
    course({
      id, categories: cats,
      assignments: [a("ex", earned, 100), a("ex", null, 100, due)], ...over,
    });
  const hours = (x: Course, y: Course) =>
    allocateWeeklyStudyHours([x, y], 20, NOW).allocations.map((al) => al.hours);

  assert.deepEqual(hours(mk("a", {}), mk("b", {})), [10, 10]);
  let [x, y] = hours(mk("a", { difficulty: 5 }), mk("b", { difficulty: 1 }));
  assert.ok(x > y);
  [x, y] = hours(mk("a", {}, 70), mk("b", {}, 95));
  assert.ok(x > y);
  [x, y] = hours(mk("a", {}, 85, "2026-11-20"), mk("b", {}, 85, "2026-12-25"));
  assert.ok(x > y);
});

test("courses with no remaining work get zero hours", () => {
  const cats = [{ id: "ex", name: "Exams", weight: 100, dropLowest: 0 }];
  const finished = course({ id: "f", categories: cats, assignments: [a("ex", 95, 100)] });
  const active = course({ id: "g", categories: cats, assignments: [a("ex", null, 100)] });
  const plan = allocateWeeklyStudyHours([finished, active], 10, NOW);
  assert.deepEqual(plan.allocations.map((al) => al.hours), [0, 10]);
  assert.equal(allocateWeeklyStudyHours([finished], 10, NOW).totalAllocated, 0);
  assert.equal(allocateWeeklyStudyHours([], 10, NOW).totalAllocated, 0);
});

test("GPA scale and overall summary", () => {
  assert.deepEqual(percentToGpa(93), { points: 4.0, letter: "A" });
  assert.deepEqual(percentToGpa(89.99), { points: 3.3, letter: "B+" });
  assert.deepEqual(percentToGpa(12), { points: 0, letter: "F" });
  const s = calculateOverallSummary(createTestState(NOW).courses);
  assert.equal(s.gradedCourses, 2);
  assert.deepEqual(s.counts, { ON_TRACK: 1, STRETCH: 1, IMPOSSIBLE: 0 });
  near(s.gpa, (3.3 + 4.0) / 2);
});

test("what-if projection matches the required average and moves with scores", async () => {
  const { projectFinalGrade } = await import("./gradeEngine.ts");
  const orgo = createTestState(new Date(2026, 10, 17)).courses[0];
  const req = calculateTargetRequirements(orgo);
  // Scoring exactly the required average everywhere lands on the target.
  assert.ok(Math.abs(projectFinalGrade(orgo, {}, req.requiredAverage!) - orgo.targetGrade) < 0.05);
  assert.ok(Math.abs(projectFinalGrade(orgo, {}, 100) - req.maxAchievable) < 0.05);
  const upcoming = orgo.assignments.find((a) => a.status === "upcoming")!;
  const base = projectFinalGrade(orgo, {}, 80);
  assert.ok(projectFinalGrade(orgo, { [upcoming.id]: 100 }, 80) > base);
});

test("past-due work with no grade counts as 0 only when that setting is on", () => {
  const c = course({
    categories: [{ id: "hw", name: "Homework", weight: 100, dropLowest: 0 }],
    assignments: [a("hw", 10, 10), a("hw", null, 10, "2020-01-01"), a("hw", null, 10, "2999-01-01")],
  });
  assert.equal(calculateTargetRequirements(c).currentGrade, 100);
  setActivePrefs({ ...DEFAULT_SETTINGS, missingAsZero: true });
  try {
    // Your own assignment, past due with no grade: asked about first, not counted yet.
    assert.equal(calculateTargetRequirements(c).currentGrade, 100);
    assert.deepEqual(missingQuestions([c]).map((q) => q.reason), ["no-grade"]);
    // Said yes: now it's a 0.
    const yes = { ...c, assignments: c.assignments.map((x) => (x.dueDate === "2020-01-01" ? { ...x, missing: "yes" as const } : x)) };
    assert.equal(calculateTargetRequirements(yes).currentGrade, 50);
    assert.equal(calculateUpcomingWeights(yes, NOW).length, 1, "only the future one is still to come");
    assert.deepEqual(missingQuestions([yes]), []);
  } finally {
    setActivePrefs(DEFAULT_SETTINGS);
  }
});

test("late Canvas work counts as 0 only when it's realistic", () => {
  const today = "2026-12-20";
  const base = { id: "x", categoryId: "hw", title: "Lab 4", dueDate: "2026-12-10", pointsPossible: 10 };
  const ungraded = { ...base, pointsEarned: null, status: "upcoming" as const };
  // Handed in online, Canvas marks it missing: counts as 0, no question.
  assert.deepEqual(lateCheck({ ...ungraded, submit: "online", canvasMissing: true }, today, true), {
    assignment: { ...ungraded, submit: "online", canvasMissing: true, status: "completed", pointsEarned: 0 }, ask: null,
  });
  // Turned in, waiting for a grade: never a 0.
  assert.equal(lateCheck({ ...ungraded, submit: "online", submitted: true }, today, true).ask, null);
  assert.equal(lateCheck({ ...ungraded, submit: "online", submitted: true }, today, true).assignment.pointsEarned, null);
  // On paper, in class, or nothing to hand in: asked first.
  for (const submit of ["paper", "none", "external"] as const) {
    const r = lateCheck({ ...ungraded, submit }, today, true);
    assert.equal(r.ask, "no-grade", submit);
    assert.equal(r.assignment.pointsEarned, null, submit);
  }
  // Said no: waits for a real grade, no more questions.
  assert.deepEqual(lateCheck({ ...ungraded, submit: "none", missing: "no" }, today, true).ask, null);
  // Setting off: nothing past due counts, nothing is asked.
  assert.equal(lateCheck({ ...ungraded, submit: "none" }, today, false).ask, null);

  // Canvas's automatic missing grade on something you can't hand in on Canvas: doesn't count until confirmed,
  // even with the setting off.
  const autoZero = { ...base, pointsEarned: 0, status: "completed" as const, autoGrade: true, canvasMissing: true, submit: "none" as const };
  const r = lateCheck(autoZero, today, false);
  assert.equal(r.ask, "canvas-grade");
  assert.equal(r.assignment.pointsEarned, null);
  assert.equal(lateCheck({ ...autoZero, missing: "yes" }, today, false).assignment.pointsEarned, 0);
  assert.equal(lateCheck({ ...autoZero, missing: "no" }, today, false).ask, null);
  // The same automatic grade on online work is realistic: it counts.
  assert.equal(lateCheck({ ...autoZero, submit: "online" }, today, false).assignment.pointsEarned, 0);
  // A grade a teacher entered (no missing flag) always counts as is.
  assert.equal(lateCheck({ ...base, pointsEarned: 7, status: "completed", submit: "paper" }, today, true).assignment.pointsEarned, 7);
});
