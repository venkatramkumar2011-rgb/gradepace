import { z } from "zod";
import type { PastedGrades } from "./gradePaste.ts";

/**
 * What the AI reads off photos or screenshots of a gradebook (MiStar Student
 * Connection or any portal). One entry per class shown.
 */
export const ScanSchema = z.object({
  classes: z
    .array(
      z.object({
        courseName: z.string().describe("Class name as shown, e.g. 'AP Biology' or 'English 10 - Period 3'"),
        teacher: z.string().nullable().describe("Teacher's name if shown, else null"),
        currentPercent: z.number().nullable().describe("The class's overall percentage if shown, else null"),
        categories: z
          .array(
            z.object({
              name: z.string().describe("Grading category, e.g. 'Tests'"),
              weight: z.number().nullable().describe("Percent of the final grade if shown, else null"),
            }),
          )
          .describe("Grading categories shown for this class"),
        assignments: z
          .array(
            z.object({
              title: z.string(),
              categoryName: z.string().describe("Must exactly match one of this class's categories[].name"),
              dueDate: z.string().nullable().describe("YYYY-MM-DD, or null if not shown"),
              pointsEarned: z.number().nullable().describe("Points earned; null if not graded yet; 0 if marked missing"),
              pointsPossible: z.number().nullable().describe("Points possible; null if not shown"),
              missing: z.boolean().describe("True when marked missing (M, Missing, Z)"),
            }),
          )
          .describe("Each assignment row shown for this class"),
      }),
    )
    .describe("Every class visible in the images. Merge rows of the same class across images."),
});

export type ScanOutput = z.infer<typeof ScanSchema>;

export interface ScannedClass extends PastedGrades {
  courseName: string;
  teacher: string | null;
  currentPercent: number | null;
}

const finite = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n);
const text = (s: unknown, max = 120) => (typeof s === "string" ? s.trim().slice(0, max) : "");
const ISO = /^\d{4}-\d{2}-\d{2}$/;

/** Coerces the AI's output into safe, consistent classes ready for the review screen. */
export function sanitizeScan(raw: ScanOutput): ScannedClass[] {
  const out: ScannedClass[] = [];
  for (const c of (raw.classes ?? []).slice(0, 12)) {
    const courseName = text(c.courseName);
    if (!courseName) continue;

    const seen = new Map<string, { name: string; weight: number | null }>();
    for (const g of c.categories ?? []) {
      const name = text(g.name, 60);
      if (name && !seen.has(name.toLowerCase())) {
        seen.set(name.toLowerCase(), { name, weight: finite(g.weight) && g.weight > 0 ? Math.min(100, g.weight) : null });
      }
    }
    const assignments = (c.assignments ?? []).slice(0, 300).flatMap((a) => {
      const title = text(a.title);
      if (!title) return [];
      let categoryName = text(a.categoryName, 60) || "Assignments";
      const key = categoryName.toLowerCase();
      if (!seen.has(key)) seen.set(key, { name: categoryName, weight: null });
      categoryName = seen.get(key)!.name;
      const possible = finite(a.pointsPossible) && a.pointsPossible > 0 ? a.pointsPossible : 100;
      const earned = a.missing ? 0 : finite(a.pointsEarned) && a.pointsEarned >= 0 ? a.pointsEarned : null;
      return [{
        title,
        categoryName,
        dueDate: typeof a.dueDate === "string" && ISO.test(a.dueDate) ? a.dueDate : null,
        pointsEarned: earned,
        pointsPossible: possible,
        missing: Boolean(a.missing),
      }];
    });

    let categories = [...seen.values()];
    if (categories.length === 0) categories = [{ name: "Assignments", weight: null }];
    const weightsFound = categories.every((g) => g.weight !== null);
    const even = Math.round((100 / categories.length) * 10) / 10;

    out.push({
      courseName,
      teacher: text(c.teacher) || null,
      currentPercent: finite(c.currentPercent) && c.currentPercent >= 0 && c.currentPercent <= 150 ? c.currentPercent : null,
      categories: categories.map((g) => ({ name: g.name, weight: weightsFound ? g.weight! : even })),
      weightsFound,
      assignments,
      skipped: 0,
    });
  }
  return out;
}

/** The existing course a scanned class most likely is, by name. */
export function matchCourse<T extends { id: string; name: string }>(name: string, courses: T[]): T | null {
  const words = (s: string) =>
    new Set(s.toLowerCase().replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter((w) => w.length > 1 && !/^(period|per|hour|sem|s\d|p\d)$/.test(w)));
  const target = words(name);
  let best: T | null = null;
  let bestScore = 0;
  for (const c of courses) {
    const w = words(c.name);
    const shared = [...target].filter((x) => w.has(x)).length;
    const score = shared / Math.max(1, Math.min(target.size, w.size));
    if (score > bestScore) [best, bestScore] = [c, score];
  }
  return bestScore >= 0.6 ? best : null;
}

/** One photo read on the device: its parsed table and how many numbers looked unsure. */
export interface ScannedPage {
  parsed: PastedGrades;
  overallPercent: number | null;
  unsure: number;
}

/**
 * Turns the photos read on the device into classes. Photos of the same class
 * (the same name, or a later photo with no class name, as when a long list
 * takes two screenshots) are joined into one.
 */
export function classesFromPages(pages: ScannedPage[]): (ScannedClass & { unsure: number })[] {
  const groups: { name: string; pages: ScannedPage[] }[] = [];
  pages.forEach((p, i) => {
    if (p.parsed.assignments.length === 0) return;
    const name = p.parsed.courseName?.trim();
    const last = groups[groups.length - 1];
    const same = name ? groups.find((g) => g.name.toLowerCase() === name.toLowerCase()) : last;
    if (same) same.pages.push(p);
    else groups.push({ name: name || `Class from photo ${i + 1}`, pages: [p] });
  });

  const raw: ScanOutput = {
    classes: groups.map((g) => {
      const weights = new Map<string, number | null>();
      for (const p of g.pages)
        for (const c of p.parsed.categories)
          if (!weights.has(c.name) || p.parsed.weightsFound) weights.set(c.name, p.parsed.weightsFound ? c.weight : null);
      return {
        courseName: g.name,
        teacher: null,
        currentPercent: g.pages.find((p) => p.overallPercent !== null)?.overallPercent ?? null,
        categories: [...weights].map(([name, weight]) => ({ name, weight })),
        // Overlapping screenshots show some rows twice: keep each once.
        assignments: [
          ...new Map(
            g.pages
              .flatMap((p) => p.parsed.assignments)
              .map((a) => [`${a.title.toLowerCase()}|${a.categoryName.toLowerCase()}|${a.dueDate}`, a] as const),
          ).values(),
        ],
      };
    }),
  };
  return sanitizeScan(raw).map((c, i) => ({
    ...c,
    unsure: groups[i].pages.reduce((n, p) => n + p.unsure, 0),
  }));
}
