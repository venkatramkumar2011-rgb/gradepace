/**
 * The Home Screen widget in the phone apps: what's due next, and the grade that class
 * needs. The widget can't run this site, so the app hands it a small list to keep
 * (ios/App/Shared/WidgetSnapshot.swift, android/.../NextUpWidget.java).
 */
import { courseHues, dateKey } from "./calendar.ts";
import { cardFocus, goalBloom, HIDDEN_BLOOM } from "./classCards.ts";
import type { TargetRequirements } from "./gradeEngine.ts";
import { dueAcrossCourses } from "./insights.ts";
import { nativePlugin } from "./native.ts";
import { prefs } from "./prefs.ts";
import type { Course } from "./types.ts";

interface HomeWidget {
  update(o: { snapshot: string }): Promise<void>;
  clear(): Promise<void>;
}

export const homeWidget = () => nativePlugin<HomeWidget>("HomeWidget");

export interface WidgetDue {
  id: string;
  title: string;
  course: string;
  hue: number;
  /** "2026-12-24". */
  date: string;
  /** "91.3%", and what it means: "needed on what's left". */
  need: string;
  label: string;
  /** Both in a few words, for the Lock Screen. */
  short: string;
  tone: "ok" | "warn" | "bad";
  /** What the number is, short enough to sit under it on the sun: "needed". */
  tag: string;
  /** How much of the sun's rays are lit: the grade so far, 0 to 1. */
  lit: number;
  /** How far the flowers have climbed: 1 is at your goal. */
  bloom: number;
}

export interface WidgetSnapshot {
  due: WidgetDue[];
  sample: boolean;
}

/** Enough to stay right for a couple of weeks without opening the app. */
const MOST = 12;
const DAYS = 60;
const TONES = { ON_TRACK: "ok", STRETCH: "warn", IMPOSSIBLE: "bad" } as const;

function short(req: TargetRequirements): string {
  const { value } = cardFocus(req);
  if (req.status === "IMPOSSIBLE") return `Best possible ${value}`;
  if (req.requiredAverage === null) return `Final grade ${value}`;
  if (req.requiredAverage <= 0) return "Target secured";
  return `Need ${value}`;
}

function tag(req: TargetRequirements): string {
  if (req.status === "IMPOSSIBLE") return "at best";
  if (req.requiredAverage === null) return "final";
  return req.requiredAverage <= 0 ? "goal is safe" : "needed";
}

/** The picture around the number, drawn like the class cards. Hidden grades give nothing away. */
function picture(req: TargetRequirements): { lit: number; bloom: number } {
  if (prefs().hideGrades) return { lit: 0, bloom: HIDDEN_BLOOM };
  const { currentGrade, targetGrade } = req;
  const lit = Math.min(1, Math.max(0, (currentGrade ?? 0) / 100));
  return { lit: Math.round(lit * 1000) / 1000, bloom: Math.round(goalBloom(currentGrade, targetGrade) * 1000) / 1000 };
}

export function widgetSnapshot(courses: Course[], requirements: Map<string, TargetRequirements>, now: Date): WidgetSnapshot {
  const hues = courseHues(courses);
  const today = dateKey(now);
  const due: WidgetDue[] = [];
  for (const item of dueAcrossCourses(courses, now, DAYS)) {
    const req = requirements.get(item.courseId);
    const date = item.assignment.dueDate;
    if (!req || !date || date < today) continue;
    const { value, label } = cardFocus(req);
    due.push({
      id: `${item.courseId}/${item.assignment.id}`,
      title: item.assignment.title,
      course: item.courseName,
      hue: hues.get(item.courseId) ?? 0,
      date,
      need: value,
      label,
      short: short(req),
      tone: TONES[req.status],
      tag: tag(req),
      ...picture(req),
    });
    if (due.length === MOST) break;
  }
  return { due, sample: courses.length > 0 && courses.every((c) => c.id.startsWith("seed-")) };
}
