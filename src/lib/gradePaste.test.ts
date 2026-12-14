import assert from "node:assert/strict";
import { test } from "node:test";
import { parsePastedGrades } from "./gradePaste.ts";

const now = new Date(2026, 10, 17);

test("reads a table with a header, separate possible column and weights", () => {
  const text = [
    "Algebra II - Smith",
    "Tests 50%",
    "Quizzes 30%",
    "Homework 20%",
    "Assignment\tCategory\tDue Date\tScore\tPossible\tPercent",
    "Unit 1 Test\tTests\t09/25/2026\t88\t100\t88%",
    "Quiz 1\tQuizzes\t09/12/2026\t9\t10\t90%",
    "HW 1.1\tHomework\t09/03/2026\tM\t10\t0%",
    "HW 1.2\tHomework\t09/05/2026\tEx\t10\t",
    "Unit 2 Test\tTests\t11/25/2026\t\t100\t",
  ].join("\n");
  const r = parsePastedGrades(text, now);
  assert.equal(r.courseName, "Algebra II - Smith");
  assert.equal(r.weightsFound, true);
  assert.deepEqual(r.categories, [
    { name: "Tests", weight: 50 },
    { name: "Quizzes", weight: 30 },
    { name: "Homework", weight: 20 },
  ]);
  assert.equal(r.assignments.length, 4); // excused row dropped
  const [t1, q1, hw, t2] = r.assignments;
  assert.deepEqual([t1.pointsEarned, t1.pointsPossible, t1.dueDate], [88, 100, "2026-09-25"]);
  assert.deepEqual([q1.pointsEarned, q1.pointsPossible], [9, 10]);
  assert.deepEqual([hw.pointsEarned, hw.pointsPossible, hw.missing], [0, 10, true]);
  assert.deepEqual([t2.pointsEarned, t2.pointsPossible, t2.dueDate], [null, 100, "2026-11-25"]);
});

test("reads fraction scores without a header", () => {
  const text = "Lab 1\tLabs\t10/2/26\t18/20\tA-\nLab 2\tLabs\t10/9/26\t15 / 20\nEssay\tWriting\t12/1/26\t--";
  const r = parsePastedGrades(text, now);
  assert.equal(r.assignments.length, 3);
  assert.deepEqual(r.assignments.map((a) => [a.title, a.categoryName, a.pointsEarned, a.pointsPossible]), [
    ["Lab 1", "Labs", 18, 20],
    ["Lab 2", "Labs", 15, 20],
    ["Essay", "Writing", null, 100],
  ]);
  assert.equal(r.weightsFound, false);
  assert.deepEqual(r.categories.map((c) => c.weight), [50, 50]);
});

test("uses section headings as categories and percent-only scores", () => {
  const text = ["Homework", "HW 1\t9/3\t95%", "HW 2\t9/10\t80%", "Tests", "Test 1\t9/30\t72%"].join("\n");
  const r = parsePastedGrades(text, now);
  assert.deepEqual(r.assignments.map((a) => [a.categoryName, a.pointsEarned, a.dueDate]), [
    ["Homework", 95, "2026-09-03"],
    ["Homework", 80, "2026-09-10"],
    ["Tests", 72, "2026-09-30"],
  ]);
});

test("percent column fills in when the score column is a percent of points", () => {
  const text = "Name\tPoints Possible\tScore\nProject\t50\t90%";
  const [a] = parsePastedGrades(text, now).assignments;
  assert.deepEqual([a.pointsEarned, a.pointsPossible], [45, 50]);
});

test("space-aligned columns work too", () => {
  const text = "Quiz 3    Quizzes    10/20/2026    7/10";
  const [a] = parsePastedGrades(text, now).assignments;
  assert.deepEqual([a.title, a.categoryName, a.pointsEarned, a.pointsPossible], ["Quiz 3", "Quizzes", 7, 10]);
});

test("ignores text with no grade rows", () => {
  const r = parsePastedGrades("Welcome to Student Connection\nLog out", now);
  assert.equal(r.assignments.length, 0);
});
