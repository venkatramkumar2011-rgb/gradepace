import assert from "node:assert/strict";
import { test } from "node:test";
import { finalNeedsByHand, finalNeedsForCourse, pickFinal } from "./finals.ts";
import type { Course } from "./types.ts";

const course: Course = {
  id: "c", name: "Chem", targetGrade: 93, difficulty: 3, createdAt: "",
  categories: [
    { id: "hw", name: "Homework", weight: 80, dropLowest: 0 },
    { id: "fin", name: "Final", weight: 20, dropLowest: 0 },
  ],
  assignments: [
    { id: "h1", categoryId: "hw", title: "HW 1", dueDate: "2026-12-01", pointsEarned: 85, pointsPossible: 100, status: "completed" },
    { id: "quiz", categoryId: "hw", title: "Quiz", dueDate: "2026-12-20", pointsEarned: null, pointsPossible: 10, status: "upcoming" },
    { id: "f", categoryId: "fin", title: "Final Exam", dueDate: "2026-12-22", pointsEarned: null, pointsPossible: 100, status: "upcoming" },
  ],
};
const now = new Date(2026, 11, 17);
const byLabel = (needs: { label: string; needed: number; state: string }[], l: string) => needs.find((n) => n.label === l)!;

test("by hand: 85% going in, final worth 20%", () => {
  const needs = finalNeedsByHand(85, 20);
  assert.equal(byLabel(needs, "A").needed.toFixed(1), "110.0");
  assert.equal(byLabel(needs, "A").state, "out");
  assert.equal(byLabel(needs, "B").needed.toFixed(1), "60.0");
  assert.equal(byLabel(needs, "B").state, "need");
  assert.equal(byLabel(needs, "D").state, "secured");
});

test("by hand: a target row is added first when asked", () => {
  const needs = finalNeedsByHand(85, 20, 87);
  assert.equal(needs[0].label, "Target");
  assert.equal(needs[0].needed.toFixed(1), "95.0");
});

test("by hand: a final worth nothing can only keep or miss a grade", () => {
  const needs = finalNeedsByHand(85, 0);
  assert.equal(byLabel(needs, "B").state, "secured");
  assert.equal(byLabel(needs, "A").state, "out");
});

test("the assignment called final is picked over heavier work", () => {
  assert.equal(pickFinal(course, now), "f");
  const noName = { ...course, assignments: course.assignments.map((a) => (a.id === "f" ? { ...a, title: "Unit 9" } : a)) };
  assert.equal(pickFinal(noName, now), "f"); // still the heaviest
  assert.equal(pickFinal({ ...course, assignments: [] }, now), null);
});

test("from a class: the final's weight and the score needed match the math", () => {
  // Homework lands at 85% (graded 85 + quiz assumed 85), final worth 20%.
  const r = finalNeedsForCourse(course, "f", 85);
  assert.equal(r.weight.toFixed(1), "20.0");
  assert.equal(byLabel(r.needs, "B").needed.toFixed(1), "60.0");
  assert.equal(byLabel(r.needs, "Target").label, "Target");
  assert.equal(byLabel(r.needs, "A").state, "out");
});

test("a goal that is exactly a letter cutoff doesn't get a second row", () => {
  const r = finalNeedsForCourse({ ...course, targetGrade: 90 }, "f", 85);
  assert.equal(r.needs.some((n) => n.label === "Target"), false);
  assert.equal(r.needs.length, 4);
});
