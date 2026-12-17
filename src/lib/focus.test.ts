import assert from "node:assert/strict";
import { test } from "node:test";
import {
  STRICTNESS, endRule, focusedMinutes, parseFocusState, remainingMs, streakDays, type FocusSession,
} from "./focus.ts";

const at = (d: string) => new Date(d).getTime();
const session = (start: string, minutes: number, completed = true): FocusSession => ({
  id: start,
  startedAt: at(start),
  plannedMin: minutes,
  endedAt: at(start) + minutes * 60_000,
  completed,
  strictness: "firm",
  blocked: ["tiktok"],
  courseId: null,
});

test("each strictness level ends differently", () => {
  assert.deepEqual(endRule("gentle"), { kind: "tap" });
  assert.deepEqual(endRule("firm"), { kind: "hold", ms: 3000 });
  assert.deepEqual(endRule("locked"), { kind: "locked", emergencyHoldMs: 10_000 });
  assert.equal(STRICTNESS.length, 3);
});

test("time left counts down and never goes negative", () => {
  const s = { ...session("2026-12-16T10:00:00", 25), endedAt: null };
  assert.equal(remainingMs(s, at("2026-12-16T10:05:00")), 20 * 60_000);
  assert.equal(remainingMs(s, at("2026-12-16T11:00:00")), 0);
});

test("focused minutes for a day only count that day", () => {
  const list = [
    session("2026-12-16T09:00:00", 25),
    session("2026-12-16T13:00:00", 50, false),
    session("2026-12-15T09:00:00", 45),
  ];
  assert.equal(focusedMinutes(list, new Date("2026-12-16T20:00:00")), 75);
});

test("a streak counts back from today, or from yesterday if today has nothing yet", () => {
  const list = [
    session("2026-12-13T09:00:00", 25),
    session("2026-12-14T09:00:00", 25),
    session("2026-12-15T09:00:00", 25),
  ];
  assert.equal(streakDays(list, new Date("2026-12-16T08:00:00")), 3);
  assert.equal(streakDays([...list, session("2026-12-16T07:00:00", 25)], new Date("2026-12-16T08:00:00")), 4);
  assert.equal(streakDays(list, new Date("2026-12-18T08:00:00")), 0);
});

test("a broken (unfinished) session does not keep a streak alive", () => {
  const list = [session("2026-12-15T09:00:00", 25, false)];
  assert.equal(streakDays(list, new Date("2026-12-16T08:00:00")), 0);
});

test("saved state survives junk", () => {
  assert.equal(parseFocusState("nope").sessions.length, 0);
  const good = parseFocusState(JSON.stringify({ sessions: [session("2026-12-16T09:00:00", 25)], strictness: "locked" }));
  assert.equal(good.sessions.length, 1);
  assert.equal(good.strictness, "locked");
  assert.equal(parseFocusState(JSON.stringify({ strictness: "evil" })).strictness, "firm");
});
