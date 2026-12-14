/**
 * Heuristic syllabus parser used when no ANTHROPIC_API_KEY is configured (or
 * the AI call fails). Regex-based and deliberately conservative: the import
 * modal always shows an editable preview, so the user can fix anything it
 * gets wrong.
 */
import type { ParsedSyllabus } from "./types.ts";

const MONTHS: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10,
  nov: 11, dec: 12,
};

const KIND_KEYWORDS: [RegExp, RegExp][] = [
  // [assignment title pattern, category name pattern]
  [/final/i, /final/i],
  [/midterm|exam|test/i, /midterm|exam|test/i],
  [/quiz/i, /quiz/i],
  [/lab/i, /lab/i],
  [/paper|essay|report/i, /paper|essay|report|writing/i],
  [/project|presentation/i, /project|presentation/i],
  [/homework|hw|problem set|pset|assignment/i, /homework|hw|problem|assignment/i],
  [/midterm|exam|test|final/i, /exam|test/i],
];

const pad = (n: number) => String(n).padStart(2, "0");

function findDate(line: string, now: Date): { iso: string; match: string } | null {
  const named =
    /\b(jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s*(\d{4}))?/i.exec(
      line,
    );
  const numeric = /\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/.exec(line);
  let month: number, day: number, year: number | null, match: string;
  if (named) {
    month = MONTHS[named[1].toLowerCase()];
    day = Number(named[2]);
    year = named[3] ? Number(named[3]) : null;
    match = named[0];
  } else if (numeric) {
    month = Number(numeric[1]);
    day = Number(numeric[2]);
    year = numeric[3] ? Number(numeric[3]) : null;
    if (year !== null && year < 100) year += 2000;
    match = numeric[0];
  } else {
    return null;
  }
  if (!(month >= 1 && month <= 12 && day >= 1 && day <= 31)) return null;
  if (year === null) {
    // No year given: pick the occurrence closest to "now" (within ~4 months back).
    year = now.getFullYear();
    const candidate = new Date(year, month - 1, day);
    if (candidate.getTime() < now.getTime() - 120 * 86_400_000) year += 1;
  }
  return { iso: `${year}-${pad(month)}-${pad(day)}`, match };
}

function cleanTitle(s: string): string {
  return s
    .replace(/\(\s*\)/g, "")
    .replace(/\b(due|on|by)\s*$/i, "")
    .replace(/^[\s\-–—•*:|,.\d)]+(?=[A-Za-z])/, "")
    .replace(/[\s\-–—:|,.(]+$/, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

export function parseSyllabusHeuristically(text: string, now: Date): ParsedSyllabus {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  // Course name: a line with a course code, else an explicit "Course:" label,
  // else the first short line.
  const coded = lines.find((l) => /\b[A-Z]{2,5}[\s-]?\d{2,4}[A-Z]?\b/.test(l) && l.length < 90);
  const labelled = lines.map((l) => /^course(?:\s+(?:title|name))?\s*[:\-–]\s*(.+)$/i.exec(l)?.[1]).find(Boolean);
  const courseName = (labelled ?? coded ?? lines.find((l) => l.length < 70) ?? "Imported Course")
    .replace(/^syllabus\s*[:\-–]?\s*/i, "")
    .replace(/\s*[-–—|]?\s*syllabus\s*$/i, "")
    .trim();

  // Categories: "<name> ... <n>%" (or "<n>% <name>").
  const categories: ParsedSyllabus["categories"] = [];
  const categoryLines = new Set<string>();
  for (const line of lines) {
    if (line.length > 110) continue;
    const pct = /(\d{1,3}(?:\.\d+)?)\s*%/.exec(line);
    if (!pct) continue;
    const weight = Number(pct[1]);
    if (weight <= 0 || weight > 100) continue;
    if (/\b(grade|grading scale|or above|or higher|and above|below|attendance policy|late|penalty|deduct)/i.test(line) &&
        !/^\s*[A-Za-z &/]+[:\-–—.\s]+\d/.test(line)) continue;
    if (/^[A-DF][+-]?\s*[:=\-–]/.test(line) || /\d{2,3}\s*[-–]\s*\d{2,3}\s*%?/.test(line)) continue; // grade scale rows
    let name = cleanTitle(
      line
        .replace(pct[0], " ")
        .replace(/\((.*?)\)/g, " ")
        .replace(/\b(each|total|of (the |your )?(final |course )?grade|worth)\b/gi, " ")
        .replace(/[.·_]{2,}/g, " "),
    );
    name = name.replace(/^\d+\s+/, "").trim();
    if (!name || name.length > 45 || !/[A-Za-z]{3}/.test(name)) continue;
    if (categories.some((c) => c.name.toLowerCase() === name.toLowerCase())) continue;
    const drop =
      /drop(?:ped|s)?\s+(?:the\s+)?(?:(\d+)\s+)?lowest(?:\s+(\d+))?/i.exec(line) ??
      /lowest\s+(?:(\d+)\s+)?(?:\w+\s+)?(?:is|are|will be)?\s*dropped/i.exec(line);
    categories.push({
      name,
      weight,
      dropLowest: drop ? Number(drop[1] ?? drop[2] ?? 1) || 1 : 0,
    });
    categoryLines.add(line);
  }
  if (categories.length === 0) {
    categories.push(
      { name: "Exams", weight: 50, dropLowest: 0 },
      { name: "Assignments", weight: 30, dropLowest: 0 },
      { name: "Participation", weight: 20, dropLowest: 0 },
    );
  }

  const categoryFor = (title: string): string => {
    for (const [titleRe, catRe] of KIND_KEYWORDS) {
      if (!titleRe.test(title)) continue;
      const hit = categories.find((c) => catRe.test(c.name));
      if (hit) return hit.name;
    }
    return categories.reduce((a, b) => (b.weight > a.weight ? b : a)).name;
  };

  // Assignments: lines that contain a date plus a gradable-looking title.
  const assignments: ParsedSyllabus["assignments"] = [];
  for (const line of lines) {
    if (categoryLines.has(line) || line.length > 140) continue;
    const date = findDate(line, now);
    if (!date) continue;
    if (!/exam|midterm|final|quiz|test|lab|paper|essay|report|project|presentation|homework|\bhw\b|problem set|pset|assignment|due/i.test(line)) continue;
    const points = /(\d{1,4})\s*(?:pts|points)\b/i.exec(line);
    const title = cleanTitle(
      line
        .replace(date.match, " ")
        .replace(points?.[0] ?? "\u0000", " ")
        .replace(/\b(mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun)[a-z]*\.?,?/gi, " ")
        .replace(/\bweek\s+\d+\s*[:\-–]?/i, " ")
        .replace(/\bdue\b\s*[:\-–]?/gi, " "),
    );
    if (!title || title.length < 3) continue;
    assignments.push({
      title,
      categoryName: categoryFor(title),
      dueDate: date.iso,
      pointsPossible: points ? Number(points[1]) : 100,
    });
  }

  return { courseName, categories, assignments };
}
