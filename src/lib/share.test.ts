import { test } from "node:test";
import assert from "node:assert/strict";
import { courseFromTemplate, courseToTemplate, inviteIn, newShareCode, normalizeCode, sanitizeTemplate } from "./share.ts";
import { checkIn, leave, roomView, sanitizeCheckIn, MAX_MEMBERS, MEMBER_TIMEOUT_MS } from "./rooms.ts";
import type { Course } from "./types.ts";

const course: Course = {
  id: "c", name: "AP Bio", targetGrade: 93, difficulty: 4, createdAt: "", level: "ap", notes: "private",
  teacher: { name: "Ms. Ortiz" },
  categories: [{ id: "t", name: "Tests", weight: 60, dropLowest: 0 }, { id: "l", name: "Labs", weight: 40, dropLowest: 1 }],
  assignments: [
    { id: "a", categoryId: "t", title: "Unit 1 test", dueDate: "2026-12-20", pointsEarned: 88, pointsPossible: 100, status: "completed" },
    { id: "b", categoryId: "l", title: "Lab 1", dueDate: null, pointsEarned: null, pointsPossible: 20, status: "upcoming" },
  ],
};

test("a template keeps the setup and drops grades and notes", () => {
  const t = sanitizeTemplate(JSON.parse(JSON.stringify(courseToTemplate(course))))!;
  assert.equal(t.name, "AP Bio");
  assert.equal(t.categories[1].dropLowest, 1);
  assert.equal(t.assignments[1].category, 1);
  assert.equal(JSON.stringify(t).includes("88"), false);
  assert.equal(JSON.stringify(t).includes("private"), false);
  let n = 0;
  const c = courseFromTemplate(t, () => `id${n++}`);
  assert.ok(c.assignments.every((a) => a.pointsEarned === null && a.status === "upcoming"));
  assert.equal(c.assignments[0].categoryId, c.categories[0].id);
  assert.equal(c.level, "ap");
  assert.equal(c.teacher?.name, "Ms. Ortiz");
});

test("bad templates are refused", () => {
  assert.equal(sanitizeTemplate({ name: "", categories: [], assignments: [] }), null);
  const t = sanitizeTemplate({ name: "X", categories: [{ name: "A", weight: 500 }], assignments: [{ title: "Bad", category: 5 }] })!;
  assert.equal(t.categories[0].weight, 100);
  assert.equal(t.assignments.length, 0);
});

test("codes are six unambiguous characters", () => {
  const c = newShareCode();
  assert.match(c, /^[A-HJKMNP-Z2-9]{6}$/);
  assert.equal(normalizeCode("ab-c 2de"), "ABC2DE");
  assert.equal(normalizeCode("abc"), null);
  assert.equal(normalizeCode("abc-23d"), "ABC23D");
  assert.equal(normalizeCode("ABC0DE"), null);
});

test("an invite link carries its room code", () => {
  assert.equal(inviteIn("#/focus?room=ABC234"), "ABC234");
  assert.equal(inviteIn("#/focus?x=1&room=abc-234"), "ABC234");
  assert.equal(inviteIn("#/focus?room=nope"), null);
  assert.equal(inviteIn("#/focus?room=%E0%A4%A"), null);
  assert.equal(inviteIn("#/focus"), null);
  assert.equal(inviteIn(""), null);
});

test("rooms: check in, time out, full room, view order", () => {
  const now = 1_000_000;
  let room = { code: "ABCDEF", members: {} };
  const a = sanitizeCheckIn({ id: "aaaaaaaa", name: "Kai", endsAt: now + 600_000 }, now)!;
  const b = sanitizeCheckIn({ id: "bbbbbbbb", name: "Ana", endsAt: null }, now)!;
  room = checkIn(checkIn(room, a, now)!, b, now)!;
  const view = roomView(room, now);
  assert.deepEqual(view.map((m) => m.name), ["Kai", "Ana"]);
  assert.equal(view[0].phase, "Focus");
  // Ana went quiet, so she's gone. Kai's phone is locked mid-session, so he stays until it ends.
  assert.deepEqual(roomView(room, now + MEMBER_TIMEOUT_MS + 1).map((m) => m.name), ["Kai"]);
  assert.equal(roomView(room, now + 600_001).length, 0);
  // Pomodoro: this round ends before the session does.
  const p = sanitizeCheckIn({ id: "cccccccc", name: "Bo", endsAt: now + 60_000, startedAt: now - 5000, until: now + 900_000, phase: "Break" }, now)!;
  assert.deepEqual([p.phase, p.startedAt, p.until], ["Break", now - 5000, now + 900_000]);
  const asleep = roomView({ code: "ABCDEF", members: { cccccccc: { ...p, seen: now } } }, now + 120_000)[0];
  assert.deepEqual([asleep.phase, asleep.endsAt], ["Focus", now + 900_000]);
  assert.equal(Object.keys(leave(room, "aaaaaaaa").members).length, 1);
  let full = { code: "X", members: {} };
  for (let i = 0; i < MAX_MEMBERS; i++) full = checkIn(full, { ...b, id: `member${i}xx` }, now)!;
  assert.equal(checkIn(full, { ...b, id: "newcomer1" }, now), null);
  assert.equal(sanitizeCheckIn({ id: "short", name: "x" }, now), null);
});
