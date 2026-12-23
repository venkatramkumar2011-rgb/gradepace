import assert from "node:assert/strict";
import { test } from "node:test";
import { clipName, fitNames, wrapName } from "./fitText.ts";

// Every letter half as wide as the type is tall.
const measure = (s: string, size: number) => s.length * size * 0.5;
const at10 = (s: string) => measure(s, 10);

test("a name stays on one line when it fits, and splits evenly when it doesn't", () => {
  assert.deepEqual(wrapName("Spanish III", 60, 2, at10), ["Spanish III"]);
  assert.deepEqual(wrapName("AP World History", 60, 2, at10), ["AP World", "History"]);
  assert.deepEqual(wrapName("AP Computer Science", 60, 2, at10), ["AP Computer", "Science"]);
  // Two even lines, not a full one and a leftover.
  assert.deepEqual(wrapName("Honors English Lit Comp", 75, 2, at10), ["Honors English", "Lit Comp"]);
});

test("a word is never broken: too long means it doesn't fit", () => {
  assert.equal(wrapName("Microeconomics", 50, 3, at10), null);
  assert.equal(wrapName("AP Computer Science Honors Seminar", 60, 2, at10), null);
  assert.deepEqual(wrapName("", 50, 2, at10), [""]);
});

test("a row of names shares the biggest size that fits them all", () => {
  const names = ["AP World History", "Honors Chemistry", "English 10"];
  assert.equal(fitNames(names, 100, [15, 12, 10], 2, measure)?.size, 15);
  assert.equal(fitNames(names, 56, [15, 12, 10], 2, measure)?.size, 12);
  assert.equal(fitNames(names, 40, [15, 12, 10], 2, measure), null);
});

test("the last resort keeps what it can and says there's more", () => {
  const [first, second, ...more] = clipName("AP Computer Science Honors Seminar", 60, 2, at10);
  assert.equal(first, "AP Computer");
  assert.ok(second.startsWith("Science") && second.endsWith("…"), second);
  assert.equal(more.length, 0);
  assert.deepEqual(clipName("Microeconomics", 40, 2, at10), ["Microec…"]);
  assert.deepEqual(clipName("Art", 40, 2, at10), ["Art"]);
});
