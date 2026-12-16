import assert from "node:assert/strict";
import { test } from "node:test";
import { matchCourse, sanitizeScan } from "./scanSchema.ts";

test("cleans scanned classes: missing is zero, unknown categories added, bad dates dropped", () => {
  const [bio, eng] = sanitizeScan({
    classes: [
      {
        courseName: " AP Biology ", teacher: "Ms. Ortiz", currentPercent: 91.4,
        categories: [{ name: "Tests", weight: 60 }, { name: "Labs", weight: 40 }],
        assignments: [
          { title: "Unit 1 Test", categoryName: "tests", dueDate: "2026-10-02", pointsEarned: 45, pointsPossible: 50, missing: false },
          { title: "Lab 3", categoryName: "Labs", dueDate: "10/9", pointsEarned: 12, pointsPossible: 20, missing: true },
          { title: "Unit 2 Test", categoryName: "Tests", dueDate: null, pointsEarned: null, pointsPossible: null, missing: false },
        ],
      },
      {
        courseName: "English 10", teacher: null, currentPercent: null, categories: [],
        assignments: [{ title: "Essay", categoryName: "Writing", dueDate: null, pointsEarned: 88, pointsPossible: 100, missing: false }],
      },
      { courseName: "  ", teacher: null, currentPercent: null, categories: [], assignments: [] },
    ],
  });
  assert.equal(bio.courseName, "AP Biology");
  assert.equal(bio.weightsFound, true);
  assert.equal(bio.assignments[0].categoryName, "Tests");
  assert.equal(bio.assignments[1].pointsEarned, 0);
  assert.equal(bio.assignments[1].dueDate, null);
  assert.equal(bio.assignments[2].pointsPossible, 100);
  assert.deepEqual(eng.categories, [{ name: "Writing", weight: 100 }]);
  assert.equal(eng.weightsFound, false);
});

test("matches a scanned class to an existing course by name", () => {
  const courses = [{ id: "a", name: "AP Biology" }, { id: "b", name: "Algebra 2" }];
  assert.equal(matchCourse("AP Biology - Period 3", courses)?.id, "a");
  assert.equal(matchCourse("Algebra II Honors", courses)?.id, "b");
  assert.equal(matchCourse("Spanish 2", courses), null);
});

test("joins photos of the same class and names unnamed ones", async () => {
  const { classesFromPages } = await import("./scanSchema.ts");
  const page = (courseName: string | null, titles: string[], weights: [string, number][] | null = null) => ({
    parsed: {
      courseName,
      categories: weights ? weights.map(([name, weight]) => ({ name, weight })) : [{ name: "Assignments", weight: 100 }],
      weightsFound: weights !== null,
      assignments: titles.map((title) => ({
        title, categoryName: weights ? weights[0][0] : "Assignments", dueDate: null,
        pointsEarned: 9, pointsPossible: 10, missing: false,
      })),
      skipped: 0,
    },
    overallPercent: null,
    unsure: 1,
  });
  const classes = classesFromPages([
    page("AP Biology", ["Lab 1"], [["Labs", 30], ["Tests", 70]]),
    page(null, ["Lab 2"]), // second screenshot of the same long list
    page("English 10", ["Essay"]),
    page(null, []), // not a grades table: left out
  ]);
  assert.deepEqual(classes.map((c) => [c.courseName, c.assignments.length, c.unsure]), [
    ["AP Biology", 2, 2],
    ["English 10", 1, 1],
  ]);
  assert.equal(classes[0].weightsFound, false, "the photo without weights adds an unweighted category");

  // Overlapping screenshots of a long list: rows seen twice count once.
  const [overlap] = classesFromPages([page("Chemistry", ["Lab 1", "Lab 2"]), page(null, ["Lab 2", "Lab 3"])]);
  assert.deepEqual(overlap.assignments.map((a) => a.title), ["Lab 1", "Lab 2", "Lab 3"]);

  const [only] = classesFromPages([page(null, ["Quiz"])]);
  assert.equal(only.courseName, "Class from photo 1");
});
