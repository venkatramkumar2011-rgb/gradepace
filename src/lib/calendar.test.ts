import assert from "node:assert/strict";
import { test } from "node:test";
import {
  lateNights, parseIcsEvents, planTestPrep, planWindow,
  addDays, addMonths, courseHues, dateKey, defaultHue, isDateKey, itemsByDay, monthGrid,
  isMovable, occursOn, planStudyBlocks, sanitizeCalendar, shownWeekStart, toIcs, toMinutes, toTime, weekStart, type CalItem,
} from "./calendar.ts";
import { setActivePrefs } from "./prefs.ts";
import { DEFAULT_SETTINGS, type AppState, type CalendarEvent, type Course, type Settings } from "./types.ts";

const course = (id: string, extra: Partial<Course> = {}): Course => ({
  id,
  name: `Class ${id}`,
  targetGrade: 90,
  difficulty: 3,
  categories: [{ id: `${id}-c`, name: "Tests", weight: 100, dropLowest: 0 }],
  assignments: [],
  createdAt: "2026-01-01T00:00:00.000Z",
  ...extra,
});

test("date keys, weeks and months", () => {
  assert.equal(dateKey(new Date(2026, 11, 16)), "2026-12-16");
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(addDays("2026-03-01", -1), "2026-02-28");
  assert.equal(weekStart("2026-12-16"), "2026-12-14"); // Wednesday → Monday
  assert.equal(weekStart("2026-12-20"), "2026-12-14"); // Sunday stays in the same week
  const grid = monthGrid("2026-12-16");
  assert.equal(grid.length, 42);
  assert.equal(grid[0], "2026-11-30");
  assert.ok(grid.includes("2026-12-31"));
  assert.equal(addMonths("2026-01-31", 1), "2026-02-01");
  assert.equal(isDateKey("2026-02-30"), false);
  assert.equal(toTime(toMinutes("16:45")), "16:45");
});

test("repeating events", () => {
  const ev: CalendarEvent = { id: "e", title: "Practice", date: "2026-12-01", repeat: "weekly", until: "2026-12-22", skip: ["2026-12-15"] };
  assert.equal(occursOn(ev, "2026-12-08"), true);
  assert.equal(occursOn(ev, "2026-12-09"), false);
  assert.equal(occursOn(ev, "2026-12-15"), false, "skipped");
  assert.equal(occursOn(ev, "2026-12-29"), false, "after until");
  assert.equal(occursOn(ev, "2026-11-24"), false, "before it starts");
  assert.equal(occursOn({ ...ev, repeat: "daily" }, "2026-12-09"), true);
});

test("what's on each day, all-day first then by time", () => {
  const state: Pick<AppState, "courses" | "events" | "studyBlocks"> = {
    courses: [
      course("a", {
        assignments: [
          { id: "t1", categoryId: "a-c", title: "Unit Test", dueDate: "2026-12-17", pointsEarned: null, pointsPossible: 50, status: "upcoming" },
          { id: "t2", categoryId: "a-c", title: "Quiz", dueDate: null, pointsEarned: null, pointsPossible: 50, status: "upcoming" },
        ],
      }),
      course("b", { hue: 300 }),
    ],
    events: [
      { id: "p", title: "Practice", date: "2026-12-03", start: "18:00", end: "19:30", repeat: "weekly" },
      { id: "x", title: "Trip", date: "2026-12-17" },
    ],
    studyBlocks: [
      { id: "s", courseId: "b", date: "2026-12-17", start: "16:00", minutes: 45 },
      { id: "gone", courseId: "deleted", date: "2026-12-17", start: "16:00", minutes: 45 },
    ],
  };
  const days = itemsByDay(state, "2026-12-14", "2026-12-20", new Date(2026, 11, 16));
  const thu = days.get("2026-12-17")!;
  assert.deepEqual(thu.map((i) => `${i.kind}:${i.title}`), ["event:Trip", "due:Unit Test", "study:Class b", "event:Practice"]);
  const due = thu.find((i) => i.kind === "due")!;
  assert.equal(due.kind === "due" && due.weight, 50);
  assert.equal(due.hue, defaultHue(0));
  assert.equal(thu.find((i) => i.kind === "study")!.hue, 300, "a class's own color");
  assert.equal(days.size, 1, "practice is on Thursdays only; the quiz has no date");
  assert.equal(courseHues(state.courses).get("b"), 300);
});

