import assert from "node:assert/strict";
import { test } from "node:test";
import { Slosh } from "../components/scene/water.ts";

test("a push sends the water up the beach, and it settles again", () => {
  const s = new Slosh();
  assert.equal(s.moving, false);
  s.push(26);
  let high = 0;
  for (let i = 0; i < 60; i++) {
    s.step(1 / 60);
    high = Math.max(high, s.up);
  }
  assert.ok(high > 2 && high < 12, String(high));
  for (let i = 0; i < 600; i++) s.step(1 / 60);
  assert.ok(Math.abs(s.up) < 0.1);
  assert.equal(s.moving, false);
});

test("slow frames and hard scrolling can't throw it off the screen", () => {
  const s = new Slosh();
  for (let i = 0; i < 200; i++) {
    s.push(i % 2 ? 26 : 25);
    s.flow(i % 3 ? 9000 : -9000);
    s.step(0.4);
    assert.ok(Math.abs(s.up) < 40 && Number.isFinite(s.up), String(s.up));
  }
});

test("the water goes with the page at once, and is calm again soon after it stops", () => {
  const s = new Slosh();
  const at: number[] = [];
  for (let i = 0; i < 150; i++) {
    if (i < 18) s.flow(1000); // a third of a second of swiping
    s.step(1 / 60);
    at.push(s.up);
  }
  const top = Math.max(...at);
  assert.ok(top > 8 && top < 20, String(top));
  // Halfway there in a tenth of a second, and at its highest while the finger is still moving.
  assert.ok(at[5] > top / 2, String(at[5]));
  assert.ok(at.indexOf(top) < 20, String(at.indexOf(top)));
  // Swings back past level, then settles.
  assert.ok(Math.abs(at[60]) < top * 0.25, String(at[60]));
  assert.ok(Math.abs(at[149]) < 0.5, String(at[149]));
  // Swiping the other way pulls it the other way.
  s.flow(-1000);
  for (let i = 0; i < 6; i++) s.step(1 / 60);
  assert.ok(s.up < -2, String(s.up));
});

test("tilting leans it toward the low side", () => {
  const s = new Slosh();
  s.toLean = 10;
  for (let i = 0; i < 400; i++) s.step(1 / 60);
  assert.ok(Math.abs(s.lean - 10) < 0.1);
});
