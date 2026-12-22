import assert from "node:assert/strict";
import { test } from "node:test";
import { dayPart, greeting } from "./greeting.ts";

const at = (day: number, h: number) => new Date(2027, 0, day, h, 15);

test("the greeting suits the time of day", () => {
  assert.deepEqual([4, 5, 11, 12, 16, 17, 21, 22, 0].map((h) => dayPart(at(5, h))),
    ["night", "morning", "morning", "afternoon", "afternoon", "evening", "evening", "night", "night"]);
});

test("it uses your name every time, and reads fine without one", () => {
  for (let day = 1; day <= 31; day++)
    for (let h = 0; h < 24; h++) {
      const named = greeting(at(day, h), " Maya ");
      assert.match(named, /\bMaya\b/);
      const plain = greeting(at(day, h));
      assert.ok(plain.length > 4 && !/[@]|,$| ,/.test(plain), plain);
    }
});

test("it stays put within a part of the day and varies between days", () => {
  assert.equal(greeting(at(5, 7), "Maya"), greeting(at(5, 11), "Maya"));
  const seen = new Set(Array.from({ length: 28 }, (_, i) => greeting(at(i + 1, 8), "Maya")));
  assert.ok(seen.size >= 5, [...seen].join("; "));
});

test("finals week always cheers you on, except late at night", () => {
  assert.equal(greeting(at(6, 9), "Maya", { finals: true }), "You've got this, Maya");
  assert.notEqual(greeting(at(6, 23), "Maya", { finals: true }), "You've got this, Maya");
});

test("nothing it says is about grades", () => {
  for (let day = 1; day <= 31; day++)
    for (const h of [8, 14, 19, 23]) assert.doesNotMatch(greeting(at(day, h), "Maya"), /grade|behind|point|%|finish/i);
});