test("plans the week's study time into free evenings", () => {
  const now = new Date(2026, 11, 18, 9, 0); // Friday morning: Fri, Sat, Sun left
  const practice: CalItem = { kind: "event", id: "p", title: "Practice", date: "2026-12-18", start: 16 * 60, end: 18 * 60, hue: 0, repeating: false };
  const blocks = planStudyBlocks({
    remaining: new Map([["a", 180], ["b", 90]]),
    now,
    busy: new Map([["2026-12-18", [practice]]]),
  });
  const total = blocks.reduce((s, b) => s + b.minutes, 0);
  assert.equal(total, 270, "all of it is planned");
  assert.deepEqual([...new Set(blocks.map((b) => b.date))], ["2026-12-18", "2026-12-19", "2026-12-20"]);
  for (const b of blocks) {
    assert.ok(b.minutes >= 30 && b.minutes <= 60, `block length ${b.minutes}`);
    const s = toMinutes(b.start);
    assert.ok(s >= 16 * 60 && s + b.minutes <= 21 * 60 + 30, "inside the evening");
    if (b.date === "2026-12-18") assert.ok(s >= 18 * 60 + 15, "not during practice");
  }
  const friday = blocks.filter((b) => b.date === "2026-12-18");
  assert.ok(friday.every((b, i) => i === 0 || b.courseId !== friday[i - 1].courseId), "no class back to back");
});

test("plans nothing before now, and nothing when there's nothing left", () => {
  const late = planStudyBlocks({ remaining: new Map([["a", 60]]), now: new Date(2026, 11, 20, 21, 0), busy: new Map() });
  assert.deepEqual(late, [], "Sunday night: no time left this week");
  assert.deepEqual(planStudyBlocks({ remaining: new Map([["a", 0]]), now: new Date(2026, 11, 16, 9), busy: new Map() }), []);
});

test(".ics file", () => {
  const ics = toIcs(
    {
      courses: [course("a", { name: "AP Bio, Period 3", assignments: [{ id: "t1", categoryId: "a-c", title: "Unit Test", dueDate: "2026-12-17", pointsEarned: null, pointsPossible: 50, status: "upcoming" }] })],
      events: [{ id: "p", title: "Practice", date: "2026-12-03", start: "18:00", end: "19:30", repeat: "weekly", skip: ["2026-12-10"], notes: "Bring cleats" }],
      studyBlocks: [{ id: "s", courseId: "a", date: "2026-12-17", start: "16:00", minutes: 45 }],
    },
    new Date(Date.UTC(2026, 11, 16, 12)),
  );
  assert.ok(ics.startsWith("BEGIN:VCALENDAR\r\n"));
  assert.ok(ics.includes("DTSTART;VALUE=DATE:20261217\r\nDTEND;VALUE=DATE:20261218"));
  assert.ok(ics.includes("SUMMARY:Due: Unit Test (AP Bio\\, Period 3)"));
  assert.ok(ics.includes("RRULE:FREQ=WEEKLY"));
  assert.ok(ics.includes("EXDATE:20261210T180000"));
  assert.ok(ics.includes("DTSTART:20261217T160000\r\nDTEND:20261217T164500"));
  assert.ok(ics.split("\r\n").every((l) => new TextEncoder().encode(l).length <= 75), "long lines folded");
  assert.equal(ics.match(/BEGIN:VEVENT/g)!.length, 3);
});

test("cleans saved calendar data", () => {
  const out = sanitizeCalendar(
    {
      events: [
        { id: "ok", title: " Practice ", date: "2026-12-03", start: "18:00", end: "19:30", repeat: "weekly", until: "2027-01-01", skip: ["2026-12-10", "nope"], hue: 400, courseId: "a" },
        { id: "bad", title: "No date", date: "12/3" },
        { id: "half", title: "Half a time", date: "2026-12-03", start: "18:00", courseId: "gone" },
      ],
      studyBlocks: [
        { id: "s", courseId: "a", date: "2026-12-17", start: "16:00", minutes: 45 },
        { id: "x", courseId: "gone", date: "2026-12-17", start: "16:00", minutes: 45 },
      ],
    },
    new Set(["a"]),
  );
  assert.deepEqual(out.events, [
    { id: "ok", title: "Practice", date: "2026-12-03", start: "18:00", end: "19:30", repeat: "weekly", until: "2027-01-01", skip: ["2026-12-10"], hue: 40, courseId: "a" },
    { id: "half", title: "Half a time", date: "2026-12-03" },
  ]);
  assert.deepEqual(out.studyBlocks?.map((b) => b.id), ["s"]);
  assert.deepEqual(sanitizeCalendar({}, new Set()), {});
});

