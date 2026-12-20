/**
 * "What do I need on the final?" Works two ways: from a class in the app (the
 * final is one of its upcoming assignments) or by hand (current grade plus how
 * much the final is worth), for a class that isn't set up yet.
 */
import { calculateUpcomingWeights, projectFinalGrade } from "./gradeEngine.ts";
import { cleanCutoffs, prefs } from "./prefs.ts";
import type { Course } from "./types.ts";

/** The lowest percent for an A, B, C and D, by the school's scale in Settings. */
export function letterCutoffs(): { letter: string; min: number }[] {
  const c = cleanCutoffs(prefs().letterCutoffs);
  return (["A", "B", "C", "D"] as const).map((letter) => ({ letter, min: c[letter] }));
}

export type FinalState = "secured" | "need" | "out";

export interface FinalNeed {
  /** "A", "B", ... or "Target" for the class's own goal. */
  label: string;
  /** Final course grade aimed for, in percent. */
  target: number;
  /** Score needed on the final, in percent (may be below 0 or above 100). */
  needed: number;
  state: FinalState;
}

const EPS = 1e-6;

function need(label: string, target: number, needed: number): FinalNeed {
  const state: FinalState = needed <= EPS ? "secured" : needed > 100 + EPS ? "out" : "need";
  return { label, target, needed, state };
}

function rows(targets: { label: string; target: number }[], solve: (target: number) => number): FinalNeed[] {
  return targets.map((t) => need(t.label, t.target, solve(t.target)));
}

const letterTargets = (): { label: string; target: number }[] =>
  letterCutoffs().map((c) => ({ label: c.letter, target: c.min }));

/**
 * By hand: you have `current`% going in and the final is worth `weight`% of the
 * grade. Final grade = current × (1 − w) + score × w.
 */
export function finalNeedsByHand(current: number, weight: number, extraTarget?: number): FinalNeed[] {
  const w = Math.min(100, Math.max(0, weight)) / 100;
  const targets = letterTargets();
  if (extraTarget !== undefined) targets.unshift({ label: "Target", target: extraTarget });
  if (w <= EPS) return rows(targets, (t) => (current + EPS >= t ? -Infinity : Infinity));
  return rows(targets, (t) => ((t - current * (1 - w)) / w));
}

/** The upcoming assignment most likely to be the final: one named "final", else the heaviest. */
export function pickFinal(course: Course, now: Date): string | null {
  const ups = calculateUpcomingWeights(course, now);
  if (ups.length === 0) return null;
  const named = ups.filter((u) => /\bfinal\b/i.test(u.assignment.title));
  const pool = named.length ? named : ups;
  return pool.reduce((best, u) => (u.weight > best.weight ? u : best)).assignment.id;
}

export interface CourseFinal {
  /** Share of the course grade the final carries, in percent. */
  weight: number;
  needs: FinalNeed[];
}

/**
 * From a class: everything else still to come is assumed to land at
 * `restPercent`. The grade is linear in the final's score, so two projections
 * (0% and 100% on the final) give the exact score needed for each target.
 */
export function finalNeedsForCourse(course: Course, finalId: string, restPercent: number): CourseFinal {
  const low = projectFinalGrade(course, { [finalId]: 0 }, restPercent);
  const high = projectFinalGrade(course, { [finalId]: 100 }, restPercent);
  const span = high - low;
  // The class's own goal gets a row unless it's exactly a letter cutoff (then that row says it).
  const letters = letterTargets();
  const targets = letters.some((l) => Math.abs(l.target - course.targetGrade) < EPS)
    ? letters
    : [{ label: "Target", target: course.targetGrade }, ...letters];
  if (span <= EPS) {
    return { weight: 0, needs: rows(targets, (t) => (low + EPS >= t ? -Infinity : Infinity)) };
  }
  return { weight: span, needs: rows(targets, (t) => ((t - low) / span) * 100) };
}
