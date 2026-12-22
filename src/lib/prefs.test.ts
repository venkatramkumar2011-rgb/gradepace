import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanCutoffs, inQuietHours, letterAndPoints, roundGrade, sanitizePrefs, studyWindow } from "./prefs.ts";
import { DEFAULT_SETTINGS, type Settings } from "./types.ts";

const s = (patch: Partial<Settings> = {}): Settings => ({ ...DEFAULT_SETTINGS, ...patch });

test("the default scale matches the usual 4.0 table", () => {
  const table: [number, string, number][] = [
    [100, "A", 4], [93, "A", 4], [92.9, "A-", 3.7], [90, "A-", 3.7], [89.9, "B+", 3.3], [87, "B+", 3.3],
    [86, "B", 3], [83, "B", 3], [82, "B-", 2.7], [80, "B-", 2.7], [77, "C+", 2.3], [73, "C", 2],
    [70, "C-", 1.7], [67, "D+", 1.3], [63, "D", 1], [60, "D-", 0.7], [59.9, "F", 0], [0, "F", 0],
  ];
  for (const [pct, letter, points] of table) assert.deepEqual(letterAndPoints(pct, s()), { letter, points }, `${pct}%`);
});

test("a 7-point scale moves every letter", () => {
  const seven = s({ letterCutoffs: { A: 93, B: 85, C: 77, D: 70 } });
  assert.equal(letterAndPoints(92, seven).letter, "B+");
  assert.equal(letterAndPoints(93, seven).letter, "A-");
  assert.equal(letterAndPoints(84, seven).letter, "C+");
  assert.equal(letterAndPoints(69, seven).letter, "F");
});

test("rounding decides the letter at the edge", () => {
  assert.equal(letterAndPoints(89.5, s()).letter, "B+");
  assert.equal(letterAndPoints(89.5, s({ rounding: "whole" })).letter, "A-");
  assert.equal(letterAndPoints(89.95, s({ rounding: "tenth" })).letter, "A-");
  assert.equal(letterAndPoints(89.94, s({ rounding: "tenth" })).letter, "B+");
  assert.equal(roundGrade(89.45, "whole"), 89);
});

test("plus and minus can be left off letters or GPA", () => {
  assert.deepEqual(letterAndPoints(91, s({ plusMinusGpa: false })), { letter: "A-", points: 4 });
  assert.deepEqual(letterAndPoints(88, s({ plusMinus: false })), { letter: "B", points: 3 });
});

test("GPA out of 5 or 100", () => {
  assert.equal(letterAndPoints(95, s({ gpaScale: 5 })).points, 5);
  assert.equal(letterAndPoints(50, s({ gpaScale: 5 })).points, 0);
  assert.equal(letterAndPoints(91.26, s({ gpaScale: 100 })).points, 91.26);
});

test("bad cutoffs fall back to the default", () => {
  assert.deepEqual(cleanCutoffs({ A: 80, B: 85 }), { A: 90, B: 80, C: 70, D: 60 });
  assert.deepEqual(cleanCutoffs({ A: 95 }), { A: 95, B: 80, C: 70, D: 60 });
});

test("quiet hours can run past midnight", () => {
  const q = { quietStart: "22:00", quietEnd: "07:00" };
  assert.equal(inQuietHours(23 * 60, q), true);
  assert.equal(inQuietHours(6 * 60, q), true);
  assert.equal(inQuietHours(12 * 60, q), false);
  assert.equal(inQuietHours(12 * 60, {}), false);
  assert.equal(inQuietHours(13 * 60, { quietStart: "12:00", quietEnd: "14:00" }), true);
});

test("study starts after school on school days only", () => {
  const set = s({ earliestStudy: "14:00", schoolEnd: "15:10" });
  assert.equal(studyWindow(2, set).start, 15 * 60 + 40);
  assert.equal(studyWindow(6, set).start, 14 * 60);
  assert.equal(studyWindow(2, s()).start, 16 * 60);
});

test("saved settings are checked one by one and junk is dropped", () => {
  const clean = sanitizePrefs({
    letterCutoffs: { A: 93, B: 85, C: 77, D: 70 }, rounding: "whole", gpaScale: 5, gradeDecimals: 2, gradeDisplay: "letter",
    missingAsZero: true, defaultTarget: 88, defaultCategories: [{ name: " Tests ", weight: 60 }, { name: "", weight: 5 }, { name: "HW", weight: 400 }],
    termEnd: "2027-01-22", schoolEnd: "15:10", schoolDays: [1, 2, 3, 4, 9, 2], noStudyDays: [6],
    maxStudyPerDay: 120, blockMinutes: 45, breakMinutes: 10, prepDays: 4, prepMinutes: 40,
    reminderTiming: "morning", quietStart: "22:00", quietEnd: "07:00", focusNudge: false,
    weekStartsOn: 0, calendarView: "week", clock: "24", showClassTimes: false,
    reduceMotion: true, hideTips: true, hideGrades: true, homeCards: [{ id: "coming", on: false }, { id: "hack", on: true }],
    gpaScaleExtra: "x", clockBad: "25:00",
  });
  assert.deepEqual(clean.defaultCategories, [{ name: "Tests", weight: 60 }]);
  assert.deepEqual(clean.schoolDays, [1, 2, 3, 4]);
  assert.equal(clean.calendarView, "rays", "the week view is the rays now");
  assert.equal(clean.gpaScale, 5);
  assert.equal(clean.clock, "24");
  assert.equal(Object.keys(clean).length, 28);
  assert.deepEqual(sanitizePrefs({ rounding: "always", gpaScale: 6, quietStart: "25:00", prepDays: 30, letterCutoffs: { A: 50, B: 60 } }), {});
});

test("your name is tidied up, and skipping the question is remembered", () => {
  assert.equal(sanitizePrefs({ name: "  Maya   Lee " }).name, "Maya Lee");
  assert.equal(sanitizePrefs({ name: "" }).name, "");
  assert.equal("name" in sanitizePrefs({ name: 7 }), false);
  assert.equal(sanitizePrefs({ name: "x".repeat(90) }).name!.length, 24);
});
