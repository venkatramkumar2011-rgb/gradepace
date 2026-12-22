import assert from "node:assert/strict";
import test from "node:test";
import { dateKey, itemsByDay } from "./calendar.ts";
import { bedMinute, dayLine, fitTodos, lateTodos, todosBetween, todosFor } from "./dayPlan.ts";
import { createSeedState, schoolDay, withoutSample } from "./seed.ts";
import { calculateTargetRequirements } from "./gradeEngine.ts";
import { sanitizeState } from "./backup.ts";

// A Tuesday, at 4 in the afternoon.
const now = new Date(2026, 10, 17, 16);
const today = dateKey(now);
const state = createSeedState(now);
const at = (h: number, m = 0) => h * 60 + m;

test("the sample is a full semester that survives being saved", () => {
  assert.equal(state.courses.length, 6);
  assert.deepEqual(sanitizeState(JSON.parse(JSON.stringify(state))).courses.length, 6);
  for (const c of state.courses) {
    assert.ok(c.assignments.filter((a) => a.status === "completed").length >= 6, c.name);
    assert.equal(c.categories.reduce((n, g) => n + g.weight, 0), 100, c.name);
    const r = calculateTargetRequirements(c);
    assert.ok(r.currentGrade! > 80 && r.currentGrade! < 100 && r.status !== "IMPOSSIBLE", `${c.name} ${r.currentGrade} ${r.status}`);
  }
});

test("sample work is only ever due on school days, whatever day you open it", () => {
  for (let i = 0; i < 7; i++) {
    const day = new Date(2026, 10, 16 + i, 9);
    for (const c of createSeedState(day).courses)
      for (const a of c.assignments) assert.ok(![0, 6].includes(new Date(`${a.dueDate}T12:00`).getDay()), `${a.title} ${a.dueDate}`);
  }
  assert.equal(schoolDay(new Date(2026, 10, 21), 0), "2026-11-23", "Saturday means Monday");
  assert.equal(schoolDay(new Date(2026, 10, 23), -1), "2026-11-20");
});

test("starting fresh clears every sample thing and nothing of yours", () => {
  const mine = { ...state, events: [...state.events!, { id: "e1", title: "Work", date: today }], courses: [...state.courses, { ...state.courses[0], id: "mine", assignments: [] }] };
  const left = withoutSample(mine);
  assert.deepEqual(left.courses.map((c) => c.id), ["mine"]);
  assert.deepEqual(left.events?.map((e) => e.id), ["e1"]);
  for (const k of ["sessions", "studyBlocks", "terms"] as const) assert.equal(k in left, false, k);
});

test("a day's list is what's due that day and tonight's homework for tomorrow", () => {
  const list = todosFor(state.courses, today, now);
  assert.deepEqual(list.filter((t) => t.date === today).map((t) => t.title), ["Macbeth Act 2 journal", "6.2 Properties of logs"]);
  assert.ok(list.some((t) => t.title === "Vocab quiz 4A" && t.test && t.date > today));
  assert.ok(!list.some((t) => t.stepId && t.date > today), "tomorrow's steps wait for tomorrow");
});

test("a step you missed moves to today, and a finished one stays put", () => {
  const next = structuredClone(state);
  const dbq = next.courses[0].assignments.find((a) => a.steps)!;
  dbq.steps![0].done = false;
  assert.equal(todosBetween(next.courses, today, today, now).find((t) => t.stepId)?.title, "Outline");
});

test("late means past its day with nothing turned in", () => {
  assert.equal(lateTodos(state.courses, now).length, 0);
  const next = structuredClone(state);
  const a = next.courses[1].assignments.find((x) => x.status === "upcoming")!;
  a.dueDate = "2026-11-13";
  assert.deepEqual(lateTodos(next.courses, now).map((t) => t.title), [a.title]);
  a.status = "completed";
  assert.equal(lateTodos(next.courses, now).length, 0);
});

const items = itemsByDay(state, today, today, now).get(today)!;

test("the day reads top to bottom: school as one block, practice, free time, study", () => {
  const line = dayLine({ items });
  assert.deepEqual(line.map((s) => s.kind), ["school", "free", "item", "free", "item", "item", "free"]);
  const school = line[0];
  assert.ok(school.kind === "school" && school.classes.length === 6);
  assert.deepEqual([school.start, school.end], [at(7, 25), at(14, 1)]);
  assert.deepEqual([line[1].start, line[1].end], [at(14, 1), at(15)]);
});

test("today's free time starts now, and past gaps are gone", () => {
  const line = dayLine({ items, nowMin: at(16) });
  const free = line.filter((s) => s.kind === "free");
  assert.deepEqual(free.map((f) => [f.start, f.end]), [[at(16, 45), at(19)], [at(20, 30), at(22)]]);
});

test("free time ends at bedtime, and a day with nothing on it is all free", () => {
  assert.deepEqual(dayLine({ items: [], bedtime: "21:30" }), [{ kind: "free", start: at(9), end: at(21, 30) }]);
  assert.equal(bedMinute("00:30"), 24 * 60 - 1);
  assert.equal(dayLine({ items: [], nowMin: at(23) }).length, 0);
});

test("college classes with hours between them stay apart", () => {
  const c = (id: string, start: number) => ({ kind: "class" as const, id, courseId: "x", title: id, date: today, start, end: start + 50, hue: 1 });
  assert.deepEqual(dayLine({ items: [c("a", at(9)), c("b", at(14))] }).map((s) => s.kind), ["item", "free", "item", "free"]);
});

test("a repeating focus time shows, even with study inside it", () => {
  const line = dayLine({ items, focus: [{ id: "f", start: at(19), end: at(21) }] });
  assert.deepEqual(line.slice(-4).map((s) => s.kind), ["focus", "item", "item", "free"]);
  assert.deepEqual([line.at(-1)!.start, line.at(-1)!.end], [at(21), at(22)]);
});

test("fitting the list puts each thing after practice, once, and never on top of something", () => {
  const list = todosFor(state.courses, today, now);
  const busy = itemsByDay({ ...state, studyBlocks: [] }, today, today, now);
  const blocks = fitTodos(list, today, busy, [], now);
  assert.ok(blocks.length >= 4);
  assert.equal(new Set(blocks.map((b) => b.prepFor)).size, blocks.length);
  assert.ok(blocks.every((b) => b.start >= "17:00"), blocks.map((b) => b.start).join());
  const spans = blocks.map((b) => ({ a: Number(b.start.slice(0, 2)) * 60 + Number(b.start.slice(3)), m: b.minutes }));
  spans.slice(1).forEach((s, i) => assert.ok(s.a >= spans[i].a + spans[i].m));
  assert.equal(fitTodos(list, today, busy, blocks.map((b, i) => ({ ...b, id: `${i}` })), now).length, 0, "already planned");
});

test("checking something off doesn't move it on the list", () => {
  const now = new Date(2026, 11, 22, 16);
  const { courses } = createSeedState(now);
  const day = dateKey(now);
  const order = (cs: typeof courses) => todosBetween(cs, day, day, now).map((t) => t.key);
  const first = order(courses)[0];
  const checked = courses.map((c) => ({ ...c, assignments: c.assignments.map((a) => (a.id === first ? { ...a, status: "completed" as const } : a)) }));
  assert.deepEqual(order(checked), order(courses));
});
