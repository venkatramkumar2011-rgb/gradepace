import assert from "node:assert/strict";
import test from "node:test";
import { blockPlan, otherApps } from "./appBlock.ts";
import type { FocusSession } from "./focus.ts";

const session = (over: Partial<FocusSession> = {}): FocusSession => ({
  id: "s", startedAt: 1_000_000, plannedMin: 45, endedAt: null, completed: false,
  strictness: "firm", blocked: ["tiktok", "games", "app:com.supercell.clashroyale", "someday"], courseId: null, ...over,
});

test("a session becomes package names, an end time and the games switch", () => {
  const plan = blockPlan(session());
  assert.equal(plan.endsAt, 1_000_000 + 45 * 60_000);
  assert.deepEqual(plan.packages, ["com.zhiliaoapp.musically", "com.ss.android.ugc.trill", "com.supercell.clashroyale"]);
  assert.equal(plan.games, true);
  assert.deepEqual(plan.breaks, []);
});

test("Pomodoro breaks open the apps, with none after the last round", () => {
  const plan = blockPlan(session({ startedAt: 0, plannedMin: 85, pomodoro: { rounds: 3, work: 25, rest: 5 } }));
  const min = 60_000;
  assert.deepEqual(plan.breaks, [[25 * min, 30 * min], [55 * min, 60 * min]]);
});

test("the phone's list leaves out apps that already have a button", () => {
  const apps = [{ id: "com.z", label: "Zed" }, { id: "com.discord", label: "Discord" }, { id: "com.a", label: "Alpha" }];
  assert.deepEqual(otherApps(apps).map((a) => a.label), ["Alpha", "Zed"]);
});
