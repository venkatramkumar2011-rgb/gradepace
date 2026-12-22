import assert from "node:assert/strict";
import test from "node:test";
import { calculateTargetRequirements } from "./gradeEngine.ts";
import { widgetSnapshot } from "./homeWidget.ts";
import { setActivePrefs } from "./prefs.ts";
import { createTestState } from "./testState.ts";
import { DEFAULT_SETTINGS, type Course } from "./types.ts";

const now = new Date(2026, 11, 22, 15);
const seed = createTestState(now).courses;
const plain = DEFAULT_SETTINGS;
const snap = (courses: Course[]) =>
  widgetSnapshot(courses, new Map(courses.map((c) => [c.id, calculateTargetRequirements(c)])), now);

test("what's due next comes first, with its class's needed grade", () => {
  const { due, sample } = snap(seed);
  assert.equal(sample, true);
  assert.ok(due.length > 3 && due.length <= 12);
  assert.deepEqual(due.map((d) => d.date), due.map((d) => d.date).toSorted());
  const orgo = due.find((d) => d.course === "Organic Chemistry")!;
  assert.equal(orgo.need, "91.3%");
  assert.equal(orgo.label, "needed on what's left");
  assert.equal(orgo.short, "Need 91.3%");
  assert.equal(orgo.tone, "warn");
  assert.equal(orgo.tag, "needed");
});

test("the picture shows the grade so far and how close the goal is", () => {
  const { due } = snap(seed);
  const [orgo, psych] = ["Organic Chemistry", "Intro to Psychology"].map((n) => due.find((d) => d.course === n)!);
  assert.ok(orgo.lit > 0.8 && orgo.lit < 1, `${orgo.lit}`);
  assert.ok(orgo.bloom < 1, "behind the goal, the flowers haven't met");
  assert.equal(psych.bloom, 1);
});

test("past-due and undated work stays off the widget", () => {
  const [c] = structuredClone(seed);
  c.id = "mine";
  const open = c.assignments.filter((a) => a.status === "upcoming");
  open[0].dueDate = "2026-12-21";
  open[1].dueDate = null;
  open[2].dueDate = "2026-12-22";
  const { due, sample } = snap([c]);
  assert.equal(sample, false);
  assert.equal(due[0].title, open[2].title);
  assert.ok(!due.some((d) => d.title === open[0].title || d.title === open[1].title));
});

test("hidden grades stay hidden on the Home Screen", () => {
  setActivePrefs({ ...plain, hideGrades: true });
  try {
    for (const d of snap(seed).due) {
      assert.ok(!/\d%/.test(d.need + d.short), d.short);
      assert.deepEqual([d.lit, d.bloom], [0, 0.8]);
    }
  } finally {
    setActivePrefs(plain);
  }
});

test("no classes, nothing due", () => {
  assert.deepEqual(snap([]), { due: [], sample: false });
});
