/**
 * A class's grade over the term, worked out from graded work in date order (no
 * history is stored), and the smooth line drawn through it: the shoreline.
 */
import { calculateTargetRequirements } from "./gradeEngine.ts";
import type { Course } from "./types.ts";

export interface GradePoint {
  /** `YYYY-MM-DD`. */
  date: string;
  grade: number;
}

/** The class grade after each day something was graded, up to `today`. */
export function gradeHistory(course: Course, today: string): GradePoint[] {
  const graded = course.assignments.filter((a) => a.pointsEarned !== null && a.pointsPossible > 0);
  const day = (d: string | null) => (d === null ? null : d > today ? today : d);
  const dates = [...new Set(graded.map((a) => day(a.dueDate)).filter((d): d is string => d !== null))].sort();
  const out: GradePoint[] = [];
  for (const date of dates) {
    // Work with no date counts from the start: when it came in isn't known.
    const soFar = graded.filter((a) => a.dueDate === null || day(a.dueDate)! <= date);
    const grade = calculateTargetRequirements({ ...course, assignments: soFar }).currentGrade;
    if (grade !== null) out.push({ date, grade });
  }
  return out;
}

/**
 * The average of every class's grade over the term. A class joins once it has a
 * grade; the line starts when at least half have one, since a lone first quiz says little.
 */
export function averageHistory(courses: Course[], today: string): GradePoint[] {
  const each = courses.map((c) => gradeHistory(c, today)).filter((h) => h.length > 0);
  const dates = [...new Set(each.flatMap((h) => h.map((p) => p.date)))].sort();
  return dates.flatMap((date) => {
    const now = each.map((h) => h.filter((p) => p.date <= date).at(-1)?.grade).filter((g): g is number => g !== undefined);
    return now.length * 2 < each.length ? [] : [{ date, grade: now.reduce((a, b) => a + b, 0) / now.length }];
  });
}

/**
 * A smooth line through knots (x rising) sampled at `count` even steps over
 * 0..width. It never swings past the points it goes through, so the picture
 * can't show a grade that was never there. Flat before the first and after the last.
 */
export function smoothLine(knots: { x: number; y: number }[], width: number, count = 201): number[] {
  const k = knots.filter((p, i) => i === 0 || p.x > knots[i - 1].x + 1e-6);
  if (k.length === 0) return Array(count).fill(0);
  const n = k.length;
  const slope = k.slice(1).map((p, i) => (p.y - k[i].y) / (p.x - k[i].x));
  const m = k.map((_, i) => {
    if (i === 0 || i === n - 1) return 0;
    const [a, b] = [slope[i - 1], slope[i]];
    // Fritsch-Carlson: level at every high and low, gentle in between.
    return a * b <= 0 ? 0 : (3 * (k[i + 1].x - k[i - 1].x)) /
      ((2 * (k[i + 1].x - k[i].x) + (k[i].x - k[i - 1].x)) / a + ((k[i + 1].x - k[i].x) + 2 * (k[i].x - k[i - 1].x)) / b);
  });
  let j = 0;
  return Array.from({ length: count }, (_, i) => {
    const x = (i / (count - 1)) * width;
    if (x <= k[0].x) return k[0].y;
    if (x >= k[n - 1].x) return k[n - 1].y;
    while (x > k[j + 1].x) j++;
    const h = k[j + 1].x - k[j].x;
    const t = (x - k[j].x) / h;
    const [t2, t3] = [t * t, t * t * t];
    return (2 * t3 - 3 * t2 + 1) * k[j].y + (t3 - 2 * t2 + t) * h * m[j] + (-2 * t3 + 3 * t2) * k[j + 1].y + (t3 - t2) * h * m[j + 1];
  });
}

/** At most `max` points, evenly through time and always keeping the last, so a busy term still draws one clear line. */
export function thin(history: GradePoint[], max: number): GradePoint[] {
  if (history.length <= max) return history;
  return Array.from({ length: max }, (_, i) => history[Math.round((i / (max - 1)) * (history.length - 1))]);
}

const dayNumber = (d: string) => Date.parse(`${d}T00:00:00Z`) / 864e5;

export interface Shore {
  /** The shoreline's y at even steps across the width. */
  ys: number[];
  /** Where today sits on it. */
  today: { x: number; y: number };
  /** The height a grade is drawn at. */
  yFor: (grade: number) => number;
  /** False when there isn't enough graded work to draw a real line. */
  real: boolean;
}

/**
 * Lays a grade history along a shoreline: higher grades push the land up into
 * the water. Today sits at `todayX`; to its right the shore eases toward `ahead`
 * (the goal) when there is one. With too little graded, it's a calm resting shore.
 */
export function shoreline(
  full: GradePoint[],
  { width, top, bottom, todayX, today, ahead = null, now = null, knots: most = 9 }: {
    width: number; top: number; bottom: number; todayX: number; today: string;
    /** A grade to head for at the right edge. */
    ahead?: number | null;
    /** The grade today, if it should be drawn exactly. */
    now?: number | null;
    /** The most points to draw through. */
    knots?: number;
  },
): Shore {
  const history = thin(full, most);
  const last = now ?? history.at(-1)?.grade ?? null;
  const mid = (top + bottom) / 2;
  if (last === null) {
    const y = (x: number) => mid + (bottom - top) * 0.12 * Math.sin(x / 58 + 0.6);
    return {
      ys: Array.from({ length: 201 }, (_, i) => y((i / 200) * width)),
      today: { x: todayX, y: y(todayX) }, yFor: () => mid, real: false,
    };
  }
  const all = [...history.map((p) => p.grade), last, ...(ahead === null ? [] : [ahead])];
  let hi = Math.max(...all);
  let lo = Math.min(...all);
  // Small wobbles stay small: at least 4 points tall from top to bottom.
  const pad = Math.max(0, 4 - (hi - lo)) / 2;
  hi += pad;
  lo -= pad;
  const yFor = (g: number) => bottom - ((g - lo) / (hi - lo)) * (bottom - top);
  const first = history[0]?.date ?? today;
  const span = Math.max(1, dayNumber(today) - dayNumber(first));
  // Weeks with many grades would crowd together, so each day also gets some room of its own.
  const x = (p: GradePoint, i: number) =>
    todayX * (0.55 * ((dayNumber(p.date) - dayNumber(first)) / span) + 0.45 * (i / Math.max(1, history.length)));
  const knots = history.map((p, i) => ({ x: x(p, i), y: yFor(p.grade) })).filter((p) => p.x < todayX - 14);
  if (knots.length === 0) knots.push({ x: 0, y: yFor(history[0]?.grade ?? last) });
  knots.push({ x: todayX, y: yFor(last) });
  if (ahead !== null) knots.push({ x: width, y: yFor(ahead) });
  return { ys: smoothLine(knots, width), today: { x: todayX, y: yFor(last) }, yFor, real: history.length > 1 };
}

/** The shoreline's height at any x. */
export function shoreAt(shore: Pick<Shore, "ys">, width: number, x: number): number {
  const at = Math.max(0, Math.min(1, x / width)) * (shore.ys.length - 1);
  const j = Math.min(shore.ys.length - 2, Math.floor(at));
  return shore.ys[j] + (shore.ys[j + 1] - shore.ys[j]) * (at - j);
}
