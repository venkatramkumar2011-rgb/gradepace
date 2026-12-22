import assert from "node:assert/strict";
import test from "node:test";
import { blockPlan, otherApps, pickedText, selfStarting, toBlock } from "./appBlock.ts";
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

test("a focus time that starts on its own blocks the same apps as a session", () => {
  const { packages, games } = blockPlan(session());
  assert.deepEqual(toBlock(session().blocked), { packages, games });
  assert.deepEqual(toBlock(["x", "app:com.twitter.android"]), { packages: ["com.twitter.android"], games: false });
});

test("only focus times that start on their own go to the phone, as minutes", () => {
  const base = { id: "a", days: [0, 1], start: "19:00", end: "21:30", on: true, auto: true };
  assert.deepEqual(selfStarting([
    base, { ...base, id: "off", on: false }, { ...base, id: "asks", auto: false },
    { ...base, id: "backwards", start: "22:00" }, { ...base, id: "never", days: [] },
  ]), [{ id: "a", days: [0, 1], start: 1140, end: 1290 }]);
});

test("what was picked on iPhone, in words", () => {
  const picked = (apps: number, categories: number, sites: number) => pickedText({ allowed: true, apps, categories, sites });
  assert.equal(picked(0, 0, 0), "Nothing picked yet");
  assert.equal(picked(1, 0, 0), "1 app");
  assert.equal(picked(12, 1, 0), "12 apps and 1 category");
  assert.equal(picked(2, 2, 1), "2 apps, 2 categories and 1 website");
});
