/**
 * The calendar: dates as local `YYYY-MM-DD` keys, what's on each day
 * (assignments due, your own events, planned study time), planning study time
 * into free evenings, and the .ics file Google and Apple Calendar read.
 * Pure: no React, no browser APIs.
 */
import { calculateUpcomingWeights } from "./gradeEngine.ts";
import { clampToSchool, prefs, schoolDaysOf, studyWindow } from "./prefs.ts";
import { isAssessment, meetsOn } from "./school.ts";
import type { AppState, CalendarEvent, Course, Settings, StudyBlock } from "./types.ts";

// ---------- dates ----------

const pad = (n: number) => String(n).padStart(2, "0");

/** A local date as `YYYY-MM-DD`. */
export const dateKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** `YYYY-MM-DD` as a local Date at midnight. */
export function parseKey(key: string): Date {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(key: string, days: number): string {
  const d = parseKey(key);
  d.setDate(d.getDate() + days);
  return dateKey(d);
}

/** Whole days from `a` to `b` (negative when `b` is earlier). */
export const daysBetween = (a: string, b: string) => Math.round((parseKey(b).getTime() - parseKey(a).getTime()) / 86_400_000);

/** The Monday of the week `key` falls in (weeks run Monday to Sunday, like the study plan). */
export function weekStart(key: string): string {
  return addDays(key, -((parseKey(key).getDay() + 6) % 7));
}

/** The first day of the week as the calendar shows it: Monday, or Sunday if set in Settings. */
export function shownWeekStart(key: string, startsOn: 0 | 1 = prefs().weekStartsOn ?? 1): string {
  return addDays(key, -((parseKey(key).getDay() + 7 - startsOn) % 7));
}

/** The 7 days of the calendar's week view that `key` falls in. */
export const weekDays = (key: string) => Array.from({ length: 7 }, (_, i) => addDays(shownWeekStart(key), i));

/** The 6 weeks (42 days) shown for a month, from the calendar's first day of the week. */
export function monthGrid(key: string): string[] {
  const first = `${key.slice(0, 7)}-01`;
  const start = shownWeekStart(first);
  return Array.from({ length: 42 }, (_, i) => addDays(start, i));
}

export const addMonths = (key: string, months: number): string => {
  const d = parseKey(`${key.slice(0, 7)}-01`);
  d.setMonth(d.getMonth() + months);
  return dateKey(d);
};

export const isTime = (t: unknown): t is string => typeof t === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(t);
export const isDateKey = (k: unknown): k is string =>
  typeof k === "string" && /^\d{4}-\d{2}-\d{2}$/.test(k) && dateKey(parseKey(k)) === k;

/** "HH:MM" → minutes after midnight. */
export const toMinutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
/** Minutes after midnight → "HH:MM" (clamped to the day). */
export const toTime = (m: number) => {
  const c = Math.max(0, Math.min(23 * 60 + 59, Math.round(m)));
  return `${pad(Math.floor(c / 60))}:${pad(c % 60)}`;
};

/** "4:30 PM", or "16:30" where the device uses a 24-hour clock. */
export function formatTime(t: string, locale?: string): string {
  const d = new Date(2000, 0, 1, Number(t.slice(0, 2)), Number(t.slice(3, 5)));
  const clock = prefs().clock;
  return d.toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit", ...(clock ? { hour12: clock === "12" } : {}) });
}

// ---------- colors ----------

/** One hue per class, in course order, unless the class has its own. */
const HUES = [201, 18, 152, 262, 44, 330, 186, 96];
export const defaultHue = (index: number) => HUES[index % HUES.length];

/** Colors to pick from for classes and events. */
export const SWATCHES = [201, 225, 262, 290, 330, 0, 18, 44, 70, 96, 152, 186];

/** Hue for an event with no color and no class. */
export const EVENT_HUE = 225;

export function courseHues(courses: Course[]): Map<string, number> {
  return new Map(courses.map((c, i) => [c.id, c.hue ?? defaultHue(i)]));
}

// ---------- repeating events ----------

/** Whether `ev` happens on `key`. */
export function occursOn(ev: CalendarEvent, key: string): boolean {
  if (key < ev.date || (ev.until && key > ev.until) || ev.skip?.includes(key)) return false;
  if (!ev.repeat) return key === ev.date;
  if (ev.repeat === "daily") return true;
  return daysBetween(ev.date, key) % 7 === 0;
}

// ---------- what's on each day ----------

export type CalItem =
  | {
      kind: "due";
      id: string;
      courseId: string;
      title: string;
      courseName: string;
      date: string;
      hue: number;
      /** Share of the final grade, in percent (null when the class has no weights). */
      weight: number | null;
      done: boolean;
    }
  | {
      kind: "event";
      id: string;
      title: string;
      date: string;
      /** Minutes after midnight; both null for all-day. */
      start: number | null;
      end: number | null;
      hue: number;
      repeating: boolean;
      courseId?: string;
    }
  | {
      kind: "study";
      id: string;
      courseId: string;
      title: string;
      date: string;
      start: number;
      end: number;
      hue: number;
      /** Test prep: the test it gets ready for. */
      prepFor?: string;
    }
  | {
      /** A class meeting (from the class's schedule). Not draggable. */
      kind: "class";
      id: string;
      courseId: string;
      title: string;
      date: string;
      start: number;
      end: number;
      hue: number;
      room?: string;
      dayType?: "A" | "B";
    }
  | {
      /** A step inside a bigger assignment, on its mini due date. */
      kind: "step";
      id: string;
      courseId: string;
      assignmentId: string;
      title: string;
      parentTitle: string;
      date: string;
      hue: number;
      done: boolean;
    }
  | {
      /** The countdown to a test, on each of the three days before it. */
      kind: "prep";
      id: string;
      courseId: string;
      assignmentId: string;
      title: string;
      date: string;
      hue: number;
      daysLeft: number;
    };

export type TimedItem = Extract<CalItem, { kind: "study" | "class" | "event" }> & { start: number; end: number };
export const isTimed = (i: CalItem): i is TimedItem =>
  i.kind === "study" || i.kind === "class" || (i.kind === "event" && i.start !== null);
/** Things you can drag to another day or time. */
export const isMovable = (i: CalItem) => i.kind !== "class" && i.kind !== "prep";

const startOf = (i: CalItem) => (isTimed(i) ? i.start : -1);

/**
 * Everything on the calendar from `from` to `to` (inclusive), by day: all-day
 * things first (assignments due, all-day events), then by start time.
 */
export function itemsByDay(state: Pick<AppState, "courses" | "events" | "studyBlocks"> & Partial<Pick<AppState, "settings">>, from: string, to: string, now: Date): Map<string, CalItem[]> {
  const out = new Map<string, CalItem[]>();
  const add = (i: CalItem) => {
    if (i.date < from || i.date > to) return;
    const list = out.get(i.date);
    if (list) list.push(i);
    else out.set(i.date, [i]);
  };
  const hues = courseHues(state.courses);
  const names = new Map(state.courses.map((c) => [c.id, c.name]));

  const settings: Partial<Settings> = state.settings ?? {};
  const today = dateKey(now);
  for (const c of state.courses) {
    const weights = new Map(calculateUpcomingWeights(c, now).map((u) => [u.assignment.id, u.weight]));
    const hue = hues.get(c.id)!;
    for (const m of c.meetings ?? []) {
      for (let k = from; k <= to; k = addDays(k, 1)) {
        if (!meetsOn(m, k, settings)) continue;
        add({
          kind: "class", id: `${m.id}@${k}`, courseId: c.id, title: c.name, date: k, hue,
          start: toMinutes(m.start), end: toMinutes(m.end),
          ...(m.room ?? c.teacher?.room ? { room: m.room ?? c.teacher?.room } : {}),
          ...(m.dayType ? { dayType: m.dayType } : {}),
        });
      }
    }
    for (const a of c.assignments) {
      for (const st of a.steps ?? []) {
        if (!st.date) continue;
        add({ kind: "step", id: st.id, courseId: c.id, assignmentId: a.id, title: st.title, parentTitle: a.title, date: st.date, hue, done: st.done });
      }
      if (a.dueDate && a.status !== "completed" && a.dueDate > today && isAssessment(c, a)) {
        for (let back = 1; back <= 3; back++) {
          const k = addDays(a.dueDate, -back);
          if (k < today) break;
          add({ kind: "prep", id: `${a.id}-${back}`, courseId: c.id, assignmentId: a.id, title: a.title, date: k, hue, daysLeft: back });
        }
      }
      if (!a.dueDate) continue;
      add({
        kind: "due",
        id: a.id,
        courseId: c.id,
        title: a.title,
        courseName: c.name,
        date: a.dueDate,
        hue: hues.get(c.id)!,
        weight: weights.get(a.id) ?? null,
        done: a.status === "completed",
      });
    }
  }

  for (const ev of state.events ?? []) {
    const hue = ev.hue ?? (ev.courseId ? hues.get(ev.courseId) : undefined) ?? EVENT_HUE;
    const timed = isTime(ev.start) && isTime(ev.end);
    const first = ev.repeat ? (ev.date > from ? ev.date : from) : ev.date;
    const last = ev.repeat ? (ev.until && ev.until < to ? ev.until : to) : ev.date;
    for (let k = first; k <= last; k = addDays(k, 1)) {
      if (!occursOn(ev, k)) continue;
      const start = timed ? toMinutes(ev.start!) : null;
      add({
        kind: "event",
        id: ev.id,
        title: ev.title,
        date: k,
        start,
        end: timed ? Math.max(toMinutes(ev.end!), start! + 15) : null,
        hue,
        repeating: Boolean(ev.repeat),
        ...(ev.courseId ? { courseId: ev.courseId } : {}),
      });
      if (!ev.repeat) break;
    }
  }

  const titles = new Map(state.courses.flatMap((c) => c.assignments.map((a) => [a.id, a.title] as const)));
  for (const b of state.studyBlocks ?? []) {
    if (!names.has(b.courseId)) continue;
    const start = toMinutes(b.start);
    const prep = b.prepFor ? titles.get(b.prepFor) : undefined;
    add({
      kind: "study",
      id: b.id,
      courseId: b.courseId,
      title: names.get(b.courseId)!,
      date: b.date,
      start,
      end: start + b.minutes,
      hue: hues.get(b.courseId)!,
      ...(prep ? { prepFor: prep } : {}),
    });
  }

  for (const list of out.values()) list.sort((a, b) => startOf(a) - startOf(b) || a.title.localeCompare(b.title));
  return out;
}

/**
 * Side-by-side columns for timed things that overlap on one day, so none
 * hides another. Returns each item's column and how many columns its group uses.
 */
export function layoutDay<T extends { start: number; end: number }>(items: T[]): { item: T; col: number; cols: number }[] {
  const sorted = [...items].sort((a, b) => a.start - b.start || b.end - a.end);
  const out: { item: T; col: number; cols: number }[] = [];
  let group: { item: T; col: number; cols: number }[] = [];
  let groupEnd = -1;
  const close = () => {
    const cols = Math.max(1, ...group.map((g) => g.col + 1));
    for (const g of group) g.cols = cols;
    out.push(...group);
    group = [];
  };
  for (const item of sorted) {
    if (item.start >= groupEnd && group.length) close();
    const used = new Set(group.filter((g) => g.item.end > item.start).map((g) => g.col));
    let col = 0;
    while (used.has(col)) col++;
    group.push({ item, col, cols: 1 });
    groupEnd = Math.max(groupEnd, item.end);
  }
  if (group.length) close();
  return out;
}

// ---------- planning study time ----------

export interface PlanInput {
  /** Minutes still to study this week, by class (planned hours minus what's studied). */
  remaining: Map<string, number>;
  /** Today. Blocks go from today (after `now`) to Sunday. */
  now: Date;
  /** Everything already on the calendar for the rest of the week. */
  busy: Map<string, CalItem[]>;
  /** The part of each day to plan in, minutes after midnight. */
  window?: { start: number; end: number };
  /** "HH:MM": nothing is planned past half an hour before it on school nights. */
  bedtime?: string;
}

const SLOT = 15;
const MAX_BLOCK = 60;
const MIN_BLOCK = 30;
const GAP = 15;

/**
 * Lays this week's remaining study time into free time on the calendar: an
 * even share each day left, in blocks of 30–60 minutes inside the evening
 * window, around your own events and study already planned. The class with
 * the most left goes first, and a class isn't put back to back with itself.
 */
export function planStudyBlocks({ remaining, now, busy, window, bedtime }: PlanInput): Omit<StudyBlock, "id">[] {
  const p = prefs();
  const maxBlock = Math.max(15, p.blockMinutes ?? MAX_BLOCK);
  const minBlock = Math.min(MIN_BLOCK, maxBlock);
  const gapAfter = Math.max(0, p.breakMinutes ?? GAP);
  const skip = new Set(p.noStudyDays ?? []);
  const today = dateKey(now);
  const sunday = addDays(weekStart(today), 6);
  const days: string[] = [];
  for (let k = today; k <= sunday; k = addDays(k, 1)) if (!skip.has(parseKey(k).getDay())) days.push(k);

  const left = new Map([...remaining].filter(([, m]) => m >= MIN_BLOCK / 2).map(([id, m]) => [id, Math.round(m / SLOT) * SLOT]));
  const out: Omit<StudyBlock, "id">[] = [];

  days.forEach((day, i) => {
    const total = [...left.values()].reduce((a, b) => a + b, 0);
    if (total <= 0) return;
    let budget = Math.ceil(total / (days.length - i) / SLOT) * SLOT;
    // A daily cap counts study already on the calendar that day.
    if (p.maxStudyPerDay) {
      const planned = (busy.get(day) ?? []).filter((t) => isTimed(t) && t.kind === "study")
        .reduce((sum, t) => sum + (isTimed(t) ? t.end - t.start : 0), 0);
      budget = Math.min(budget, Math.max(0, p.maxStudyPerDay - planned));
    }

    // Free stretches in the window (ending before bedtime), around timed things already there.
    const dow = parseKey(day).getDay();
    const w = window ? clampToSchool(window, dow) : studyWindow(dow);
    const free = freeStretches(day, busy, planWindow(day, w, bedtime), now);

    let last: string | null = null;
    for (const gap of free) {
      let at = gap.start;
      while (budget >= minBlock / 2 && gap.end - at >= minBlock) {
        const pick = [...left.entries()]
          .filter(([id, m]) => m > 0 && id !== last)
          .sort((a, b) => b[1] - a[1])[0] ?? [...left.entries()].filter(([, m]) => m > 0)[0];
        if (!pick) return;
        const [courseId, has] = pick;
        const length = Math.min(maxBlock, has, Math.max(minBlock, budget), gap.end - at);
        if (length < minBlock && has >= minBlock) break;
        out.push({ courseId, date: day, start: toTime(at), minutes: length });
        left.set(courseId, has - length);
        budget -= length;
        last = courseId;
        at += length + gapAfter;
      }
    }
  });
  return out;
}

// ---------- test prep and bedtime ----------

/** Free stretches of a day inside a window, around timed things already there. */
export function freeStretches(day: string, busy: Map<string, CalItem[]>, window: { start: number; end: number }, now: Date): { start: number; end: number }[] {
  let from = window.start;
  if (day === dateKey(now)) {
    const soon = now.getHours() * 60 + now.getMinutes() + 30;
    from = Math.max(from, Math.ceil(soon / SLOT) * SLOT);
  }
  const taken = (busy.get(day) ?? [])
    .filter(isTimed)
    .map((t) => ({ start: t.start - GAP, end: t.end + GAP }))
    .sort((a, b) => a.start - b.start);
  const free: { start: number; end: number }[] = [];
  let cursor = from;
  for (const t of taken) {
    if (t.start > cursor) free.push({ start: cursor, end: Math.min(t.start, window.end) });
    cursor = Math.max(cursor, t.end);
  }
  if (cursor < window.end) free.push({ start: cursor, end: window.end });
  return free.filter((f) => f.end - f.start >= MIN_BLOCK);
}

/**
 * The evening window for planning, ending half an hour before bedtime on
 * school nights (Sunday to Thursday). A bedtime after midnight doesn't cap it.
 */
export function planWindow(day: string, window: { start: number; end: number }, bedtime?: string): { start: number; end: number } {
  if (!bedtime || !isTime(bedtime)) return window;
  const bed = toMinutes(bedtime);
  const schoolNight = schoolDaysOf().includes((parseKey(day).getDay() + 1) % 7);
  if (!schoolNight || bed < 18 * 60) return window;
  return { start: window.start, end: Math.max(window.start, Math.min(window.end, bed - 30)) };
}

export interface PrepInput {
  courses: Course[];
  now: Date;
  busy: Map<string, CalItem[]>;
  window?: { start: number; end: number };
  bedtime?: string;
  /** Study blocks already planned (a day with one for the class is skipped). */
  existing: StudyBlock[];
}

/**
 * Test prep: a short session on each of the three days before every test or
 * quiz in the next two weeks, instead of one cram the night before. Longer
 * (45 minutes) the night before and for tests worth 10% or more.
 */
export function planTestPrep({ courses, now, busy, window, bedtime, existing }: PrepInput): Omit<StudyBlock, "id">[] {
  const p = prefs();
  const prepDays = Math.min(7, Math.max(1, p.prepDays ?? 3));
  const short = Math.max(15, p.prepMinutes ?? 30);
  const inFinals = (d: string) => Boolean(p.finalsStart && d >= p.finalsStart && d <= (p.finalsEnd ?? p.finalsStart));
  const today = dateKey(now);
  const out: Omit<StudyBlock, "id">[] = [];
  const has = new Set(existing.filter((b) => b.prepFor).map((b) => `${b.prepFor}@${b.date}`));
  const taken = new Map<string, { start: number; end: number }[]>();
  for (const c of courses) {
    const weights = new Map(calculateUpcomingWeights(c, now).map((u) => [u.assignment.id, u.weight]));
    for (const a of c.assignments) {
      if (!a.dueDate || a.status === "completed" || a.dueDate <= today || daysBetween(today, a.dueDate) > 14 || !isAssessment(c, a)) continue;
      // Finals get two more days of prep.
      for (let back = inFinals(a.dueDate) ? Math.min(7, prepDays + 2) : prepDays; back >= 1; back--) {
        const day = addDays(a.dueDate, -back);
        if (day < today || has.has(`${a.id}@${day}`)) continue;
        const minutes = back === 1 || (weights.get(a.id) ?? 0) >= 10 ? short + 15 : short;
        const extra = (taken.get(day) ?? []).map((t) => ({ kind: "study", start: t.start, end: t.end }) as CalItem);
        const dayBusy = new Map(busy);
        dayBusy.set(day, [...(busy.get(day) ?? []), ...extra]);
        const dow = parseKey(day).getDay();
        const w = window ? clampToSchool(window, dow) : studyWindow(dow);
        const slot = freeStretches(day, dayBusy, planWindow(day, w, bedtime), now).find((f) => f.end - f.start >= minutes);
        if (!slot) continue;
        out.push({ courseId: c.id, date: day, start: toTime(slot.start), minutes, prepFor: a.id });
        taken.set(day, [...(taken.get(day) ?? []), { start: slot.start, end: slot.start + minutes }]);
      }
    }
  }
  return out;
}

/** Study and events that run past bedtime on school nights, by day. */
export function lateNights(byDay: Map<string, CalItem[]>, bedtime?: string): { date: string; item: TimedItem }[] {
  if (!bedtime || !isTime(bedtime)) return [];
  const bed = toMinutes(bedtime);
  if (bed < 18 * 60) return [];
  const out: { date: string; item: TimedItem }[] = [];
  for (const [date, items] of byDay) {
    if (!schoolDaysOf().includes((parseKey(date).getDay() + 1) % 7)) continue;
    for (const it of items) if (isTimed(it) && it.kind === "study" && it.end > bed) out.push({ date, item: it });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

// ---------- importing a schedule (.ics) ----------

const ICS_DAYS: Record<string, number> = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 };

/** A date or date-time from an .ics file, in local time. */
function icsWhen(value: string, params: string): { date: string; minutes: number | null } | null {
  const m = value.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?$/);
  if (!m) return null;
  if (!m[4] || /VALUE=DATE(?!-)/.test(params)) return { date: `${m[1]}-${m[2]}-${m[3]}`, minutes: null };
  if (m[7]) {
    const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]));
    return { date: dateKey(d), minutes: d.getHours() * 60 + d.getMinutes() };
  }
  return { date: `${m[1]}-${m[2]}-${m[3]}`, minutes: +m[4] * 60 + +m[5] };
}

