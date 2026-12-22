/** What a class's card says. The picture itself is painted in components/scene/cards.ts. */
import type { CourseStatus, TargetRequirements } from "./gradeEngine.ts";
import { prefs } from "./prefs.ts";

export interface ClassCardData {
  id: string;
  name: string;
  hue: number;
  req: TargetRequirements;
}

/* Class colors: courseHues() in calendar.ts. */

const STATUS: Record<CourseStatus, string> = { ON_TRACK: "On track", STRETCH: "Tight", IMPOSSIBLE: "Out of reach" };

// With "hide grades" on, the cards (pictures, so they can't blur on tap) show dots instead.
const pct = (v: number | null) => (v === null ? "—" : prefs().hideGrades ? "••%" : `${v.toFixed(prefs().gradeDecimals ?? 1)}%`);

/** The grade on a card's sun: "88.1", dots when grades are hidden, "new" before anything is graded. */
export const shownGrade = (v: number | null) => (v === null ? "new" : prefs().hideGrades ? "••" : v.toFixed(prefs().gradeDecimals ?? 1));

/** How far the flowers have climbed for a grade: all the way round at your goal, 0 before anything is graded. */
export const goalBloom = (grade: number | null, target: number) =>
  grade === null ? 0 : Math.min(1, Math.max(0.2, 1 + Math.min(0, grade - target) / 14));
/** With grades hidden every class gets the same flowers. */
export const HIDDEN_BLOOM = 0.8;

/** The number that matters most for a class. */
export function cardFocus(req: TargetRequirements): { value: string; label: string } {
  if (req.status === "IMPOSSIBLE") return { value: pct(req.maxAchievable), label: "best you can finish with" };
  if (req.requiredAverage === null) return { value: pct(req.currentGrade), label: "final grade" };
  if (req.requiredAverage <= 0) return { value: "Locked", label: "target is secured" };
  return { value: pct(req.requiredAverage), label: "needed on what's left" };
}

/** A sentence for screen readers, matching what the picture shows. */
export function cardAlt(c: ClassCardData): string {
  const f = cardFocus(c.req);
  return `${c.name}: ${STATUS[c.req.status]}. Now ${pct(c.req.currentGrade)}, target ${pct(c.req.targetGrade)}. ${f.value} ${f.label}.`;
}

/** Changes whenever anything drawn on a card changes. */
export function cardSignature(cards: ClassCardData[]): string {
  return cards.map((c) => [c.id, c.name, c.hue, c.req.currentGrade, c.req.targetGrade].join("~")).join("|")
    + `|${prefs().hideGrades ? 1 : 0}${prefs().gradeDecimals ?? 1}`;
}
