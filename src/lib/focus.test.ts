import assert from "node:assert/strict";
import { test } from "node:test";
import {
  STRICTNESS, endRule, focusedMinutes, parseFocusState, pomodoroFocusMinutes, pomodoroPhase, pomodoroTotalMin,
  remainingMs, streakDays, type FocusSession,
  DEFAULT_FOCUS, dueSchedule, nextScheduledStart, raysFor, scheduleWindow, skipKey, type FocusSchedule,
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

const pomo = { rounds: 4, work: 25, rest: 5 };
const min = (m: number) => m * 60_000;

test("a Pomodoro run is rounds of focus with breaks only between them", () => {
  assert.equal(pomodoroTotalMin(pomo), 4 * 25 + 3 * 5);
  assert.deepEqual(pomodoroPhase(pomo, min(10)), { phase: "focus", round: 1, phaseTotalMs: min(25), phaseLeftMs: min(15) });
  assert.deepEqual(pomodoroPhase(pomo, min(27)), { phase: "break", round: 1, phaseTotalMs: min(5), phaseLeftMs: min(3) });
  assert.equal(pomodoroPhase(pomo, min(31)).round, 2);
  const last = pomodoroPhase(pomo, min(114));
  assert.equal(last.phase, "focus");
  assert.equal(last.round, 4);
  assert.equal(last.phaseLeftMs, min(1));
});

test("only focus rounds count as study time", () => {
  assert.equal(pomodoroFocusMinutes(pomo, min(115)), 100);
  assert.equal(pomodoroFocusMinutes(pomo, min(28)), 25);
  assert.equal(pomodoroFocusMinutes(pomo, min(40)), 35);
  const s = { ...session("2026-12-16T10:00:00", 115), pomodoro: pomo };
  assert.equal(focusedMinutes([s], new Date("2026-12-16T12:00:00")), 100);
});

test("Pomodoro settings survive a reload and bad values fall back", () => {
  assert.equal(parseFocusState(JSON.stringify({ mode: "pomodoro", rounds: 3 })).rounds, 3);
  assert.equal(parseFocusState(JSON.stringify({ mode: "pomodoro", rounds: 3 })).mode, "pomodoro");
  assert.equal(parseFocusState(JSON.stringify({ mode: "weird", rounds: 99 })).rounds, 4);
  assert.equal(parseFocusState(null).mode, "block");
});

const nights: FocusSchedule = { id: "n", days: [0, 1, 2, 3, 4], start: "19:00", end: "21:00", on: true, auto: false };
// Dec 21 2026 is a Monday, Dec 25 a Friday.
const local = (s: string) => new Date(s).getTime();

test("a schedule runs only on its days and inside its hours", () => {
  const w = scheduleWindow(nights, new Date("2026-12-21T12:00"));
  assert.deepEqual(w, { startsAt: local("2026-12-21T19:00"), endsAt: local("2026-12-21T21:00") });
  assert.equal(scheduleWindow(nights, new Date("2026-12-25T19:30")), null);
  assert.equal(scheduleWindow({ ...nights, end: "18:00" }, new Date("2026-12-21T19:30")), null);
});

test("scheduled focus is offered once per night, for what's left of the window", () => {
  const state = { ...DEFAULT_FOCUS, schedules: [nights] };
  assert.equal(dueSchedule(state, local("2026-12-21T18:59")), null);
  const due = dueSchedule(state, local("2026-12-21T19:40"));
  assert.equal(due?.minutes, 80);
  assert.equal(dueSchedule(state, local("2026-12-21T20:57")), null, "under 5 minutes left");
  assert.equal(dueSchedule({ ...state, skipped: skipKey("n", local("2026-12-21T19:40")) }, local("2026-12-21T20:00")), null);
  const started = { ...state, sessions: [session("2026-12-21T19:05", 30)] };
  assert.equal(dueSchedule(started, local("2026-12-21T20:00")), null, "already focused in this window");
  assert.equal(dueSchedule({ ...state, schedules: [{ ...nights, on: false }] }, local("2026-12-21T19:40")), null);
});

test("next scheduled start skips days off", () => {
  assert.equal(nextScheduledStart([nights], local("2026-12-21T20:00")), local("2026-12-22T19:00"));
  assert.equal(nextScheduledStart([nights], local("2026-12-24T22:00")), local("2026-12-27T19:00"));
  assert.equal(nextScheduledStart([], local("2026-12-24T22:00")), null);
});

test("saved schedules are cleaned up", () => {
  const s = parseFocusState(JSON.stringify({ schedules: [
    { id: "a", days: [1, 1, 9, 3], start: "19:00", end: "21:00", auto: true },
    { id: "b", days: [1], start: "22:00", end: "21:00" },
    { nope: true },
  ] }));
  assert.deepEqual(s.schedules, [{ id: "a", days: [1, 3], start: "19:00", end: "21:00", on: true, auto: true }]);
});

test("a sun ray stands for a round amount of time, and there are never too few or too many", () => {
  assert.deepEqual(raysFor(5), { count: 20, each: "15 seconds" });
  assert.deepEqual(raysFor(45), { count: 45, each: "a minute" });
  assert.deepEqual(raysFor(90), { count: 45, each: "2 minutes" });
  assert.deepEqual(raysFor(240), { count: 48, each: "5 minutes" });
  for (let m = 1; m <= 240; m++) {
    const { count } = raysFor(m);
    assert.ok(count >= 4 && count <= 60, `${m} minutes gives ${count} rays`);
  }
});
