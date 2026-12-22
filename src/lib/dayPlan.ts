/**
 * A day the way a student plans it: what has to get done, then what the day looks
 * like (school as one block, practice, study, and the free time in between).
 * Pure: no React, no browser APIs.
 */
import {
  addDays, courseHues, dateKey, freeStretches, isTimed, parseKey, planWindow, toTime, type CalItem, type TimedItem,
} from "./calendar.ts";
import { calculateUpcomingWeights } from "./gradeEngine.ts";
import { prefs, studyWindow } from "./prefs.ts";
import { isAssessment } from "./school.ts";
import type { Course, StudyBlock } from "./types.ts";

// ---------- things to do ----------

export interface Todo {
  /** Unique in a list. */
  key: string;
  courseId: string;
  assignmentId: string;
  /** Set for one step of a bigger assignment. */
  stepId?: string;
  title: string;
  /** For a step: the assignment it belongs to. */
  of?: string;
  course: string;
  hue: number;
  /** The day it's due (a late step moves to today). */
  date: string;
  done: boolean;
  /** Has a grade, so it can't be un-checked. */
  graded: boolean;
  /** A test or quiz: you study for it, you don't hand it in. */
  test: boolean;
  /** Share of the final grade in percent, when known. */
  weight: number | null;
}

/** Everything due from `from` to `to` (inclusive) in every class, by day, then tests first, then what counts most. */
export function todosBetween(courses: Course[], from: string, to: string, now: Date): Todo[] {
  const today = dateKey(now);
  const hues = courseHues(courses);
  const out: (Todo & { size: number })[] = [];
  for (const c of courses) {
    const weights = new Map(calculateUpcomingWeights(c, now).map((u) => [u.assignment.id, u.weight]));
    const base = { courseId: c.id, course: c.name, hue: hues.get(c.id)! };
    // How much it counts whether or not it's done, so checking something off never moves it.
    const size = (a: Course["assignments"][number]) => {
      const points = c.assignments.filter((x) => x.categoryId === a.categoryId).reduce((n, x) => n + x.pointsPossible, 0);
      return ((c.categories.find((k) => k.id === a.categoryId)?.weight ?? 0) * a.pointsPossible) / Math.max(1, points);
    };
    for (const a of c.assignments) {
      if (a.status === "upcoming" || a.dueDate === null || a.dueDate >= today) {
        for (const s of a.steps ?? []) {
          if (!s.date) continue;
          // A step you haven't got to yet stays on today's list instead of disappearing.
          const date = !s.done && s.date < today && a.status === "upcoming" ? today : s.date;
          if (date < from || date > to) continue;
          out.push({ ...base, key: `${a.id}/${s.id}`, assignmentId: a.id, stepId: s.id, title: s.title, of: a.title, date, done: s.done || a.status === "completed", graded: false, test: false, weight: null, size: 0 });
        }
      }
      if (!a.dueDate || a.dueDate < from || a.dueDate > to) continue;
      out.push({
        ...base, key: a.id, assignmentId: a.id, title: a.title, date: a.dueDate, done: a.status === "completed", graded: a.pointsEarned !== null,
        test: isAssessment(c, a), weight: weights.get(a.id) ?? null, size: size(a),
      });
    }
  }
  return out
    .sort((a, b) => a.date.localeCompare(b.date) || Number(b.test) - Number(a.test) || b.size - a.size || a.title.localeCompare(b.title))
    .map((t) => {
      const todo: Todo & { size?: number } = t;
      delete todo.size;
      return todo;
    });
}

/** Work whose day has passed with nothing turned in and no grade, oldest first. */
export const lateTodos = (courses: Course[], now: Date): Todo[] =>
  todosBetween(courses, "0000-01-01", addDays(dateKey(now), -1), now).filter((t) => !t.done && !t.stepId);

/** What to get done on `day`: what's due that day, and what's due the day after (that's tonight's homework). */
export function todosFor(courses: Course[], day: string, now: Date): Todo[] {
  return todosBetween(courses, day, addDays(day, 1), now).filter((t) => t.date === day || !t.stepId);
}

// ---------- the day, top to bottom ----------

export type ClassItem = Extract<CalItem, { kind: "class" }>;

export type Slot =
  | { kind: "school"; start: number; end: number; classes: ClassItem[] }
  | { kind: "item"; start: number; end: number; item: TimedItem }
  | { kind: "focus"; start: number; end: number; id: string }
  | { kind: "free"; start: number; end: number };

