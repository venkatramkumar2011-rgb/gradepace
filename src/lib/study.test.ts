import assert from "node:assert/strict";
import { test } from "node:test";
import {
  MAX_SESSION_MINUTES, finishTimer, formatElapsed, formatHours, sanitizeStudy, sessionsThisWeek,
  startOfWeek, studiedMinutesThisWeek,
} from "./study.ts";
import type { StudySession } from "./types.ts";

const s = (id: string, courseId: string, startedAt: Date, minutes: number): StudySession => ({
  id, courseId, startedAt: startedAt.toISOString(), minutes,
});

test("the week starts on Monday at midnight, local time", () => {
  // Wednesday 16 Dec 2026, 15:30
  assert.deepEqual(startOfWeek(new Date(2026, 11, 16, 15, 30)), new Date(2026, 11, 14));
  // Sunday belongs to the week that started the Monday before
  assert.deepEqual(startOfWeek(new Date(2026, 11, 20, 23, 59)), new Date(2026, 11, 14));
  // Monday itself
  assert.deepEqual(startOfWeek(new Date(2026, 11, 14, 0, 0)), new Date(2026, 11, 14));
});

test("adds up this week's minutes per class and ignores last week", () => {
  const now = new Date(2026, 11, 16, 12);
  const sessions = [
    s("1", "math", new Date(2026, 11, 14, 9), 30),
    s("2", "math", new Date(2026, 11, 15, 20), 45),
    s("3", "bio", new Date(2026, 11, 16, 8), 60),
    s("4", "math", new Date(2026, 11, 13, 22), 90), // last Sunday
  ];
  const got = studiedMinutesThisWeek(sessions, now);
  assert.equal(got.get("math"), 75);
  assert.equal(got.get("bio"), 60);
  assert.deepEqual(sessionsThisWeek(sessions, now).map((x) => x.id), ["3", "2", "1"]);
});

test("stopping a timer rounds to whole minutes and drops anything under a minute", () => {
  const timer = { courseId: "math", startedAt: new Date(2026, 11, 16, 10, 0, 0).toISOString() };
  assert.equal(finishTimer(timer, new Date(2026, 11, 16, 10, 0, 40)), null);
  assert.equal(finishTimer(timer, new Date(2026, 11, 16, 10, 25, 31)), 26);
});

test("a timer left running all night is capped", () => {
  const timer = { courseId: "math", startedAt: new Date(2026, 11, 15, 20).toISOString() };
  assert.equal(finishTimer(timer, new Date(2026, 11, 16, 20)), MAX_SESSION_MINUTES);
});

test("formats elapsed time and hours", () => {
  assert.equal(formatElapsed(65_000), "1:05");
  assert.equal(formatElapsed(3_725_000), "1:02:05");
  assert.equal(formatElapsed(-5), "0:00");
  assert.equal(formatHours(90), "1.5");
  assert.equal(formatHours(60), "1");
  assert.equal(formatHours(20), "0.3");
  assert.equal(formatHours(0), "0");
});

test("cleans saved sessions: drops unknown classes and bad values, keeps good ones", () => {
  const courseIds = new Set(["math"]);
  const good = s("a", "math", new Date(2026, 11, 14, 9), 30);
  const out = sanitizeStudy(
    {
      sessions: [
        good,
        { ...good, id: "b", courseId: "gone" },
        { ...good, id: "c", minutes: -4 },
        { ...good, id: "d", startedAt: "yesterday" },
        { ...good, id: "e", minutes: 5000 },
        "junk",
      ],
      timer: { courseId: "math", startedAt: good.startedAt },
    },
    courseIds,
  );
  assert.deepEqual(out.sessions, [good, { ...good, id: "e", minutes: MAX_SESSION_MINUTES }]);
  assert.deepEqual(out.timer, { courseId: "math", startedAt: good.startedAt });
});

test("leaves the fields out when there's nothing to keep", () => {
  assert.deepEqual(sanitizeStudy({}, new Set()), {});
  assert.deepEqual(sanitizeStudy({ timer: { courseId: "gone", startedAt: new Date().toISOString() } }, new Set(["math"])), {});
});
