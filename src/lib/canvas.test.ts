import assert from "node:assert/strict";
import { test } from "node:test";
import {
  CanvasError, canvasGetAll, mapCanvasCourse, mapCanvasCourses, mergeCanvasCourse,
  normalizeCanvasBaseUrl, summarizeCanvasChanges, type RawCanvasGroup,
} from "./canvas.ts";
import { calculateTargetRequirements } from "./gradeEngine.ts";

const NOW = new Date(2026, 10, 17);
let n = 0;
const newId = () => `id${++n}`;

const groups: RawCanvasGroup[] = [
  {
    id: 10, name: "Exams", group_weight: 60, rules: {},
    assignments: [
      { id: 1, name: "Midterm", points_possible: 100, due_at: "2026-10-20T16:00:00Z",
        submission: { score: 80, workflow_state: "graded" } },
      { id: 2, name: "Final", points_possible: 100, due_at: "2026-12-15T16:00:00Z",
        submission: { score: null, workflow_state: "unsubmitted" } },
    ],
  },
  {
    id: 11, name: "Quizzes", group_weight: 40, rules: { drop_lowest: 1 },
    assignments: [
      { id: 3, name: "Quiz 1", points_possible: 10, submission: { score: 9, workflow_state: "graded" } },
      { id: 4, name: "Quiz 2", points_possible: 10, submission: { score: 5, workflow_state: "graded" } },
      { id: 5, name: "Submitted, not graded", points_possible: 10,
        submission: { score: null, workflow_state: "submitted" } },
      { id: 6, name: "Excused", points_possible: 10, submission: { excused: true } },
      { id: 7, name: "Practice", points_possible: 10, omit_from_final_grade: true },
      { id: 8, name: "Draft", points_possible: 10, published: false },
      { id: 9, name: "Survey", points_possible: 0 },
    ],
  },
  { id: 12, name: "Empty", group_weight: 0, assignments: [] },
];

test("normalizeCanvasBaseUrl accepts school hosts and rejects unsafe ones", () => {
  assert.equal(normalizeCanvasBaseUrl("school.instructure.com"), "https://school.instructure.com");
  assert.equal(
    normalizeCanvasBaseUrl(" https://Canvas.School.edu/courses/12?x=1 "),
    "https://canvas.school.edu",
  );
  for (const bad of ["", "http://school.instructure.com", "localhost", "https://127.0.0.1",
    "https://10.0.0.5/api", "https://[::1]", "https://user:pw@school.edu", "https://canvas.internal",
    "https://school.edu:8443", "intranet"]) {
    assert.throws(() => normalizeCanvasBaseUrl(bad), CanvasError, bad);
  }
});

test("weighted course maps groups, drops and grades", () => {
  const data = mapCanvasCourse({ id: 77, name: "BIO 101", apply_assignment_group_weights: true }, groups);
  assert.equal(data.weighted, true);
  assert.deepEqual(data.categories, [
    { externalId: "10", name: "Exams", weight: 60, dropLowest: 0 },
    { externalId: "11", name: "Quizzes", weight: 40, dropLowest: 1 },
  ]);
  assert.equal(data.assignments.length, 5);
  assert.equal(data.skipped, 4);
  assert.equal(data.assignments.find((a) => a.externalId === "1")?.pointsEarned, 80);
  assert.equal(data.assignments.find((a) => a.externalId === "5")?.pointsEarned, null);
});

test("total-points course derives weights from point shares", () => {
  const data = mapCanvasCourse({ id: 77, name: "BIO 101", apply_assignment_group_weights: false }, groups);
  assert.equal(data.weighted, false);
  // Exams 200 pts, Quizzes 30 pts of 230.
  assert.deepEqual(data.categories.map((c) => c.weight), [86.96, 13.04]);
});

test("imported course produces a sensible grade", () => {
  const data = mapCanvasCourse({ id: 77, name: "BIO 101", apply_assignment_group_weights: true }, groups);
  const course = mergeCanvasCourse(null, data, "https://school.instructure.com", NOW, newId);
  assert.equal(course.source?.courseId, "77");
  assert.equal(course.assignments.filter((a) => a.status === "completed").length, 3);
  const req = calculateTargetRequirements(course);
  // Exams 80, Quizzes 90 after dropping the 5/10 → (60×80 + 40×90)/100
  assert.ok(Math.abs((req.currentGrade as number) - 84) < 1e-9);
});

