import assert from "node:assert/strict";
import { test } from "node:test";
import { ADDRESS_CHECK_INS, CHECK_IN_MS, MAX_MEMBERS, checkIn, fitRow, leave, sanitizeCheckIn, type Room } from "./rooms.ts";

const now = Date.UTC(2026, 11, 24, 18);
const person = (id: string, over = {}) => sanitizeCheckIn({ id: `member-${id}`, name: id, ...over }, now)!;
const roomOf = (n: number) => Array.from({ length: n }, (_, i) => person(`p${i}`)).reduce<Room>((r, m) => checkIn(r, m, now)!, { code: "ABC234", members: {} });

test("a class on one school address can stay in their rooms", () => {
  const each = (10 * 60_000) / CHECK_IN_MS;
  assert.ok(ADDRESS_CHECK_INS >= each * MAX_MEMBERS * 4, "four full rooms at once");
});

test("a row shows everyone who fits, and counts the rest", () => {
  assert.deepEqual(fitRow([1, 2, 3, 4], 4), { shown: [1, 2, 3, 4], more: 0 });
  assert.deepEqual(fitRow([1, 2, 3, 4, 5], 4), { shown: [1, 2, 3], more: 2 });
  assert.deepEqual(fitRow([], 4), { shown: [], more: 0 });
});

test("a full room turns away a new person, not someone already in it", () => {
  const full = roomOf(MAX_MEMBERS);
  assert.equal(checkIn(full, person("late"), now), null);
  assert.ok(checkIn(full, person("p3"), now));
  assert.ok(checkIn(leave(full, "member-p0"), person("late"), now));
});