test("class meetings and steps on the calendar", () => {
  const c = course("a", {
    categories: [{ id: "a-c", name: "Writing", weight: 100, dropLowest: 0 }],
    meetings: [{ id: "m", days: [1, 3], start: "09:00", end: "09:50", room: "12" }],
    assignments: [
      { id: "e", categoryId: "a-c", title: "Essay", dueDate: "2026-12-18", pointsEarned: null, pointsPossible: 50, status: "upcoming",
        steps: [{ id: "s1", title: "Outline", date: "2026-12-15", done: true }] },
    ],
  });
  const days = itemsByDay({ courses: [c] }, "2026-12-14", "2026-12-20", new Date(2026, 11, 14));
  assert.deepEqual(days.get("2026-12-14")!.map((i) => `${i.kind}:${i.title}`), ["class:Class a"]);
  assert.deepEqual(days.get("2026-12-15")!.map((i) => `${i.kind}:${i.title}`), ["step:Outline"]);
  assert.equal(days.get("2026-12-16")!.length, 1, "Wednesday class");
});

test("test prep: sessions on the three days before, shorter early, around class", () => {
  const c = course("a", {
    categories: [{ id: "a-c", name: "Tests", weight: 100, dropLowest: 0 }],
    assignments: [{ id: "t", categoryId: "a-c", title: "Midterm", dueDate: "2026-12-18", pointsEarned: null, pointsPossible: 100, status: "upcoming" }],
  });
  const now = new Date(2026, 11, 14, 8, 0);
  const busy = itemsByDay({ courses: [c], events: [{ id: "p", title: "Practice", date: "2026-12-15", start: "16:00", end: "18:00" }] }, "2026-12-14", "2026-12-20", now);
  const blocks = planTestPrep({ courses: [c], now, busy, existing: [] });
  assert.deepEqual(blocks.map((b) => b.date), ["2026-12-15", "2026-12-16", "2026-12-17"]);
  assert.ok(blocks.every((b) => b.prepFor === "t"));
  assert.equal(blocks[0].start, "18:15", "after practice and a gap");
  assert.equal(blocks.at(-1)!.minutes, 45);
  const again = planTestPrep({ courses: [c], now, busy, existing: blocks.map((b, i) => ({ ...b, id: String(i) })) });
  assert.equal(again.length, 0, "not planned twice");
});

test("bedtime caps planning on school nights and flags late study", () => {
  assert.deepEqual(planWindow("2026-12-15", { start: 960, end: 1290 }, "22:00"), { start: 960, end: 1290 });
  assert.deepEqual(planWindow("2026-12-15", { start: 960, end: 1290 }, "21:00"), { start: 960, end: 1230 });
  assert.deepEqual(planWindow("2026-12-18", { start: 960, end: 1290 }, "21:00"), { start: 960, end: 1290 }, "Friday night");
  const byDay = itemsByDay({ courses: [course("a")], studyBlocks: [{ id: "s", courseId: "a", date: "2026-12-15", start: "21:30", minutes: 60 }] }, "2026-12-14", "2026-12-20", new Date(2026, 11, 14));
  assert.equal(lateNights(byDay, "22:00").length, 1);
  assert.equal(lateNights(byDay, "23:00").length, 0);
});