test("re-sync keeps user settings, manual work and locally logged grades", () => {
  const data = mapCanvasCourse({ id: 77, name: "BIO 101", apply_assignment_group_weights: true }, groups);
  const first = mergeCanvasCourse(null, data, "https://school.instructure.com", NOW, newId);
  const finalId = first.assignments.find((a) => a.externalId === "2")!.id;
  const edited = {
    ...first,
    name: "Biology",
    targetGrade: 95,
    difficulty: 4,
    assignments: [
      ...first.assignments.map((a) =>
        a.externalId === "2" ? { ...a, status: "completed" as const, pointsEarned: 91 } : a,
      ),
      { id: "manual", categoryId: first.categories[0].id, title: "Extra credit", dueDate: null,
        pointsEarned: null, pointsPossible: 5, status: "upcoming" as const },
    ],
  };
  const again = mergeCanvasCourse(edited, data, "https://school.instructure.com", NOW, newId);
  assert.equal(again.id, first.id);
  assert.deepEqual([again.name, again.targetGrade, again.difficulty], ["Biology", 95, 4]);
  const final = again.assignments.find((a) => a.externalId === "2")!;
  assert.deepEqual([final.id, final.status, final.pointsEarned], [finalId, "completed", 91]);
  assert.ok(again.assignments.some((a) => a.id === "manual"));

  // Turned in and checked off, but not graded yet: a sync leaves the check alone.
  const handedIn = { ...first, assignments: first.assignments.map((a) => (a.externalId === "2" ? { ...a, status: "completed" as const, steps: [{ id: "s", title: "Outline", date: null, done: true }] } : a)) };
  const kept = mergeCanvasCourse(handedIn, data, "https://school.instructure.com", NOW, newId).assignments.find((a) => a.externalId === "2")!;
  assert.deepEqual([kept.status, kept.pointsEarned, kept.steps?.length], ["completed", null, 1]);

  // Once Canvas posts a grade, Canvas wins.
  const posted = structuredClone(groups);
  posted[0].assignments![1].submission = { score: 70, workflow_state: "graded" };
  const synced = mergeCanvasCourse(
    again, mapCanvasCourse({ id: 77, name: "BIO 101", apply_assignment_group_weights: true }, posted),
    "https://school.instructure.com", NOW, newId,
  );
  assert.equal(synced.assignments.find((a) => a.externalId === "2")!.pointsEarned, 70);
});

test("mapCanvasCourses filters restricted entries", () => {
  assert.deepEqual(
    mapCanvasCourses([
      { id: 1, name: "Chem", course_code: "CHEM-241", term: { name: "Fall 2026" } },
      { id: 2, access_restricted_by_date: true },
    ]),
    [{ id: "1", name: "Chem", code: "CHEM-241", term: "Fall 2026" }],
  );
});

test("canvasGetAll paginates, sends the token only to the named host, maps errors", async () => {
  const seen: string[] = [];
  const pages: Record<string, { body: unknown; link?: string }> = {
    "https://s.edu/api/v1/x": { body: [1, 2], link: '<https://s.edu/api/v1/x?page=2>; rel="next"' },
    "https://s.edu/api/v1/x?page=2": { body: [3], link: '<https://evil.example/steal>; rel="next"' },
  };
  const fake = (async (url: string, init?: RequestInit) => {
    seen.push(url);
    assert.equal((init?.headers as Record<string, string>).Authorization, "Bearer tok");
    const page = pages[url];
    return new Response(JSON.stringify(page.body), {
      status: 200, headers: page.link ? { link: page.link } : {},
    });
  }) as unknown as typeof fetch;
  assert.deepEqual(await canvasGetAll("https://s.edu", "/api/v1/x", "tok", fake), [1, 2, 3]);
  assert.deepEqual(seen, ["https://s.edu/api/v1/x", "https://s.edu/api/v1/x?page=2"]);

  const unauthorized = (async () => new Response("{}", { status: 401 })) as unknown as typeof fetch;
  await assert.rejects(canvasGetAll("https://s.edu", "/api/v1/x", "bad", unauthorized), /rejected/);
  const html = (async () => new Response("<html>", { status: 200 })) as unknown as typeof fetch;
  await assert.rejects(canvasGetAll("https://s.edu", "/api/v1/x", "t", html), /Canvas site/);
});

