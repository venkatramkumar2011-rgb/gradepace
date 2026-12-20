import { test } from "node:test";
import assert from "node:assert/strict";
import {
  newSchoolYear,
  checkMinimum, cumulativeGpa, dayType, gpaOf, meetsOn, normalizeUrl, sanitizeCourseExtras,
  sanitizeSchoolSettings, sanitizeSteps, sanitizeTerms, suggestSteps, isAssessment,
} from "./school.ts";
import { sanitizeState } from "./backup.ts";
import type { Assignment, Course } from "./types.ts";

test("weighted GPA adds the level boost; unweighted ignores it", () => {
  const g = gpaOf([{ percent: 95, level: "ap" }, { percent: 85, level: "honors" }, { percent: 75 }], {})!;
  assert.equal(g.unweighted.toFixed(3), ((4 + 3 + 2) / 3).toFixed(3));
  assert.equal(g.weighted.toFixed(3), ((5 + 3.5 + 2) / 3).toFixed(3));
});

test("custom boosts and no boost on a failing grade", () => {
  const g = gpaOf([{ percent: 50, level: "ap" }, { percent: 93, level: "honors" }], { honorsBoost: 1, advancedBoost: 1 })!;
  assert.equal(g.weighted, (0 + 5) / 2);
  assert.equal(gpaOf([], {}), null);
});

test("cumulative GPA counts past terms and this one", () => {
  const g = cumulativeGpa([{ id: "t", name: "Fall", classes: [{ name: "A", percent: 95 }] }], [{ percent: 85 }], {})!;
  assert.equal(g.unweighted, (4 + 3) / 2);
  assert.equal(g.count, 2);
});

test("GPA minimum: safe, close, below", () => {
  const g = { unweighted: 3.1, weighted: 3.6, count: 4 };
  assert.equal(checkMinimum(g, { gpaMinimum: 3.0 })!.state, "close");
  assert.equal(checkMinimum(g, { gpaMinimum: 3.2 })!.state, "below");
  assert.equal(checkMinimum(g, { gpaMinimum: 3.2, gpaMinimumWeighted: true })!.state, "safe");
  assert.equal(checkMinimum(g, {}), null);
});

test("A/B days alternate on school days, skipping weekends and days off", () => {
  // 2026-12-07 is a Monday.
  const anchor = "2026-12-07";
  assert.equal(dayType("2026-12-07", anchor), "A");
  assert.equal(dayType("2026-12-08", anchor), "B");
  assert.equal(dayType("2026-12-11", anchor), "A"); // Fri: 4 school days later
  assert.equal(dayType("2026-12-12", anchor), null); // Saturday
  assert.equal(dayType("2026-12-14", anchor), "B"); // Mon after
  assert.equal(dayType("2026-12-14", anchor, ["2026-12-09"]), "A"); // a day off shifts it
  assert.equal(dayType("2026-12-09", anchor, ["2026-12-09"]), null);
  assert.equal(dayType("2026-12-04", anchor), "B"); // the Friday before
  assert.equal(dayType("2026-12-08", undefined), null);
});

test("meetings: weekdays, and A/B days on a rotation", () => {
  const m = { id: "m", days: [1, 2, 3, 4, 5], start: "08:00", end: "09:00" };
  assert.equal(meetsOn(m, "2026-12-07", {}), true);
  assert.equal(meetsOn(m, "2026-12-12", {}), false);
  const b = { ...m, dayType: "B" as const };
  assert.equal(meetsOn(b, "2026-12-07", { rotationAnchor: "2026-12-07" }), false);
  assert.equal(meetsOn(b, "2026-12-08", { rotationAnchor: "2026-12-07" }), true);
  assert.equal(meetsOn(m, "2026-12-07", { offDays: ["2026-12-07"] }), false);
});

test("suggested steps fit before the due date", () => {
  let n = 0;
  const a: Assignment = { id: "a", categoryId: "c", title: "History essay", dueDate: "2026-12-17", pointsEarned: null, pointsPossible: 100, status: "upcoming" };
  const steps = suggestSteps(a, "2026-12-07", () => `s${n++}`);
  assert.deepEqual(steps.map((s) => s.title), ["Outline", "First draft", "Edit and polish"]);
  assert.ok(steps.every((s) => s.date! > "2026-12-07" && s.date! < "2026-12-17"));
  assert.ok(steps[0].date! < steps[1].date! && steps[1].date! < steps[2].date!);
});

test("assessments are found by title or category", () => {
  const course = { categories: [{ id: "t", name: "Tests", weight: 50, dropLowest: 0 }, { id: "h", name: "Homework", weight: 50, dropLowest: 0 }] } as Course;
  const a = (title: string, categoryId: string) => ({ id: "x", title, categoryId }) as Assignment;
  assert.equal(isAssessment(course, a("Chapter 4", "t")), true);
  assert.equal(isAssessment(course, a("Quiz 2", "h")), true);
  assert.equal(isAssessment(course, a("Worksheet", "h")), false);
});

