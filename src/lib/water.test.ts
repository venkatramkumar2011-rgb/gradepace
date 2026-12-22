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
    s.step(0.4);
    assert.ok(Math.abs(s.up) < 40 && Number.isFinite(s.up), String(s.up));
  }
});

test("tilting leans it toward the low side", () => {
  const s = new Slosh();
  s.toLean = 10;
  for (let i = 0; i < 400; i++) s.step(1 / 60);
  assert.ok(Math.abs(s.lean - 10) < 0.1);
});
