/**
 * Cross-class views built on the grade engine: everything due soon in one
 * list, how a freshly logged grade changed things, and today's study blocks.
 */
import {
  calculateTargetRequirements, calculateUpcomingWeights, type StudyAllocation,
  type TargetRequirements, type UpcomingWeight,
} from "./gradeEngine.ts";
import { assignmentPercent, parseLocalDate } from "./gradeEngine.ts";
import { startOfWeek } from "./study.ts";
import type { Course, StudySession } from "./types.ts";

export interface DueItem extends UpcomingWeight {
  courseId: string;
  courseName: string;
}

/**
 * Ungraded work from every class that is overdue or due within `days` days,
 * soonest first (heavier first on the same day).
 */
export function dueAcrossCourses(courses: Course[], now: Date, days = 14): DueItem[] {
  const out: DueItem[] = [];
  for (const c of courses) {
    for (const u of calculateUpcomingWeights(c, now)) {
      if (u.daysUntil === null || u.daysUntil > days) continue;
      out.push({ ...u, courseId: c.id, courseName: c.name });
    }
  }
  return out.sort((a, b) => (a.daysUntil as number) - (b.daysUntil as number) || b.weight - a.weight);
}

export type GradeMood = "great" | "steady" | "rough" | "out-of-reach";

export interface GradeReaction {
  courseId: string;
  assignmentTitle: string;
  /** Score on the assignment, in percent. */
  percent: number;
  mood: GradeMood;
  before: TargetRequirements;
  after: TargetRequirements;
}

/**
 * How a grade changes a class. `rough` means it came in under what you needed
 * (so the bar for the rest went up); `out-of-reach` means the target is now
 * mathematically gone; `great` means it beat what you needed by 5+ points.
 */
export function gradeReaction(
  course: Course, assignmentId: string, earned: number, possible?: number,
): GradeReaction | null {
  const a = course.assignments.find((x) => x.id === assignmentId);
  const outOf = possible ?? a?.pointsPossible ?? 0;
  if (!a || !(outOf > 0)) return null;
  const before = calculateTargetRequirements(course);
  const after = calculateTargetRequirements({
    ...course,
    assignments: course.assignments.map((x) =>
      x.id === assignmentId ? { ...x, pointsEarned: earned, pointsPossible: outOf, status: "completed" } : x,
    ),
  });
  const percent = (earned / outOf) * 100;
  const needed = before.requiredAverage;
  let mood: GradeMood;
  if (after.status === "IMPOSSIBLE" && before.status !== "IMPOSSIBLE") mood = "out-of-reach";
  else if (needed !== null && percent + 0.05 < needed) mood = "rough";
  else if (needed === null || percent >= needed + 5) mood = "great";
  else mood = "steady";
  return { courseId: course.id, assignmentTitle: a.title, percent, mood, before, after };
}

export interface StudyBlock {
  courseId: string;
  courseName: string;
  minutes: number;
}

/** Days left in the week (Monday to Sunday), today included: 7 on Monday, 1 on Sunday. */
export function daysLeftInWeek(now: Date): number {
  const start = startOfWeek(now);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const gone = Math.round((today.getTime() - start.getTime()) / 86_400_000);
  return Math.max(1, 7 - gone);
}

/**
 * Today's share of each class's remaining hours: what's still unstudied this
 * week, spread evenly over the days left, rounded up to 15 minutes. Classes
 * already done for the week are left out. Biggest block first.
 */
export function todaysBlocks(
  allocations: StudyAllocation[], studiedMinutes: Map<string, number>, now: Date,
): StudyBlock[] {
  const days = daysLeftInWeek(now);
  return allocations
    .map((a) => {
      const left = a.hours * 60 - (studiedMinutes.get(a.courseId) ?? 0);
      const minutes = left <= 0 ? 0 : Math.ceil(left / days / 15) * 15;
      return { courseId: a.courseId, courseName: a.courseName, minutes };
    })
    .filter((b) => b.minutes > 0)
    .sort((a, b) => b.minutes - a.minutes);
}

/** 45 → "45 min", 90 → "1 hr 30 min", 60 → "1 hr". */
export function formatMinutes(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} hr` : `${h} hr ${m} min`;
}

/** Ungraded work whose due date has passed, most overdue first. */
export function pastDue(courses: Course[], now: Date): DueItem[] {
  const out: DueItem[] = [];
  for (const c of courses) {
    for (const u of calculateUpcomingWeights(c, now)) {
      if (u.daysUntil !== null && u.daysUntil < 0) out.push({ ...u, courseId: c.id, courseName: c.name });
    }
  }
  return out.sort((a, b) => (a.daysUntil as number) - (b.daysUntil as number) || b.weight - a.weight);
}

export interface WeekRecap {
  /** Monday of this week, `YYYY-MM-DD` (a key for "already celebrated"). */
  weekKey: string;
  studiedMinutes: number;
  lastWeekMinutes: number;
  /** Work due this week (Monday to Sunday) and how much of it is graded or done. */
  dueThisWeek: number;
  doneThisWeek: number;
  allDone: boolean;
  /** Grades on work due this week. */
  gradedCount: number;
  averagePercent: number | null;
  best: { title: string; courseName: string; percent: number } | null;
}

const ymd = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** A gentle look at the week: time studied, work done, grades in, one win. */
export function weekRecap(courses: Course[], sessions: StudySession[], now: Date): WeekRecap {
  const start = startOfWeek(now);
  const end = new Date(start);
  end.setDate(end.getDate() + 7);
  const lastStart = new Date(start);
  lastStart.setDate(lastStart.getDate() - 7);

  let studiedMinutes = 0;
  let lastWeekMinutes = 0;
  for (const x of sessions) {
    const t = Date.parse(x.startedAt);
    if (t >= start.getTime() && t < end.getTime()) studiedMinutes += x.minutes;
    else if (t >= lastStart.getTime() && t < start.getTime()) lastWeekMinutes += x.minutes;
  }

  let dueThisWeek = 0;
  let doneThisWeek = 0;
  const grades: number[] = [];
  let best: WeekRecap["best"] = null;
  for (const c of courses) {
    for (const a of c.assignments) {
      const due = a.dueDate ? parseLocalDate(a.dueDate) : null;
      if (!due || due < start || due >= end || !(a.pointsPossible > 0)) continue;
      dueThisWeek++;
      const pct = assignmentPercent(a);
      if (a.status === "completed" || pct !== null) doneThisWeek++;
      if (pct !== null) {
        grades.push(pct);
        if (!best || pct > best.percent) best = { title: a.title, courseName: c.name, percent: pct };
      }
    }
  }

  return {
    weekKey: ymd(start),
    studiedMinutes,
    lastWeekMinutes,
    dueThisWeek,
    doneThisWeek,
    allDone: dueThisWeek > 0 && doneThisWeek === dueThisWeek,
    gradedCount: grades.length,
    averagePercent: grades.length ? grades.reduce((s, g) => s + g, 0) / grades.length : null,
    best,
  };
}
