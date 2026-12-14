/**
 * What changed in a Canvas course since the last check, and the phone
 * notification that describes it. Pure, so it is unit tested.
 */
import type { CanvasCourseData } from "../types.ts";

/** What the server remembers about one course between checks. */
export interface CourseSnapshot {
  name: string;
  /** Canvas assignment id → points earned (null = not graded yet). */
  grades: Record<string, number | null>;
}

export interface CourseDiff {
  graded: { title: string; earned: number; possible: number }[];
  added: { title: string; dueAt: string | null }[];
}

export interface PushPayload {
  title: string;
  body: string;
  /** Notifications with the same tag replace each other instead of piling up. */
  tag: string;
  url: string;
}

export function snapshotOf(data: CanvasCourseData): CourseSnapshot {
  return {
    name: data.name,
    grades: Object.fromEntries(data.assignments.map((a) => [a.externalId, a.pointsEarned])),
  };
}

export function diffCourse(prev: CourseSnapshot | undefined, data: CanvasCourseData): CourseDiff {
  const diff: CourseDiff = { graded: [], added: [] };
  if (!prev) return diff; // first look at this course: remember it, don't announce everything
  for (const a of data.assignments) {
    const known = Object.prototype.hasOwnProperty.call(prev.grades, a.externalId);
    const before = known ? prev.grades[a.externalId] : null;
    if (a.pointsEarned !== null && a.pointsEarned !== before) {
      diff.graded.push({ title: a.title, earned: a.pointsEarned, possible: a.pointsPossible });
    } else if (!known) {
      diff.added.push({ title: a.title, dueAt: a.dueAt });
    }
  }
  return diff;
}

const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));
const score = (g: CourseDiff["graded"][number]) =>
  `${fmt(g.earned)}/${fmt(g.possible)} (${Math.round((g.earned / g.possible) * 100)}%)`;

function due(iso: string | null, timeZone?: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return ` · due ${d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone })}`;
}

/** One notification per course per check; null when nothing changed. */
export function buildNotification(
  courseId: string,
  courseName: string,
  diff: CourseDiff,
  timeZone?: string,
): PushPayload | null {
  const { graded, added } = diff;
  if (graded.length === 0 && added.length === 0) return null;
  const tag = `course-${courseId}`;
  const url = "/";
  const more = (n: number, word: string) => (n > 0 ? ` + ${n} new ${word}${n === 1 ? "" : "s"}` : "");

  if (graded.length === 1) {
    return {
      title: `${courseName}: grade posted`,
      body: `${graded[0].title}: ${score(graded[0])}${more(added.length, "assignment")}`,
      tag, url,
    };
  }
  if (graded.length > 1) {
    const shown = graded.slice(0, 3).map((g) => `${g.title} ${score(g)}`).join(", ");
    const rest = graded.length > 3 ? ` and ${graded.length - 3} more` : "";
    return {
      title: `${courseName}: ${graded.length} grades posted`,
      body: `${shown}${rest}${more(added.length, "assignment")}`,
      tag, url,
    };
  }
  if (added.length === 1) {
    return {
      title: `${courseName}: new assignment`,
      body: `${added[0].title}${due(added[0].dueAt, timeZone)}`,
      tag, url,
    };
  }
  return {
    title: `${courseName}: ${added.length} new assignments`,
    body: added.slice(0, 3).map((a) => a.title).join(", ") + (added.length > 3 ? ` and ${added.length - 3} more` : ""),
    tag, url,
  };
}