/**
 * Events from an .ics file (a team, club or work schedule exported from
 * another calendar). Weekly and daily repeats are kept; a weekly repeat on
 * several days becomes one repeating event per day. At most 300 events.
 */
export function parseIcsEvents(text: string): Omit<CalendarEvent, "id">[] {
  const lines = text.replace(/\r\n?/g, "\n").replace(/\n[ \t]/g, "").split("\n");
  const out: Omit<CalendarEvent, "id">[] = [];
  let cur: Record<string, { params: string; value: string }> | null = null;
  for (const line of lines) {
    if (line === "BEGIN:VEVENT") cur = {};
    else if (line === "END:VEVENT" && cur) {
      const ev = cur;
      cur = null;
      const start = ev.DTSTART && icsWhen(ev.DTSTART.value, ev.DTSTART.params);
      if (!start) continue;
      const end = ev.DTEND && icsWhen(ev.DTEND.value, ev.DTEND.params);
      const title = (ev.SUMMARY?.value ?? "").replace(/\\([,;\\])/g, "$1").replace(/\\n/gi, " ").trim().slice(0, 120) || "Event";
      const notes = (ev.LOCATION?.value ?? "").replace(/\\([,;\\])/g, "$1").trim().slice(0, 200);
      const times = start.minutes !== null && end && end.minutes !== null && end.date === start.date && end.minutes > start.minutes
        ? { start: toTime(start.minutes), end: toTime(end.minutes) }
        : start.minutes !== null ? { start: toTime(start.minutes), end: toTime(Math.min(23 * 60 + 59, start.minutes + 60)) } : {};
      const base = { title, date: start.date, ...times, ...(notes ? { notes } : {}) };
      const rule = Object.fromEntries((ev.RRULE?.value ?? "").split(";").filter(Boolean).map((kv) => kv.split("=") as [string, string]));
      const until = rule.UNTIL ? icsWhen(rule.UNTIL.slice(0, 8), "VALUE=DATE")?.date : undefined;
      if (rule.FREQ === "DAILY") out.push({ ...base, repeat: "daily", ...(until ? { until } : {}) });
      else if (rule.FREQ === "WEEKLY") {
        const days = (rule.BYDAY ?? "").split(",").map((d) => ICS_DAYS[d.slice(-2)]).filter((d) => d !== undefined);
        const count = Number(rule.COUNT) || 0;
        const lastByCount = count ? addDays(start.date, Math.ceil(count / Math.max(1, days.length)) * 7 - 1) : undefined;
        const last = until ?? lastByCount;
        const startDay = parseKey(start.date).getDay();
        for (const d of days.length ? days : [startDay]) {
          const first = addDays(start.date, (d - startDay + 7) % 7);
          if (last && first > last) continue;
          out.push({ ...base, date: first, repeat: "weekly", ...(last ? { until: last } : {}) });
        }
      } else out.push(base);
      if (out.length >= 300) break;
    } else if (cur) {
      const i = line.indexOf(":");
      if (i < 0) continue;
      const [name, ...params] = line.slice(0, i).split(";");
      cur[name.toUpperCase()] = { params: params.join(";").toUpperCase(), value: line.slice(i + 1) };
    }
  }
  return out.slice(0, 300);
}

