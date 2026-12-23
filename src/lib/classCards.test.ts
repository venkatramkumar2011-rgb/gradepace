import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { cardAlt, cardSignature, shownGrade, type ClassCardData } from "./classCards.ts";
import { setActivePrefs } from "./prefs.ts";
import { DEFAULT_SETTINGS } from "./types.ts";

const card = (currentGrade: number | null, targetGrade = 90): ClassCardData => ({
  id: "a", name: "Biology", hue: 10,
  req: { status: "ON_TRACK", currentGrade, targetGrade, requiredAverage: 91.2, maxAchievable: 99, minAchievable: 40, remainingWeight: 0.4 } as ClassCardData["req"],
});
afterEach(() => setActivePrefs(DEFAULT_SETTINGS));

test("a card shows the grade the way you asked for it", () => {
  assert.equal(shownGrade(88.123), "88.1%");
  assert.equal(shownGrade(null), "No grades yet");
  setActivePrefs({ ...DEFAULT_SETTINGS, gradeDisplay: "letter" });
  assert.equal(shownGrade(88.123), "B+");
  assert.match(cardAlt(card(88.123)), /Now B\+/);
});

test("hidden grades never show on a card, and don't give themselves away by redrawing it", () => {
  setActivePrefs({ ...DEFAULT_SETTINGS, hideGrades: true, gradeDisplay: "letter" });
  assert.equal(shownGrade(88.1), "••%");
  assert.equal(cardSignature([card(88.1)]), cardSignature([card(42)]));
});

test("a card is only drawn again when something on it changes", () => {
  assert.equal(cardSignature([card(91.01)]), cardSignature([card(91.02)]));
  assert.notEqual(cardSignature([card(91)]), cardSignature([card(84)]));
  const percent = cardSignature([card(91)]);
  setActivePrefs({ ...DEFAULT_SETTINGS, gradeDisplay: "letter" });
  assert.notEqual(cardSignature([card(91)]), percent);
});