test("links get https and must be web addresses", () => {
  assert.equal(normalizeUrl("quizlet.com/abc"), "https://quizlet.com/abc");
  assert.equal(normalizeUrl("javascript:alert(1)"), null);
  assert.equal(normalizeUrl("hello"), null);
});

test("sanitizers keep good data and drop the rest", () => {
  const x = sanitizeCourseExtras({
    level: "ap", teacher: { name: " Ms. Ortiz ", email: "o@school.org", junk: 1 },
    links: [{ id: "l", url: "docs.google.com/x", label: "" }, { id: "m", url: "javascript:x" }],
    meetings: [{ id: "m", days: [1, 3, 9], start: "08:00", end: "08:50", dayType: "A" }, { id: "n", days: [1], start: "09:00", end: "08:00" }],
  });
  assert.equal(x.level, "ap");
  assert.deepEqual(x.teacher, { name: "Ms. Ortiz", email: "o@school.org" });
  assert.equal(x.links!.length, 1);
  assert.equal(x.links![0].label, "docs.google.com");
  assert.deepEqual(x.meetings, [{ id: "m", days: [1, 3], start: "08:00", end: "08:50", dayType: "A" }]);
  assert.deepEqual(sanitizeCourseExtras({ level: "regular" }), {});
  assert.deepEqual(sanitizeSteps([{ id: "1", title: "Outline", date: "bad", done: 1 }]), [{ id: "1", title: "Outline", date: null, done: false }]);
  assert.equal(sanitizeTerms([{ id: "t", classes: [{ name: "Bio", percent: "x" }] }])![0].classes.length, 0);
  assert.deepEqual(sanitizeSchoolSettings({ honorsBoost: 9, bedtime: "22:30", offDays: ["2026-12-25", "x"] }), { bedtime: "22:30", offDays: ["2026-12-25"] });
});

test("a full saved state keeps the new fields", () => {
  const state = sanitizeState({
    version: 1, weeklyStudyBudget: 10,
    courses: [{
      id: "c", name: "Bio", targetGrade: 90, difficulty: 3, level: "honors", notes: "bring goggles",
      categories: [{ id: "g", name: "Labs", weight: 100, dropLowest: 0 }],
      assignments: [{ id: "a", categoryId: "g", title: "Lab", dueDate: null, pointsEarned: null, pointsPossible: 10, steps: [{ id: "s", title: "Collect data", date: null, done: true }] }],
    }],
    terms: [{ id: "t", name: "Fall", classes: [{ name: "Bio", percent: 91 }] }],
    settings: { gpaMinimum: 3.5, rotationAnchor: "2026-12-07" },
  });
  assert.equal(state.courses[0].level, "honors");
  assert.equal(state.courses[0].notes, "bring goggles");
  assert.equal(state.courses[0].assignments[0].steps![0].done, true);
  assert.equal(state.terms![0].classes[0].percent, 91);
  assert.equal(state.settings!.gpaMinimum, 3.5);
});

test("a new school year saves graded classes as a past term and clears the rest", () => {
  const graded: Course = {
    id: "bio", name: "Biology", targetGrade: 90, difficulty: 3, createdAt: "", level: "ap",
    categories: [{ id: "c", name: "All", weight: 100, dropLowest: 0 }],
    assignments: [{ id: "a", categoryId: "c", title: "Quiz", dueDate: null, pointsEarned: 9, pointsPossible: 10, status: "completed" }],
  };
  const empty: Course = { ...graded, id: "art", name: "Art", level: undefined, assignments: [] };
  const next = newSchoolYear({
    version: 1, weeklyStudyBudget: 12, courses: [graded, empty],
    sessions: [{ id: "s", courseId: "bio", startedAt: "", minutes: 30 } as never],
    events: [
      { id: "e1", title: "Practice", date: "2026-12-01", start: "16:00", end: "18:00" },
      { id: "e2", title: "Lab", date: "2026-12-02", start: "16:00", end: "17:00", courseId: "bio" },
    ],
    settings: { gradeEntry: "own", termEnd: "2027-01-20", bedtime: "22:30" },
  }, "2026-27", "t1");
  assert.deepEqual(next.courses, []);
  assert.equal(next.sessions, undefined);
  assert.deepEqual(next.events?.map((e) => e.id), ["e1"]);
  assert.deepEqual(next.terms, [{ id: "t1", name: "2026-27", classes: [{ name: "Biology", percent: 90, level: "ap" }] }]);
  assert.equal(next.settings?.termEnd, undefined);
  assert.equal(next.settings?.bedtime, "22:30", "other settings stay");
  assert.equal(next.weeklyStudyBudget, 12);
});
