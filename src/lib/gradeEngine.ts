/**
 * GradePace deterministic math engine.
 *
 * Pure functions only: no I/O, no globals, no clock access. Anything
 * time-dependent takes `now` as an argument so results are reproducible in
 * tests. No LLM is involved in any number produced here.
 *
 * MODEL
 * -----
 * A course is a set of weighted categories. Within a category every
 * assignment counts in proportion to its points, so
 *
 *   category score = kept points earned / kept points possible
 *
 * The share of a category that is already "locked in" is the completed
 * points over all points currently listed in it (completed + upcoming).
 * A category with nothing listed yet is treated as entirely remaining; a
 * category with graded work and nothing upcoming is treated as finished.
 *
 *   current grade   = Σ(weight × score) / Σ(weight)   over categories with grades
 *   earned          = Σ(weight × lockedFraction × score)
 *   remaining       = Σ(weight × (1 − lockedFraction))
 *   required avg    = (target × totalWeight/100 − earned) / remaining
 *   max achievable  = (earned + remaining) / totalWeight
 *
 * Category weights that do not sum to 100 are normalised by their total.
 */

import { countMissingAsZero, letterAndPoints } from "./prefs.ts";
import type { Assignment, Category, Course } from "./types.ts";

export type CourseStatus = "ON_TRACK" | "STRETCH" | "IMPOSSIBLE";

export const UPCOMING_WINDOW_DAYS = 14;

/** Tunable weights of the study-priority score. */
export const PRIORITY_WEIGHTS = {
  /** Every active course gets this floor so nothing is starved to zero. */
  base: 1,
  /** Per percentage point of (required − current). */
  gradeGap: 0.12,
  /** The gap is capped so one hopeless course cannot swallow the week. */
  gradeGapCap: 30,
  /** Per percentage point of course weight due within the window. */
  upcomingWeight: 0.05,
  /** multiplier = difficultyBase + difficultyStep × rating  → 0.85 … 1.45 */
  difficultyBase: 0.7,
  difficultyStep: 0.15,
} as const;

const EPS = 1e-9;

export function roundTo(value: number, decimals = 1): number {
  const f = 10 ** decimals;
  return Math.round((value + Number.EPSILON) * f) / f;
}

function isGraded(a: Assignment): boolean {
  return (
    a.status === "completed" &&
    a.pointsEarned !== null &&
    Number.isFinite(a.pointsEarned) &&
    a.pointsPossible > 0
  );
}

function isUpcoming(a: Assignment): boolean {
  return a.status === "upcoming" && a.pointsPossible > 0;
}

/** Score of one graded assignment in percent, or null if ungraded. */
export function assignmentPercent(a: Assignment): number | null {
  if (!isGraded(a)) return null;
  return ((a.pointsEarned as number) / a.pointsPossible) * 100;
}

