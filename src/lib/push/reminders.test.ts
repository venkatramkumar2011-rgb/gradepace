import assert from "node:assert/strict";
import { test } from "node:test";
import type { AppState, Assignment } from "../types.ts";
import { addDays, dueReminder, localParts } from "./reminders.ts";

const asg = (id: string, dueDate: string | null, earned: number | null = null): Assignment => ({
  id, categoryId: "c", title: id, dueDate, pointsEarned: earned, pointsPossible: 100,
  status: earned === null ? "upcoming" : "completed",
});
const state = (assignments: Assignment[], dueReminders?: boolean): AppState => ({
  version: 1, weeklyStudyBudget: 10,
  courses: [{
    id: "bio", name: "Biology", targetGrade: 90, difficulty: 3, createdAt: "",
    categories: [{ id: "c", name: "All", weight: 100, dropLowest: 0 }], assignments,
  }],
  ...(dueReminders === undefined ? {} : { settings: { dueReminders } }),
});
// 6 pm on Wed 16 Dec 2026 in Detroit = 23:00 UTC
const evening = new Date(Date.UTC(2026, 11, 16, 23));
const tz = "America/Detroit";

test("local date and hour follow the time zone", () => {
  assert.deepEqual(localParts(evening, tz), { date: "2026-12-16", hour: 18 });
  assert.deepEqual(localParts(evening, "UTC"), { date: "2026-12-16", hour: 23 });
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
});

test("reminds once about ungraded work due tomorrow", () => {
  const s = state([asg("Lab", "2026-12-17"), asg("Quiz", "2026-12-18"), asg("Done", "2026-12-17", 90)]);
  const first = dueReminder(s, evening, tz);
  assert.equal(first.payload?.title, "Due tomorrow: Lab");
  assert.match(first.payload!.body, /Biology/);
  assert.deepEqual(first.reminded, { "bio:Lab": "2026-12-17" });
  assert.equal(dueReminder(s, evening, tz, first.reminded).payload, null);
});

test("waits for the evening, respects the setting, and groups several", () => {
  const morning = new Date(Date.UTC(2026, 11, 16, 14)); // 9 am Detroit
  assert.equal(dueReminder(state([asg("Lab", "2026-12-17")]), morning, tz).payload, null);
  assert.equal(dueReminder(state([asg("Lab", "2026-12-17")], false), evening, tz).payload, null);
  const many = dueReminder(state([asg("A", "2026-12-17"), asg("B", "2026-12-17")]), evening, tz);
  assert.equal(many.payload?.title, "2 things due tomorrow");
});

test("forgets reminders for dates that have passed", () => {
  const r = dueReminder(state([]), evening, tz, { "bio:old": "2026-12-10", "bio:soon": "2026-12-17" });
  assert.deepEqual(r.reminded, { "bio:soon": "2026-12-17" });
});

test("reminder timing and quiet hours", () => {
  const work = [asg("Lab", "2026-12-16"), asg("Quiz", "2026-12-18")];
  const with_ = (settings: AppState["settings"]): AppState => ({ ...state(work), settings });
  const morning = new Date(Date.UTC(2026, 11, 16, 13)); // 8 am Detroit
  assert.equal(dueReminder(with_({ reminderTiming: "morning" }), morning, tz).payload?.title, "Due today: Lab");
  assert.equal(dueReminder(with_({ reminderTiming: "twoDays" }), evening, tz).payload?.title, "Due in 2 days: Quiz");
  assert.equal(dueReminder(with_({ reminderTiming: "twoDays", quietStart: "17:00", quietEnd: "07:00" }), evening, tz).payload, null);
});
