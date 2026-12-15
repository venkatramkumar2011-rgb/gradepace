import { test } from "node:test";
import assert from "node:assert/strict";
import { arcPath, gradeToAngle, labelAngles } from "./dial.ts";

test("labelAngles centres the selected label", () => {
  assert.deepEqual(labelAngles(1, 0), [0]);
  assert.deepEqual(labelAngles(3, 1), [-26, 0, 26]);
  assert.deepEqual(labelAngles(3, 0), [0, 26, 52]);
  assert.deepEqual(labelAngles(0, 0), []);
});

test("labelAngles keeps many labels on the arc", () => {
  const a = labelAngles(9, 0);
  assert.equal(a[0], 0);
  assert.ok(a[8] <= 80, `last label at ${a[8]}`);
  assert.ok(a.every((x, i) => i === 0 || x > a[i - 1]), "increasing");
});

test("gradeToAngle maps 0-100 onto the half circle", () => {
  assert.equal(gradeToAngle(50), 0);
  assert.equal(gradeToAngle(0), -90);
  assert.equal(gradeToAngle(100), 90);
  assert.equal(gradeToAngle(120), 90);
  assert.equal(gradeToAngle(-5), -90);
});

test("arcPath draws from the left end over the top", () => {
  const d = arcPath(0, 0, 10, -90, 90);
  assert.ok(d.startsWith("M -10 0"), d);
  assert.ok(/A 10 10 0 0 1 10 0$/.test(d), d);
});