test("summarizeCanvasChanges reports newly posted assignments and grades", () => {
  const data = mapCanvasCourse({ id: 7, name: "Bio" }, groups);
  const first = mergeCanvasCourse(null, data, "https://school.instructure.com", NOW, newId);
  assert.deepEqual(summarizeCanvasChanges(null, first), { newAssignments: [], newGrades: [] });
  assert.deepEqual(summarizeCanvasChanges(first, first), { newAssignments: [], newGrades: [] });

  // Canvas posts a new quiz and grades the final.
  const later = structuredClone(groups);
  later[0].assignments!.push({ id: 99, name: "Pop Quiz", points_possible: 10, due_at: "2026-12-01T16:00:00Z",
    submission: { score: null, workflow_state: "unsubmitted" } });
  later[0].assignments![1].submission = { score: 91, workflow_state: "graded" };
  const second = mergeCanvasCourse(first, mapCanvasCourse({ id: 7, name: "Bio" }, later),
    "https://school.instructure.com", NOW, newId);
  assert.deepEqual(summarizeCanvasChanges(first, second), { newAssignments: ["Pop Quiz"], newGrades: ["Final"] });
});

test("Canvas: how work is handed in, turned in, missing, and the missing-work policy grade", () => {
  const data = mapCanvasCourse({ id: 9, name: "Bio" }, [{
    id: 1, name: "Labs", group_weight: 100, rules: {},
    assignments: [
      { id: 1, name: "Online quiz", points_possible: 10, submission_types: ["online_quiz"], submission: { score: null, workflow_state: "unsubmitted", missing: true } },
      { id: 2, name: "Uploaded essay", points_possible: 10, submission_types: ["online_upload"], submission: { score: null, workflow_state: "submitted", submitted_at: "2026-12-01T10:00:00Z" } },
      { id: 3, name: "In-class lab", points_possible: 10, submission_types: ["none"], submission: { score: 0, workflow_state: "graded", missing: true } },
      { id: 4, name: "Paper worksheet", points_possible: 10, submission_types: ["on_paper"], submission: { score: 8, workflow_state: "graded" } },
    ],
  }]);
  const by = Object.fromEntries(data.assignments.map((a) => [a.title, a]));
  assert.equal(by["Online quiz"].submit, "online");
  assert.equal(by["Online quiz"].canvasMissing, true);
  assert.equal(by["Uploaded essay"].submitted, true);
  assert.equal(by["In-class lab"].submit, "none");
  assert.equal(by["In-class lab"].autoGrade, true);
  assert.equal(by["Paper worksheet"].submit, "paper");
  assert.equal(by["Paper worksheet"].autoGrade, undefined);

  // Your answer survives a re-sync, until Canvas posts a real grade.
  const first = mergeCanvasCourse(null, data, "https://school.instructure.com", NOW, newId);
  const answered = { ...first, assignments: first.assignments.map((a) => (a.title === "In-class lab" ? { ...a, missing: "no" as const } : a)) };
  const again = mergeCanvasCourse(answered, data, "https://school.instructure.com", NOW, newId);
  assert.equal(again.assignments.find((a) => a.title === "In-class lab")!.missing, "no");
  const regraded = structuredClone(data);
  const lab = regraded.assignments.find((a) => a.title === "In-class lab")!;
  lab.pointsEarned = 9;
  delete lab.autoGrade;
  delete lab.canvasMissing;
  const later = mergeCanvasCourse(again, regraded, "https://school.instructure.com", NOW, newId);
  assert.equal(later.assignments.find((a) => a.title === "In-class lab")!.missing, undefined, "a real grade replaces the answer");
});
