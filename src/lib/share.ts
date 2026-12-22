/**
 * Class codes: one friend sets a class up (categories, weights, assignments,
 * teacher, meeting times) and shares a short code; everyone in that class
 * starts from it. Grades and notes are never shared.
 */
import { sanitizeCourseExtras } from "./school.ts";
import type { Course } from "./types.ts";

export interface ClassTemplate {
  name: string;
  targetGrade: number;
  difficulty: number;
  categories: { name: string; weight: number; dropLowest: number }[];
  assignments: { title: string; category: number; dueDate: string | null; pointsPossible: number }[];
  extras: Pick<Course, "level" | "teacher" | "links" | "meetings">;
}

/** Letters and digits that can't be mistaken for each other (no 0/O, 1/I/L). */
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const CODE_LENGTH = 6;

export function newShareCode(random: (n: number) => number = (n) => Math.floor(Math.random() * n)): string {
  let out = "";
  for (let i = 0; i < CODE_LENGTH; i++) out += ALPHABET[random(ALPHABET.length)];
  return out;
}

/** A code as typed (spaces, dashes, lowercase), or null when it can't be one. */
export function normalizeCode(raw: string): string | null {
  const c = raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (c.length !== CODE_LENGTH) return null;
  return [...c].every((ch) => ALPHABET.includes(ch)) ? c : null;
}

export function courseToTemplate(c: Course): ClassTemplate {
  const index = new Map(c.categories.map((g, i) => [g.id, i]));
  const extras = sanitizeCourseExtras({ level: c.level, teacher: c.teacher, links: c.links, meetings: c.meetings }) as ClassTemplate["extras"];
  return {
    name: c.name,
    targetGrade: c.targetGrade,
    difficulty: c.difficulty,
    categories: c.categories.map((g) => ({ name: g.name, weight: g.weight, dropLowest: g.dropLowest })),
    assignments: c.assignments
      .filter((a) => index.has(a.categoryId))
      .map((a) => ({ title: a.title, category: index.get(a.categoryId)!, dueDate: a.dueDate, pointsPossible: a.pointsPossible })),
    extras,
  };
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;
const str = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max).trim() : "");
const num = (v: unknown, lo: number, hi: number, fallback: number) =>
  typeof v === "number" && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : fallback;

/** Checks a template sent to (or read from) the server. Null when it isn't one. */
export function sanitizeTemplate(v: unknown): ClassTemplate | null {
  if (!isObj(v) || !Array.isArray(v.categories) || !Array.isArray(v.assignments)) return null;
  const name = str(v.name, 120);
  if (!name) return null;
  const categories = v.categories.slice(0, 30).filter(isObj).flatMap((g) => {
    const n = str(g.name, 120);
    return n ? [{ name: n, weight: num(g.weight, 0, 100, 0), dropLowest: Math.floor(num(g.dropLowest, 0, 20, 0)) }] : [];
  });
  if (!categories.length) return null;
  const assignments = v.assignments.slice(0, 300).filter(isObj).flatMap((a) => {
    const title = str(a.title, 200);
    const category = Math.floor(num(a.category, -1, 999, -1));
    if (!title || category < 0 || category >= categories.length) return [];
    const due = typeof a.dueDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(a.dueDate) ? a.dueDate : null;
    return [{ title, category, dueDate: due, pointsPossible: num(a.pointsPossible, 0.01, 100_000, 100) }];
  });
  const extras = isObj(v.extras) ? (sanitizeCourseExtras(v.extras) as ClassTemplate["extras"]) : {};
  delete (extras as Partial<Course>).notes;
  return {
    name,
    targetGrade: num(v.targetGrade, 50, 110, 90),
    difficulty: Math.round(num(v.difficulty, 1, 5, 3)),
    categories,
    assignments,
    extras,
  };
}

/** A new class from a template, with fresh ids and no grades. */
export function courseFromTemplate(t: ClassTemplate, newId: () => string): Omit<Course, "id" | "createdAt" | "source"> {
  const ids = t.categories.map(() => newId());
  return {
    name: t.name,
    targetGrade: t.targetGrade,
    difficulty: t.difficulty,
    categories: t.categories.map((g, i) => ({ id: ids[i], ...g })),
    assignments: t.assignments.map((a) => ({
      id: newId(),
      categoryId: ids[a.category],
      title: a.title,
      dueDate: a.dueDate,
      pointsEarned: null,
      pointsPossible: a.pointsPossible,
      status: "upcoming" as const,
    })),
    ...t.extras,
    ...(t.extras.links ? { links: t.extras.links.map((l) => ({ ...l, id: newId() })) } : {}),
    ...(t.extras.meetings ? { meetings: t.extras.meetings.map((m) => ({ ...m, id: newId() })) } : {}),
  };
}

/** The study room code in an invite link's address (`#/focus?room=ABC234`), or null. */
export function inviteIn(hash: string): string | null {
  const found = hash.match(/[?&]room=([^&]+)/);
  if (!found) return null;
  try {
    return normalizeCode(decodeURIComponent(found[1])) || null;
  } catch {
    return null; // a mangled link
  }
}