/** Classes with less than this between them are one stretch of school. */
const PERIOD_GAP = 75;
/** Shorter gaps than this aren't free time. */
const MIN_FREE = 20;
const DAY_START = 6 * 60;
const DEFAULT_BED = 22 * 60;

export interface DayLineInput {
  items: CalItem[];
  /** Minutes after midnight, when `items` is today's list. */
  nowMin?: number;
  /** "HH:MM" */
  bedtime?: string;
  /** Focus times that repeat, on this day. */
  focus?: { id: string; start: number; end: number }[];
}

/** When the day's free time ends: bedtime, or 10 PM. A bedtime after midnight counts as the end of the day. */
export function bedMinute(bedtime?: string): number {
  if (!bedtime) return DEFAULT_BED;
  const m = Number(bedtime.slice(0, 2)) * 60 + Number(bedtime.slice(3, 5));
  return m >= 18 * 60 ? m : 24 * 60 - 1;
}

export function dayLine({ items, nowMin, bedtime, focus = [] }: DayLineInput): Slot[] {
  const timed = items.filter(isTimed);
  const busy: Exclude<Slot, { kind: "free" }>[] = [];
  let run: ClassItem[] = [];
  const close = () => {
    if (run.length === 1) busy.push({ kind: "item", start: run[0].start, end: run[0].end, item: run[0] });
    else if (run.length) busy.push({ kind: "school", start: run[0].start, end: Math.max(...run.map((c) => c.end)), classes: run });
    run = [];
  };
  for (const c of timed.filter((i): i is ClassItem => i.kind === "class").sort((a, b) => a.start - b.start)) {
    if (run.length && c.start - Math.max(...run.map((r) => r.end)) > PERIOD_GAP) close();
    run.push(c);
  }
  close();
  for (const i of timed) if (i.kind !== "class") busy.push({ kind: "item", start: i.start, end: i.end, item: i });
  for (const f of focus) busy.push({ kind: "focus", ...f });
  busy.sort((a, b) => a.start - b.start || b.end - a.end);

  const bed = bedMinute(bedtime);
  const from = nowMin === undefined ? null : Math.ceil(nowMin / 5) * 5;
  const out: Slot[] = [];
  const free = (a: number, b: number) => {
    const start = from === null ? a : Math.max(a, from);
    if (Math.min(b, bed) - start >= MIN_FREE) out.push({ kind: "free", start, end: Math.min(b, bed) });
  };
  // Before the first thing: only today, from now on (nobody plans the morning before a 7 AM bus).
  let end = from !== null && from >= DAY_START ? from : busy.length ? busy[0].start : 9 * 60;
  for (const b of busy) {
    if (b.start > end) free(end, b.start);
    out.push(b);
    end = Math.max(end, b.end);
  }
  free(end, 24 * 60);
  return out;
}

// ---------- fitting the list into the day ----------

/** How long to set aside: more for a test or something that counts a lot. */
export const minutesFor = (t: Pick<Todo, "test" | "weight">): number => {
  const p = prefs();
  const want = t.test || (t.weight ?? 0) >= 5 ? (p.prepMinutes ?? 30) + 15 : 30;
  return Math.min(want, Math.max(15, p.blockMinutes ?? 60));
};

/** A study block for each thing on the list that doesn't have one yet, in the day's free time after school. */
export function fitTodos(todos: Todo[], day: string, busy: Map<string, CalItem[]>, blocks: StudyBlock[], now: Date, bedtime?: string): Omit<StudyBlock, "id">[] {
  const planned = new Set(blocks.filter((b) => b.date === day && b.prepFor).map((b) => b.prepFor!));
  const window = planWindow(day, studyWindow(parseKey(day).getDay()), bedtime);
  const taken = [...(busy.get(day) ?? [])];
  const out: Omit<StudyBlock, "id">[] = [];
  for (const t of todos) {
    // Handing in or taking something due today is part of the school day once it's past; a test today is too late to study for tonight.
    if (t.done || planned.has(t.assignmentId) || (t.test && t.date === day)) continue;
    const minutes = minutesFor(t);
    const gap = freeStretches(day, new Map([[day, taken]]), window, now).find((f) => f.end - f.start >= minutes);
    if (!gap) continue;
    planned.add(t.assignmentId);
    out.push({ courseId: t.courseId, date: day, start: toTime(gap.start), minutes, prepFor: t.assignmentId });
    taken.push({ kind: "study", id: t.key, courseId: t.courseId, title: "", date: day, start: gap.start, end: gap.start + minutes, hue: 0 });
  }
  return out;
}