// ---------- .ics for Google and Apple Calendar ----------

const icsText = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
const icsDate = (key: string) => key.replace(/-/g, "");
const icsDateTime = (key: string, minutes: number) => `${icsDate(key)}T${toTime(minutes).replace(":", "")}00`;
const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");

/** Lines longer than 75 bytes continue on the next line after a space, as the format requires. */
function fold(line: string): string {
  const bytes = new TextEncoder().encode(line);
  if (bytes.length <= 75) return line;
  const parts: string[] = [];
  let current = "";
  let size = 0;
  for (const ch of line) {
    const n = new TextEncoder().encode(ch).length;
    if (size + n > (parts.length ? 74 : 75)) {
      parts.push(current);
      current = "";
      size = 0;
    }
    current += ch;
    size += n;
  }
  parts.push(current);
  return parts.join("\r\n ");
}

/**
 * The calendar as an .ics file: assignments due (as all-day events), your own
 * events (repeating ones as one repeating event) and planned study time.
 * Times are local "floating" times, so they show at the same clock time
 * wherever the calendar app is.
 */
export function toIcs(state: Pick<AppState, "courses" | "events" | "studyBlocks">, now: Date): string {
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//GradePace//Calendar//EN", "CALSCALE:GREGORIAN", "X-WR-CALNAME:GradePace"];
  const dtstamp = stamp(now);
  const names = new Map(state.courses.map((c) => [c.id, c.name]));
  const event = (uid: string, fields: string[]) =>
    lines.push("BEGIN:VEVENT", `UID:${uid}@gradepace`, `DTSTAMP:${dtstamp}`, ...fields, "END:VEVENT");

  for (const c of state.courses) {
    const weights = new Map(calculateUpcomingWeights(c, now).map((u) => [u.assignment.id, u.weight]));
    for (const a of c.assignments) {
      if (!a.dueDate) continue;
      const w = weights.get(a.id);
      event(`due-${a.id}`, [
        `DTSTART;VALUE=DATE:${icsDate(a.dueDate)}`,
        `DTEND;VALUE=DATE:${icsDate(addDays(a.dueDate, 1))}`,
        `SUMMARY:${icsText(`${a.status === "completed" ? "✓ " : "Due: "}${a.title} (${c.name})`)}`,
        ...(w !== undefined ? [`DESCRIPTION:${icsText(`Worth ${w.toFixed(1)}% of your ${c.name} grade.`)}`] : []),
        "TRANSP:TRANSPARENT",
      ]);
    }
  }

  for (const ev of state.events ?? []) {
    const timed = isTime(ev.start) && isTime(ev.end);
    const start = timed ? toMinutes(ev.start!) : 0;
    const end = timed ? Math.max(toMinutes(ev.end!), start + 15) : 0;
    const rule = ev.repeat
      ? [`RRULE:FREQ=${ev.repeat === "daily" ? "DAILY" : "WEEKLY"}${ev.until ? `;UNTIL=${timed ? icsDateTime(ev.until, 23 * 60 + 59) : icsDate(ev.until)}` : ""}`]
      : [];
    const skips = (ev.skip ?? []).map((k) => (timed ? `EXDATE:${icsDateTime(k, start)}` : `EXDATE;VALUE=DATE:${icsDate(k)}`));
    event(`event-${ev.id}`, [
      ...(timed
        ? [`DTSTART:${icsDateTime(ev.date, start)}`, `DTEND:${icsDateTime(ev.date, end)}`]
        : [`DTSTART;VALUE=DATE:${icsDate(ev.date)}`, `DTEND;VALUE=DATE:${icsDate(addDays(ev.date, 1))}`]),
      ...rule,
      ...skips,
      `SUMMARY:${icsText(ev.title)}`,
      ...(ev.notes ? [`DESCRIPTION:${icsText(ev.notes)}`] : []),
    ]);
  }

  for (const b of state.studyBlocks ?? []) {
    const name = names.get(b.courseId);
    if (!name) continue;
    const start = toMinutes(b.start);
    event(`study-${b.id}`, [
      `DTSTART:${icsDateTime(b.date, start)}`,
      `DTEND:${icsDateTime(b.date, Math.min(start + b.minutes, 24 * 60 - 1))}`,
      `SUMMARY:${icsText(`Study: ${name}`)}`,
    ]);
  }

  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}

