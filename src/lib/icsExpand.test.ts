// Times are checked as someone in Michigan would see them.
process.env.TZ = "America/Detroit";

import assert from "node:assert/strict";
import { test } from "node:test";
import { expandIcs } from "./icsExpand.ts";

const cal = (...events: string[]) =>
  ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Google Inc//Google Calendar 70.9054//EN", ...events, "END:VCALENDAR"].join("\r\n");
const ev = (...lines: string[]) => ["BEGIN:VEVENT", ...lines, "END:VEVENT"].join("\r\n");
const hm = (m: number | null) => (m === null ? null : `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`);
const brief = (list: ReturnType<typeof expandIcs>) => list.map((e) => `${e.date} ${hm(e.start) ?? "all-day"}-${hm(e.end) ?? ""} ${e.title}`);

test("a one-off UTC event lands at the local time", () => {
  const out = expandIcs(cal(ev("UID:a", "SUMMARY:Dentist", "DTSTART:20261210T200000Z", "DTEND:20261210T210000Z")), "2026-12-01", "2026-12-31");
  assert.deepEqual(brief(out), ["2026-12-10 15:00-16:00 Dentist"]); // EST = UTC-5
});

test("TZID times convert from another zone", () => {
  const out = expandIcs(cal(ev("UID:b", "SUMMARY:Call", "DTSTART;TZID=America/Los_Angeles:20261210T090000", "DTEND;TZID=America/Los_Angeles:20261210T093000")), "2026-12-01", "2026-12-31");
  assert.deepEqual(brief(out), ["2026-12-10 12:00-12:30 Call"]);
});

test("weekly on several days, with a skipped day and a moved one", () => {
  const out = expandIcs(cal(
    ev("UID:practice", "SUMMARY:Soccer practice", "DTSTART;TZID=America/Detroit:20261201T160000", "DTEND;TZID=America/Detroit:20261201T173000",
       "RRULE:FREQ=WEEKLY;BYDAY=TU,TH;UNTIL=20261218T045959Z", "EXDATE;TZID=America/Detroit:20261208T160000"),
    // Thursday Dec 10 moved to 5pm
    ev("UID:practice", "SUMMARY:Soccer practice (late)", "RECURRENCE-ID;TZID=America/Detroit:20261210T160000",
       "DTSTART;TZID=America/Detroit:20261210T170000", "DTEND;TZID=America/Detroit:20261210T183000"),
  ), "2026-12-01", "2026-12-31");
  assert.deepEqual(brief(out), [
    "2026-12-01 16:00-17:30 Soccer practice",
    "2026-12-03 16:00-17:30 Soccer practice",
    "2026-12-10 17:00-18:30 Soccer practice (late)",
    "2026-12-15 16:00-17:30 Soccer practice",
    "2026-12-17 16:00-17:30 Soccer practice",
  ]);
});

test("every other week, COUNT, and the window", () => {
  const out = expandIcs(cal(ev("UID:c", "SUMMARY:Tutoring", "DTSTART:20261102T230000Z", "DURATION:PT1H", "RRULE:FREQ=WEEKLY;INTERVAL=2;COUNT=4")), "2026-11-10", "2026-12-31");
  // Nov 2, 16, 30, Dec 14 at 6pm local; Nov 2 is before the window.
  assert.deepEqual(brief(out), ["2026-11-16 18:00-19:00 Tutoring", "2026-11-30 18:00-19:00 Tutoring", "2026-12-14 18:00-19:00 Tutoring"]);
});

test("monthly on the second Tuesday, and yearly birthdays", () => {
  const out = expandIcs(cal(
    ev("UID:club", "SUMMARY:Robotics club", "DTSTART;TZID=America/Detroit:20260908T150000", "DTEND;TZID=America/Detroit:20260908T160000", "RRULE:FREQ=MONTHLY;BYDAY=2TU"),
    ev("UID:bday", "SUMMARY:Mom's birthday", "DTSTART;VALUE=DATE:20101215", "DTEND;VALUE=DATE:20101216", "RRULE:FREQ=YEARLY"),
  ), "2026-12-01", "2027-01-31");
  assert.deepEqual(brief(out), [
    "2026-12-08 15:00-16:00 Robotics club",
    "2026-12-15 all-day- Mom's birthday",
    "2027-01-12 15:00-16:00 Robotics club",
  ]);
});

test("daylight saving: a 4pm weekly event stays at 4pm across the change", () => {
  const out = expandIcs(cal(ev("UID:d", "SUMMARY:Work", "DTSTART;TZID=America/Detroit:20261026T160000", "DTEND;TZID=America/Detroit:20261026T200000", "RRULE:FREQ=WEEKLY;COUNT=3")), "2026-10-01", "2026-11-30");
  assert.deepEqual(brief(out), ["2026-10-26 16:00-20:00 Work", "2026-11-02 16:00-20:00 Work", "2026-11-09 16:00-20:00 Work"]);
});

test("cancelled events, multi-day all-day trips, overnight events, alarms, escaped text", () => {
  const out = expandIcs(cal(
    ev("UID:x", "SUMMARY:Cancelled thing", "STATUS:CANCELLED", "DTSTART:20261205T150000Z", "DTEND:20261205T160000Z"),
    ev("UID:trip", "SUMMARY:Ski trip\\, family", "DTSTART;VALUE=DATE:20261228", "DTEND;VALUE=DATE:20261231", "BEGIN:VALARM", "TRIGGER:-PT30M", "SUMMARY:Alarm", "END:VALARM", "LOCATION:Boyne\\, MI"),
    ev("UID:shift", "SUMMARY:Night shift", "DTSTART;TZID=America/Detroit:20261220T220000", "DTEND;TZID=America/Detroit:20261221T020000", "TRANSP:OPAQUE"),
    ev("UID:free", "SUMMARY:Maybe", "DTSTART;TZID=America/Detroit:20261222T100000", "DTEND;TZID=America/Detroit:20261222T110000", "TRANSP:TRANSPARENT"),
  ), "2026-12-01", "2026-12-31");
  assert.deepEqual(brief(out), [
    "2026-12-20 22:00-23:59 Night shift",
    "2026-12-21 00:00-02:00 Night shift",
    "2026-12-22 10:00-11:00 Maybe",
    "2026-12-28 all-day- Ski trip, family",
    "2026-12-29 all-day- Ski trip, family",
    "2026-12-30 all-day- Ski trip, family",
  ]);
  assert.equal(out.find((e) => e.title === "Maybe")!.free, true);
  assert.equal(out.find((e) => e.title.startsWith("Ski"))!.location, "Boyne, MI");
  assert.ok(new Set(out.map((e) => e.id)).size === out.length, "ids are unique");
});

test("a long-running weekly series and junk input stay fast and safe", () => {
  const start = Date.now();
  const out = expandIcs(cal(ev("UID:old", "SUMMARY:Piano", "DTSTART:20150105T230000Z", "DURATION:PT45M", "RRULE:FREQ=WEEKLY")), "2026-12-01", "2026-12-31");
  assert.equal(out.length, 4); // the Mondays in December 2026: 7, 14, 21, 28
  assert.ok(Date.now() - start < 1000);
  assert.deepEqual(expandIcs("not a calendar", "2026-01-01", "2026-12-31"), []);
  assert.deepEqual(expandIcs(cal(ev("UID:bad", "SUMMARY:x", "DTSTART:garbage")), "2026-01-01", "2026-12-31"), []);
});