test("importing an .ics schedule", () => {
  const ics = [
    "BEGIN:VCALENDAR",
    "BEGIN:VEVENT",
    "SUMMARY:Soccer practice",
    "DTSTART:20261214T160000",
    "DTEND:20261214T173000",
    "RRULE:FREQ=WEEKLY;BYDAY=MO,WE;UNTIL=20270301T000000Z",
    "LOCATION:Field 2",
    "END:VEVENT",
    "BEGIN:VEVENT",
    "SUMMARY:Tournament\\, away",
    "DTSTART;VALUE=DATE:20261219",
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
  const evs = parseIcsEvents(ics);
  assert.equal(evs.length, 3);
  assert.deepEqual(evs[0], { title: "Soccer practice", date: "2026-12-14", start: "16:00", end: "17:30", notes: "Field 2", repeat: "weekly", until: "2027-03-01" });
  assert.equal(evs[1].date, "2026-12-16");
  assert.deepEqual(evs[2], { title: "Tournament, away", date: "2026-12-19" });
});

/** Runs `fn` with some settings on, then puts the defaults back. */
function withPrefs(patch: Partial<Settings>, fn: () => void) {
  setActivePrefs({ ...DEFAULT_SETTINGS, ...patch });
  try { fn(); } finally { setActivePrefs(DEFAULT_SETTINGS); }
}

test("planner settings: daily cap, days off from study, block length and start time", () => {
  const now = new Date(2026, 11, 18, 9, 0); // Friday: Fri, Sat, Sun left
  const remaining = new Map([["a", 240]]);
  withPrefs({ maxStudyPerDay: 60, noStudyDays: [6], blockMinutes: 30, breakMinutes: 30, earliestStudy: "17:00" }, () => {
    const blocks = planStudyBlocks({ remaining, now, busy: new Map() });
    assert.ok(!blocks.some((b) => b.date === "2026-12-19"), "no study on Saturday");
    for (const day of ["2026-12-18", "2026-12-20"]) {
      const that = blocks.filter((b) => b.date === day);
      assert.ok(that.reduce((s, b) => s + b.minutes, 0) <= 60, `at most an hour on ${day}`);
    }
    assert.ok(blocks.every((b) => b.minutes <= 30 && toMinutes(b.start) >= 17 * 60));
    const fri = blocks.filter((b) => b.date === "2026-12-18");
    if (fri.length > 1) assert.equal(toMinutes(fri[1].start) - toMinutes(fri[0].start), 60, "a 30-minute break");
  });
});

test("test prep settings: more days, longer sessions, and extra days for finals", () => {
  const c = course("a", {
    categories: [{ id: "a-c", name: "Tests", weight: 100, dropLowest: 0 }],
    assignments: [{ id: "t", categoryId: "a-c", title: "Final", dueDate: "2026-12-24", pointsEarned: null, pointsPossible: 100, status: "upcoming" }],
  });
  const now = new Date(2026, 11, 14, 8, 0);
  withPrefs({ prepDays: 4, prepMinutes: 40 }, () => {
    const blocks = planTestPrep({ courses: [c], now, busy: new Map(), existing: [] });
    assert.deepEqual(blocks.map((b) => b.date), ["2026-12-20", "2026-12-21", "2026-12-22", "2026-12-23"]);
    assert.equal(blocks.at(-1)!.minutes, 55);
  });
  withPrefs({ prepDays: 4, finalsStart: "2026-12-22", finalsEnd: "2026-12-24" }, () => {
    assert.equal(planTestPrep({ courses: [c], now, busy: new Map(), existing: [] }).length, 6);
  });
});

test("weeks on the calendar can start on Sunday", () => {
  assert.equal(shownWeekStart("2026-12-16"), "2026-12-14");
  assert.equal(shownWeekStart("2026-12-16", 0), "2026-12-13");
  assert.equal(shownWeekStart("2026-12-13", 0), "2026-12-13");
  assert.equal(shownWeekStart("2026-12-13", 1), "2026-12-07");
});

test("a connected Google calendar shows read-only, and study time is planned around it", () => {
  const now = new Date(2026, 11, 21, 8, 0); // Monday morning
  const state = {
    courses: [course("a")],
    events: [],
    studyBlocks: [],
    external: [
      { id: "practice@g@2026-12-21", title: "Soccer practice", date: "2026-12-21", start: 15 * 60, end: 22 * 60 },
      { id: "trip@g@2026-12-22", title: "Ski trip", date: "2026-12-22", start: null, end: null },
    ],
  };
  const byDay = itemsByDay(state, "2026-12-21", "2026-12-27", now);
  const practice = byDay.get("2026-12-21")!.find((i) => i.title === "Soccer practice")!;
  assert.equal(practice.kind, "event");
  assert.ok(practice.kind === "event" && practice.external, "marked as from another calendar");
  assert.equal(isMovable(practice), false, "can't be dragged in GradePace");
  assert.ok(byDay.get("2026-12-22")!.some((i) => i.title === "Ski trip" && i.kind === "event" && i.start === null));

  const blocks = planStudyBlocks({ remaining: new Map([["a", 120]]), now, busy: byDay, window: { start: 15 * 60, end: 22 * 60 } });
  assert.ok(blocks.length > 0);
  assert.ok(!blocks.some((b) => b.date === "2026-12-21"), "nothing planned on top of practice, which fills Monday's whole window");
});

test("study time can go on top of an event marked free in Google", () => {
  const now = new Date(2026, 11, 21, 8, 0); // Monday morning
  const plan = (free: boolean) => {
    const external = [{ id: "yoga", title: "Mom's yoga", date: "2026-12-21", start: 15 * 60, end: 22 * 60, ...(free ? { free } : {}) }];
    const busy = itemsByDay({ courses: [course("a")], events: [], studyBlocks: [], external }, "2026-12-21", "2026-12-27", now);
    assert.ok(busy.get("2026-12-21")!.some((i) => i.title === "Mom's yoga"), "shown either way");
    return planStudyBlocks({ remaining: new Map([["a", 420]]), now, busy, window: { start: 15 * 60, end: 22 * 60 } }).some((b) => b.date === "2026-12-21");
  };
  assert.equal(plan(true), true);
  assert.equal(plan(false), false);
});
