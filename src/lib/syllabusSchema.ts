import { z } from "zod";
import type { ParsedSyllabus } from "./types.ts";

/** Strict output schema for syllabus extraction (used for AI structured output). */
export const SyllabusSchema = z.object({
  courseName: z.string().describe("Course title, e.g. 'CHEM 241: Organic Chemistry I'"),
  categories: z
    .array(
      z.object({
        name: z.string().describe("Grading category, e.g. 'Exams'"),
        weight: z.number().describe("Percent of the final grade, 0-100"),
        dropLowest: z.number().describe("How many lowest scores are dropped; 0 if none"),
      }),
    )
    .describe("Every graded component of the course. Weights should sum to 100."),
  assignments: z
    .array(
      z.object({
        title: z.string(),
        categoryName: z.string().describe("Must exactly match one of categories[].name"),
        dueDate: z.string().nullable().describe("YYYY-MM-DD, or null if not stated"),
        pointsPossible: z.number().describe("Points possible; 100 if not stated"),
      }),
    )
    .describe("Individual graded items named in the syllabus."),
});

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/** Coerce parser output (AI or heuristic) into safe, internally consistent data. */
export function sanitizeSyllabus(raw: ParsedSyllabus): ParsedSyllabus {
  const seen = new Set<string>();
  const categories = raw.categories
    .map((c) => ({
      name: String(c.name ?? "").trim().slice(0, 60),
      weight: clamp(Number(c.weight) || 0, 0, 100),
      dropLowest: clamp(Math.floor(Number(c.dropLowest) || 0), 0, 20),
    }))
    .filter((c) => {
      const key = c.name.toLowerCase();
      if (!c.name || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  const byLower = new Map(categories.map((c) => [c.name.toLowerCase(), c.name]));
  const assignments = raw.assignments
    .map((a) => ({
      title: String(a.title ?? "").trim().slice(0, 120),
      categoryName:
        byLower.get(String(a.categoryName ?? "").trim().toLowerCase()) ??
        categories[0]?.name ??
        "",
      dueDate:
        typeof a.dueDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(a.dueDate) ? a.dueDate : null,
      pointsPossible: clamp(Number(a.pointsPossible) || 100, 1, 100000),
    }))
    .filter((a) => a.title && a.categoryName);
  return {
    courseName: String(raw.courseName ?? "").trim().slice(0, 120) || "Untitled Course",
    categories,
    assignments,
  };
}