/** Parse `YYYY-MM-DD` as a local calendar date. */
export function parseLocalDate(iso: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Whole calendar days from `now` to the due date (negative = overdue). */
export function daysUntil(dueDate: string | null, now: Date): number | null {
  if (!dueDate) return null;
  const due = parseLocalDate(dueDate);
  if (!due) return null;
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((due.getTime() - today.getTime()) / 86_400_000);
}

export interface CategoryResult {
  categoryId: string;
  name: string;
  weight: number;
  /** Score on graded work after drops, in percent. Null if nothing graded. */
  currentScore: number | null;
  /** Ids of graded assignments currently being dropped. */
  droppedIds: string[];
  gradedCount: number;
  upcomingCount: number;
  /** 0–1: share of this category that is already locked in. */
  lockedFraction: number;
  /** Percentage points of the final grade already earned here. */
  earnedPoints: number;
  /** Percentage points of the final grade still undecided here. */
  remainingPoints: number;
  /** Total points the category is graded out of (kept graded + upcoming). */
  projectedPossible: number;
}

/**
 * Per-category breakdown, applying the "drop lowest N" rule.
 *
 * Two drop counts are used:
 *  - for the *current* score we never drop the only graded item, so a single
 *    bad quiz still shows up in today's grade;
 *  - for *projections* we may drop every graded item as long as at least one
 *    assignment (graded or upcoming) is left to carry the category.
 */
export function calculateCategoryResult(
  category: Category,
  assignments: Assignment[],
): CategoryResult {
  const mine = assignments.filter((a) => a.categoryId === category.id);
  const graded = mine
    .filter(isGraded)
    .sort((a, b) => (assignmentPercent(a) as number) - (assignmentPercent(b) as number));
  const upcoming = mine.filter(isUpcoming);
  const drop = Math.max(0, Math.floor(category.dropLowest || 0));
  const weight = Math.max(0, category.weight || 0);

  const dropNow = Math.min(drop, Math.max(0, graded.length - 1));
  const keptNow = graded.slice(dropNow);
  const nowEarned = keptNow.reduce((s, a) => s + (a.pointsEarned as number), 0);
  const nowPossible = keptNow.reduce((s, a) => s + a.pointsPossible, 0);

  const dropProjected = Math.min(
    drop,
    graded.length,
    Math.max(0, graded.length + upcoming.length - 1),
  );
  const kept = graded.slice(dropProjected);
  const keptEarned = kept.reduce((s, a) => s + (a.pointsEarned as number), 0);
  const keptPossible = kept.reduce((s, a) => s + a.pointsPossible, 0);
  const upcomingPossible = upcoming.reduce((s, a) => s + a.pointsPossible, 0);
  const projectedPossible = keptPossible + upcomingPossible;

  const lockedFraction = projectedPossible > 0 ? keptPossible / projectedPossible : 0;
  const keptScore = keptPossible > 0 ? keptEarned / keptPossible : 0;

  return {
    categoryId: category.id,
    name: category.name,
    weight,
    currentScore: nowPossible > 0 ? (nowEarned / nowPossible) * 100 : null,
    droppedIds: graded.slice(0, dropNow).map((a) => a.id),
    gradedCount: graded.length,
    upcomingCount: upcoming.length,
    lockedFraction,
    earnedPoints: weight * lockedFraction * keptScore,
    remainingPoints: weight * (1 - lockedFraction),
    projectedPossible,
  };
}

export interface TargetRequirements {
  courseId: string;
  targetGrade: number;
  /** Weighted grade on graded work only, normalised by graded category weights. */
  currentGrade: number | null;
  /**
   * Exact average (%) needed across all remaining work to finish on target.
   * 0 when the target is already secured; null when no work remains.
   */
  requiredAverage: number | null;
  status: CourseStatus;
  /** Final grade if every remaining point is earned. */
  maxAchievable: number;
  /** Final grade if every remaining point is lost. */
  minAchievable: number;
  /** max(0, requiredAverage − currentGrade). Drives study urgency. */
  gradeGap: number;
  /** Share of the final grade (0–100) that is still undecided. */
  remainingWeight: number;
  /** Share of the final grade (0–100) that is locked in. */
  completedWeight: number;
  /** True when the target is met even with zeros on everything left. */
  targetSecured: boolean;
  categories: CategoryResult[];
}

/**
 * Late work, realistically. Returns the assignment as the grade math should
 * see it, and whether to ask the student "is this really missing?".
 *
 * - Canvas's automatic grade for missing work (its "missing" policy) on
 *   something that can't be handed in on Canvas (on paper, in class, nothing
 *   to submit, another tool) doesn't count until you say it really is missing.
 * - With "count missing work as 0" on, past-due work with no grade counts as 0
 *   only when it's realistic: handed in online and Canvas marks it missing, or
 *   you said yes. Work Canvas says was turned in waits for its grade. Anything
 *   else (paper, in-class, no submission, your own assignments) asks first.
 */
export function lateCheck(
  a: Assignment,
  today: string,
  countMissing: boolean,
): { assignment: Assignment; ask: "canvas-grade" | "no-grade" | null } {
  const online = a.submit === "online";
  if (a.autoGrade && a.pointsEarned !== null && !online) {
    if (a.missing === "yes") return { assignment: a, ask: null };
    return { assignment: { ...a, pointsEarned: null, status: "upcoming" }, ask: a.missing === "no" ? null : "canvas-grade" };
  }
  const late = a.status === "upcoming" && a.pointsEarned === null && a.pointsPossible > 0 && a.dueDate !== null && a.dueDate < today;
  if (!countMissing || !late || a.submitted || a.missing === "no") return { assignment: a, ask: null };
  if (a.missing === "yes" || (online && a.canvasMissing)) {
    return { assignment: { ...a, status: "completed", pointsEarned: 0 }, ask: null };
  }
  return { assignment: a, ask: "no-grade" };
}

function withMissing(assignments: Assignment[]): Assignment[] {
  const { on, today } = countMissingAsZero();
  return assignments.map((a) => lateCheck(a, today, on).assignment);
}

export interface MissingQuestion {
  courseId: string;
  courseName: string;
  assignment: Assignment;
  /** Canvas gave it a missing-work grade, or it's just past due with no grade. */
  reason: "canvas-grade" | "no-grade";
}

/** Late work across all classes that needs a yes / no before it counts, oldest first. */
export function missingQuestions(courses: Course[]): MissingQuestion[] {
  const { on, today } = countMissingAsZero();
  const out: MissingQuestion[] = [];
  for (const c of courses) {
    for (const a of c.assignments) {
      const { ask } = lateCheck(a, today, on);
      if (ask) out.push({ courseId: c.id, courseName: c.name, assignment: a, reason: ask });
    }
  }
  return out.sort((x, y) => (x.assignment.dueDate ?? "").localeCompare(y.assignment.dueDate ?? ""));
}

/** The live "what you need" calculation for one course. */
export function calculateTargetRequirements(course: Course): TargetRequirements {
  const assignments = withMissing(course.assignments);
  const categories = course.categories.map((c) =>
    calculateCategoryResult(c, assignments),
  );
  const totalWeight = categories.reduce((s, c) => s + c.weight, 0);
  const target = course.targetGrade;

  const gradedCats = categories.filter((c) => c.currentScore !== null);
  const gradedWeight = gradedCats.reduce((s, c) => s + c.weight, 0);
  const currentGrade =
    gradedWeight > 0
      ? gradedCats.reduce((s, c) => s + c.weight * (c.currentScore as number), 0) /
        gradedWeight
      : null;

  const base: Omit<
    TargetRequirements,
    "requiredAverage" | "status" | "maxAchievable" | "minAchievable" | "gradeGap" |
    "remainingWeight" | "completedWeight" | "targetSecured"
  > = { courseId: course.id, targetGrade: target, currentGrade, categories };

  if (totalWeight <= 0) {
    return {
      ...base,
      requiredAverage: null,
      status: "ON_TRACK",
      maxAchievable: 100,
      minAchievable: 0,
      gradeGap: 0,
      remainingWeight: 0,
      completedWeight: 0,
      targetSecured: false,
    };
  }

  // Normalise so weights that do not total 100 still yield a 0–100 scale.
  const scale = 100 / totalWeight;
  const earned = categories.reduce((s, c) => s + c.earnedPoints, 0) * scale;
  const remaining = categories.reduce((s, c) => s + c.remainingPoints, 0) * scale;
  const maxAchievable = earned + remaining;
  const minAchievable = earned;

  if (remaining <= EPS) {
    // Nothing left to influence: the grade is final.
    const final = earned;
    return {
      ...base,
      requiredAverage: null,
      status: final + EPS >= target ? "ON_TRACK" : "IMPOSSIBLE",
      maxAchievable: final,
      minAchievable: final,
      gradeGap: 0,
      remainingWeight: 0,
      completedWeight: 100,
      targetSecured: final + EPS >= target,
    };
  }

  const rawRequired = ((target - earned) / remaining) * 100;
  const targetSecured = rawRequired <= EPS;
  const requiredAverage = Math.max(0, rawRequired);

  let status: CourseStatus;
  if (requiredAverage > 100 + EPS) status = "IMPOSSIBLE";
  else if (currentGrade === null) status = "ON_TRACK"; // nothing lost yet
  else status = requiredAverage <= currentGrade + EPS ? "ON_TRACK" : "STRETCH";

  return {
    ...base,
    requiredAverage,
    status,
    maxAchievable,
    minAchievable,
    gradeGap: currentGrade === null ? 0 : Math.max(0, requiredAverage - currentGrade),
    remainingWeight: remaining,
    completedWeight: 100 - remaining,
    targetSecured,
  };
}

export interface UpcomingWeight {
  assignment: Assignment;
  categoryName: string;
  /** Share of the final course grade this assignment carries, in percent. */
  weight: number;
  /** Null when the assignment has no due date. */
  daysUntil: number | null;
}

/** Final-grade weight of every upcoming assignment in a course. */
export function calculateUpcomingWeights(course: Course, now: Date): UpcomingWeight[] {
  const totalWeight = course.categories.reduce((s, c) => s + Math.max(0, c.weight || 0), 0);
  if (totalWeight <= 0) return [];
  const scale = 100 / totalWeight;
  const out: UpcomingWeight[] = [];
  const assignments = withMissing(course.assignments);
  for (const category of course.categories) {
    const result = calculateCategoryResult(category, assignments);
    if (result.projectedPossible <= 0) continue;
    for (const a of assignments) {
      if (a.categoryId !== category.id || !isUpcoming(a)) continue;
      out.push({
        assignment: a,
        categoryName: category.name,
        weight: ((result.weight * a.pointsPossible) / result.projectedPossible) * scale,
        daysUntil: daysUntil(a.dueDate, now),
      });
    }
  }
  return out.sort(
    (a, b) => (a.daysUntil ?? Infinity) - (b.daysUntil ?? Infinity) || b.weight - a.weight,
  );
}

export interface StudyAllocation {
  courseId: string;
  courseName: string;
  /** Allocated hours, a multiple of 0.5. */
  hours: number;
  /** 0–1 share of the weekly budget. */
  share: number;
  priority: number;
  status: CourseStatus;
  factors: {
    /** max(0, required − current), percentage points. */
    gradeGap: number;
    /** Total course weight (%) due within the next 14 days (incl. overdue). */
    upcomingWeight: number;
    difficultyMultiplier: number;
  };
  /** The single most pressing assignment in the window, if any. */
  topAssignment: UpcomingWeight | null;
  explanation: string;
}

export interface StudyPlan {
  budget: number;
  totalAllocated: number;
  allocations: StudyAllocation[];
}

function fmtHours(h: number): string {
  return `${Number.isInteger(h) ? h : h.toFixed(1)} ${h === 1 ? "hr" : "hrs"}`;
}

function fmtPct(n: number): string {
  const r = roundTo(n, 1);
  return `${Number.isInteger(r) ? r : r.toFixed(1)}%`;
}

export function describeDue(days: number | null): string {
  if (days === null) return "no due date";
  if (days < -1) return `overdue by ${-days} days`;
  if (days === -1) return "overdue by 1 day";
  if (days === 0) return "due today";
  if (days === 1) return "due tomorrow";
  return `due in ${days} days`;
}

function explain(
  hours: number,
  req: TargetRequirements,
  top: UpcomingWeight | null,
): string {
  const parts: string[] = [];
  if (top) {
    parts.push(
      `${top.assignment.title} (${fmtPct(top.weight)} weight) ${describeDue(top.daysUntil)}`,
    );
  }
  const target = fmtPct(req.targetGrade);
  if (req.requiredAverage === null) {
    parts.push("no graded work remaining");
  } else if (req.status === "IMPOSSIBLE") {
    parts.push(
      `${target} target is out of reach (max ${fmtPct(req.maxAchievable)}), so every remaining point counts`,
    );
  } else if (req.targetSecured) {
    parts.push(`${target} target already secured`);
  } else if (req.status === "STRETCH") {
    parts.push(`need ${fmtPct(req.requiredAverage)} average to hit your ${target} target`);
  } else {
    parts.push(
      `on track, needing ${fmtPct(req.requiredAverage)} average for your ${target} target`,
    );
  }
  if (!top && req.requiredAverage !== null) {
    parts.push(`nothing major due in the next ${UPCOMING_WINDOW_DAYS} days`);
  }
  return `${fmtHours(hours)} — ${parts.join(" + ")}`;
}

/**
 * Split a weekly study budget across courses.
 *
 *   priority = (base + gapWeight × min(gap, cap) + pressureWeight × upcoming%)
 *              × difficultyMultiplier
 *
 * Hours are proportional to priority and rounded to the nearest half hour
 * with the largest-remainder method, so they always sum exactly to the
 * budget. Courses with no remaining graded work receive zero.
 */
export function allocateWeeklyStudyHours(
  courses: Course[],
  weeklyStudyBudget: number,
  now: Date,
): StudyPlan {
  const W = PRIORITY_WEIGHTS;
  const rows = courses.map((course) => {
    const req = calculateTargetRequirements(course);
    const inWindow = calculateUpcomingWeights(course, now).filter(
      (u) => u.daysUntil !== null && u.daysUntil <= UPCOMING_WINDOW_DAYS,
    );
    const upcomingWeight = inWindow.reduce((s, u) => s + u.weight, 0);
    const topAssignment =
      inWindow.length > 0 ? inWindow.reduce((a, b) => (b.weight > a.weight ? b : a)) : null;
    const difficulty = Math.min(5, Math.max(1, course.difficulty || 3));
    const difficultyMultiplier = W.difficultyBase + W.difficultyStep * difficulty;
    const active = req.remainingWeight > EPS;
    const priority = active
      ? (W.base +
          W.gradeGap * Math.min(req.gradeGap, W.gradeGapCap) +
          W.upcomingWeight * upcomingWeight) *
        difficultyMultiplier
      : 0;
    return { course, req, upcomingWeight, topAssignment, difficultyMultiplier, priority };
  });

  const totalPriority = rows.reduce((s, r) => s + r.priority, 0);
  const budget = Math.max(0, weeklyStudyBudget);
  const units = Math.round(budget * 2); // half-hour blocks
  const exact = rows.map((r) => (totalPriority > 0 ? (units * r.priority) / totalPriority : 0));
  const blocks = exact.map(Math.floor);
  let leftover = totalPriority > 0 ? units - blocks.reduce((s, b) => s + b, 0) : 0;
  const order = exact
    .map((e, i) => ({ i, frac: e - Math.floor(e), priority: rows[i].priority }))
    .filter((o) => o.priority > 0)
    .sort((a, b) => b.frac - a.frac || b.priority - a.priority || a.i - b.i);
  for (let k = 0; leftover > 0 && order.length > 0; k = (k + 1) % order.length, leftover--) {
    blocks[order[k].i] += 1;
  }

  const allocations: StudyAllocation[] = rows.map((r, i) => {
    const hours = blocks[i] / 2;
    return {
      courseId: r.course.id,
      courseName: r.course.name,
      hours,
      share: units > 0 ? blocks[i] / units : 0,
      priority: r.priority,
      status: r.req.status,
      factors: {
        gradeGap: r.req.gradeGap,
        upcomingWeight: r.upcomingWeight,
        difficultyMultiplier: r.difficultyMultiplier,
      },
      topAssignment: r.topAssignment,
      explanation: explain(hours, r.req, r.topAssignment),
    };
  });

  return {
    budget,
    totalAllocated: allocations.reduce((s, a) => s + a.hours, 0),
    allocations,
  };
}

/** Letter and GPA points for a percent, by the school's scale in Settings (a standard 4.0 table by default). */
export function percentToGpa(percent: number): { points: number; letter: string } {
  return letterAndPoints(percent);
}

export interface OverallSummary {
  /** Unweighted mean of current grades across courses that have grades. */
  averagePercent: number | null;
  gpa: number | null;
  gradedCourses: number;
  counts: Record<CourseStatus, number>;
}

export function calculateOverallSummary(courses: Course[]): OverallSummary {
  const counts: Record<CourseStatus, number> = { ON_TRACK: 0, STRETCH: 0, IMPOSSIBLE: 0 };
  const grades: number[] = [];
  for (const c of courses) {
    const r = calculateTargetRequirements(c);
    counts[r.status] += 1;
    if (r.currentGrade !== null) grades.push(r.currentGrade);
  }
  if (grades.length === 0) {
    return { averagePercent: null, gpa: null, gradedCourses: 0, counts };
  }
  return {
    averagePercent: grades.reduce((s, g) => s + g, 0) / grades.length,
    gpa: grades.reduce((s, g) => s + percentToGpa(g).points, 0) / grades.length,
    gradedCourses: grades.length,
    counts,
  };
}

/**
 * What-if projection: the final grade if each upcoming assignment earns the
 * given percent (missing ids use `fallbackPercent`). Categories with no listed
 * assignments are also assumed to land at `fallbackPercent`.
 */
export function projectFinalGrade(
  course: Course,
  scores: Record<string, number>,
  fallbackPercent: number,
): number {
  const withAssignments = new Set(course.assignments.map((a) => a.categoryId));
  const assignments: Assignment[] = course.assignments.map((a) => {
    if (a.status === "completed" && a.pointsEarned !== null) return a;
    const pct = scores[a.id] ?? fallbackPercent;
    return { ...a, status: "completed", pointsEarned: (pct / 100) * a.pointsPossible };
  });
  for (const c of course.categories) {
    if (!withAssignments.has(c.id) && c.weight > 0) {
      assignments.push({
        id: `__whatif-${c.id}`, categoryId: c.id, title: c.name, dueDate: null,
        pointsEarned: fallbackPercent, pointsPossible: 100, status: "completed",
      });
    }
  }
  return calculateTargetRequirements({ ...course, assignments }).maxAchievable;
}