// ---------- checking saved data ----------

const MAX_EVENTS = 500;
const MAX_BLOCKS = 300;
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;
const str = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");
const hueOf = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? ((Math.round(v) % 360) + 360) % 360 : undefined);

export const sanitizeHue = hueOf;

/** Keeps only well-formed events and study blocks from saved data, with caps. */
export function sanitizeCalendar(data: Record<string, unknown>, courseIds: Set<string>): Pick<AppState, "events" | "studyBlocks"> {
  const events: CalendarEvent[] = (Array.isArray(data.events) ? data.events.slice(0, MAX_EVENTS) : [])
    .filter(isObj)
    .filter((e) => str(e.id, 80) && str(e.title, 120).trim() && isDateKey(e.date))
    .map((e) => {
      const timed = isTime(e.start) && isTime(e.end);
      const repeat = e.repeat === "daily" || e.repeat === "weekly" ? e.repeat : undefined;
      const skip = repeat && Array.isArray(e.skip) ? e.skip.filter(isDateKey).slice(0, 200) : [];
      const hue = hueOf(e.hue);
      const courseId = str(e.courseId, 80);
      const notes = str(e.notes, 1000).trim();
      return {
        id: str(e.id, 80),
        title: str(e.title, 120).trim(),
        date: e.date as string,
        ...(timed ? { start: e.start as string, end: e.end as string } : {}),
        ...(repeat ? { repeat } : {}),
        ...(repeat && isDateKey(e.until) && e.until >= (e.date as string) ? { until: e.until } : {}),
        ...(skip.length ? { skip } : {}),
        ...(hue !== undefined ? { hue } : {}),
        ...(courseIds.has(courseId) ? { courseId } : {}),
        ...(notes ? { notes } : {}),
      };
    });
  const studyBlocks: StudyBlock[] = (Array.isArray(data.studyBlocks) ? data.studyBlocks.slice(-MAX_BLOCKS) : [])
    .filter(isObj)
    .filter((b) => str(b.id, 80) && courseIds.has(str(b.courseId, 80)) && isDateKey(b.date) && isTime(b.start))
    .filter((b) => typeof b.minutes === "number" && b.minutes >= 5)
    .map((b) => ({
      id: str(b.id, 80),
      courseId: str(b.courseId, 80),
      date: b.date as string,
      start: b.start as string,
      minutes: Math.min(8 * 60, Math.round(b.minutes as number)),
      ...(str(b.prepFor, 80) ? { prepFor: str(b.prepFor, 80) } : {}),
    }));
  return { ...(events.length ? { events } : {}), ...(studyBlocks.length ? { studyBlocks } : {}) };
}
