import assert from "node:assert/strict";
import { test } from "node:test";
import { parseScore } from "./score.ts";

test("points, percent and fractions are all understood", () => {
  assert.deepEqual(parseScore("45", 50), { earned: 45 });
  assert.deepEqual(parseScore(" 90% ", 50), { earned: 45 });
  assert.deepEqual(parseScore("18/20", 10), { earned: 18, possible: 20 });
  assert.deepEqual(parseScore("18 out of 20", 10), { earned: 18, possible: 20 });
  assert.deepEqual(parseScore("8,5", 10), { earned: 8.5 });
  assert.deepEqual(parseScore(".5", 1), { earned: 0.5 });
  assert.deepEqual(parseScore("0", 10), { earned: 0 });
});

test("a plain number is percent when asked", () => {
  assert.deepEqual(parseScore("90", 20, true), { earned: 18 });
  assert.deepEqual(parseScore("18/20", 10, true), { earned: 18, possible: 20 });
});

test("anything else is not a grade", () => {
  for (const s of ["", "%", "abc", "-5", "5/0", "1e3", "A-", "18/"]) assert.equal(parseScore(s, 10), null, s);
});
