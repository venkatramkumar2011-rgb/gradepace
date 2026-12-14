import assert from "node:assert/strict";
import { test } from "node:test";
import { parseBackup, serializeBackup, backupFileName } from "./backup.ts";
import { createSeedState } from "./seed.ts";

test("a backup round-trips exactly", () => {
  const state = createSeedState(new Date(2026, 10, 21));
  assert.deepEqual(parseBackup(serializeBackup(state)), state);
});

test("rejects files that aren't backups", () => {
  assert.throws(() => parseBackup("hello"), /isn't a GradePace backup/);
  assert.throws(() => parseBackup('{"version":2,"courses":[]}'), /isn't a GradePace backup/);
});

test("drops assignments pointing at missing categories and fixes bad values", () => {
  const r = parseBackup(JSON.stringify({
    version: 1, weeklyStudyBudget: "x",
    courses: [{ id: "c", name: "", difficulty: 9, categories: [{ id: "g", name: "Tests", weight: -5 }],
      assignments: [
        { id: "a", categoryId: "g", title: "T1", pointsEarned: 8, pointsPossible: 10, dueDate: "nope" },
        { id: "b", categoryId: "zzz", title: "Lost", pointsPossible: 10 },
      ] }],
  }));
  assert.equal(r.weeklyStudyBudget, 15);
  const c = r.courses[0];
  assert.deepEqual([c.name, c.difficulty, c.categories[0].weight], ["Untitled course", 5, 0]);
  assert.equal(c.assignments.length, 1);
  assert.deepEqual([c.assignments[0].status, c.assignments[0].dueDate], ["completed", null]);
});

test("file name uses the local date", () => {
  assert.equal(backupFileName(new Date(2026, 0, 5)), "gradepace-backup-2026-01-05.json");
});
