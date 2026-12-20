/**
 * Turns grades copied from a student portal (MiStar Student Connection, or any
 * gradebook shown as a table) into categories and assignments.
 *
 * Portals rarely offer an API to students, but selecting a grades table and
 * copying it gives tab-separated rows. This parser reads those rows, finds the
 * header if there is one, and falls back to recognising scores and dates by
 * their shape when there isn't. Pure and dependency-free, so it runs in the
 * browser and nothing pasted ever leaves the device.
 */

export interface PastedAssignment {
  title: string;
  categoryName: string;
  dueDate: string | null;
  /** Null when the assignment hasn't been graded yet. */
  pointsEarned: number | null;
  pointsPossible: number;
  /** True when the portal marked it missing (counted as zero). */
  missing: boolean;
}

export interface PastedGrades {
  courseName: string | null;
  categories: { name: string; weight: number }[];
  /** False when no category weights were found and equal weights were assumed. */
  weightsFound: boolean;
  assignments: PastedAssignment[];
  /** Rows that looked like data but couldn't be read. */
  skipped: number;
}

type Column = "title" | "category" | "date" | "earned" | "possible" | "score" | "percent";

const HEADER_PATTERNS: [Column, RegExp][] = [
  ["percent", /^(%|percent(age)?|pct)$/i],
  ["possible", /^(possible|pts\.? ?poss(ible)?|max(imum)?( points| score)?|out of|total( points)?|worth|points possible|value)$/i],
  ["earned", /^(earned|points( earned)?|pts( earned)?|raw( score)?)$/i],
  ["score", /^(score|grade|mark|result)$/i],
  ["date", /^(due( date)?|date( due)?|assigned( date)?|date)$/i],
  ["category", /^(category|type|assignment type|group|cat\.?)$/i],
  ["title", /^(assignment( name)?|name|title|description|task|item)$/i],
];

const DATE_RE =
  /^(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2,4}))?$|^(\d{4})-(\d{2})-(\d{2})$/;
const FRACTION_RE = /^(-?\d+(?:\.\d+)?)\s*(?:\/|out of|of)\s*(\d+(?:\.\d+)?)$/i;
const PERCENT_RE = /^(\d+(?:\.\d+)?)\s*%$/;
const NUMBER_RE = /^-?\d+(?:\.\d+)?$/;
const MISSING_RE = /^(m|missing|msg|0\s*\(m\)|z)$/i;
const SKIP_RE = /^(ex|exc|excused|exempt|x|inc|incomplete|n\/?a)$/i;
const BLANK_RE = /^(|-+|—|\*+|ng|not graded|pending|tbd|ungraded)$/i;
const LETTER_RE = /^[A-F][+-]?$/;
const WEIGHT_LINE_RE = /^(.+?)[\s:–—-]+(\d+(?:\.\d+)?)\s*%(?:\s*(?:of (?:the )?(?:final )?grade|weight))?$/i;

const GRADE_SUFFIX_RE = /\s*\b(?:current|overall|term|total|final)?\s*(?:grade|average|avg|overall)\b\s*:?.*$/i;

const cellsOf = (line: string) =>
  (line.includes("\t") ? line.split("\t") : line.split(/\s{2,}/)).map((c) => c.trim());

function toIsoDate(cell: string, now: Date): string | null {
  const m = DATE_RE.exec(cell.trim());
  if (!m) return null;
  let y: number, mo: number, d: number;
  if (m[4]) {
    [y, mo, d] = [Number(m[4]), Number(m[5]), Number(m[6])];
  } else {
    mo = Number(m[1]);
    d = Number(m[2]);
    if (m[3]) {
      y = Number(m[3]);
      if (y < 100) y += 2000;
    } else {
      // No year: pick the year that puts the date closest to today.
      y = now.getFullYear();
      const candidate = new Date(y, mo - 1, d).getTime();
      const sixMonths = 182 * 86_400_000;
      if (candidate - now.getTime() > sixMonths) y -= 1;
      else if (now.getTime() - candidate > sixMonths) y += 1;
    }
  }
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  return `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

interface Score {
  earned: number | null;
  possible: number | null;
  missing: boolean;
  excused: boolean;
}

/** Reads one score cell: "18/20", "18 out of 20", "90%", "M", "Ex", or blank. */
function readScore(cell: string): Score | null {
  const c = cell.trim().replace(/,/g, "");
  if (SKIP_RE.test(c)) return { earned: null, possible: null, missing: false, excused: true };
  if (MISSING_RE.test(c)) return { earned: 0, possible: null, missing: true, excused: false };
  if (BLANK_RE.test(c)) return { earned: null, possible: null, missing: false, excused: false };
  let m = FRACTION_RE.exec(c);
  if (m) return { earned: Number(m[1]), possible: Number(m[2]), missing: false, excused: false };
  // "18/20 (90%)" or "18/20 B+"
  m = /^(-?\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)\b/.exec(c);
  if (m) return { earned: Number(m[1]), possible: Number(m[2]), missing: false, excused: false };
  m = PERCENT_RE.exec(c);
  if (m) return { earned: Number(m[1]), possible: 100, missing: false, excused: false };
  if (NUMBER_RE.test(c)) return { earned: Number(c), possible: null, missing: false, excused: false };
  return null;
}

function detectHeader(cells: string[]): Map<Column, number> | null {
  const map = new Map<Column, number>();
  cells.forEach((raw, i) => {
    const cell = raw.replace(/[:*]+$/, "").trim();
    for (const [col, re] of HEADER_PATTERNS) {
      if (re.test(cell) && !map.has(col)) {
        map.set(col, i);
        break;
      }
    }
  });
  const hasData = map.has("score") || map.has("earned") || map.has("percent");
  return map.size >= 2 && (map.has("title") || hasData) ? map : null;
}

const looksLikeTitle = (cell: string) =>
  /[a-z]/i.test(cell) && !DATE_RE.test(cell) && !LETTER_RE.test(cell) && readScore(cell) === null;

export function parsePastedGrades(text: string, now: Date = new Date()): PastedGrades {
  const lines = text.replace(/\r/g, "").split("\n").map((l) => l.trimEnd()).filter((l) => l.trim());
  const assignments: PastedAssignment[] = [];
  const weights = new Map<string, number>();
  const leadingText: string[] = [];
  let header: Map<Column, number> | null = null;
  let currentSection: string | null = null;
  const usedSections = new Set<string>();
  let skipped = 0;

  for (const line of lines) {
    const cells = cellsOf(line);
    const nonEmpty = cells.filter(Boolean);

    const maybeHeader = detectHeader(cells);
    if (maybeHeader) {
      header = maybeHeader;
      continue;
    }

    // "Tests 40%" / "Homework: 20%" — a category weight line.
    if (nonEmpty.length <= 2) {
      const w = WEIGHT_LINE_RE.exec(nonEmpty.join(" "));
      if (w && !/\d+\s*\/\s*\d+/.test(w[1]) && w[1].length <= 40) {
        weights.set(w[1].replace(/[:\s]+$/, "").trim(), Number(w[2]));
        continue;
      }
    }

    const row = header ? readHeaderRow(cells, header, now) : readLooseRow(nonEmpty, now);
    if (row === "excused") continue;
    if (row) {
      if (!row.categoryName && currentSection) {
        row.categoryName = currentSection;
        usedSections.add(currentSection);
      }
      assignments.push(row as PastedAssignment);
      continue;
    }

    // A single text cell between rows reads as a section heading (a category).
    if (nonEmpty.length === 1 && looksLikeTitle(nonEmpty[0]) && nonEmpty[0].length <= 40) {
      if (assignments.length === 0) leadingText.push(nonEmpty[0]);
      currentSection = nonEmpty[0].replace(/:$/, "");
      continue;
    }
    if (assignments.length === 0) leadingText.push(nonEmpty.join(" "));
    else if (nonEmpty.some((c) => readScore(c) || DATE_RE.test(c))) skipped++;
  }

  // Assignments without a category go to "Assignments".
  for (const a of assignments) if (!a.categoryName) a.categoryName = "Assignments";

  const names: string[] = [];
  for (const a of assignments) if (!names.includes(a.categoryName)) names.push(a.categoryName);
  const weightFor = (name: string) => {
    const key = [...weights.keys()].find((k) => k.toLowerCase() === name.toLowerCase());
    return key === undefined ? undefined : weights.get(key);
  };
  const weightsFound = names.length > 0 && names.every((n) => weightFor(n) !== undefined);
  const categories = names.map((name) => ({
    name,
    weight: weightsFound ? weightFor(name)! : Math.round((100 / names.length) * 10) / 10,
  }));

  // The class name, without the grade a portal prints beside it ("Current Grade: 89.40% B+").
  const courseName =
    leadingText
      .map((l) => l.replace(GRADE_SUFFIX_RE, "").trim())
      .find(
        (l) =>
          l.length <= 80 && /[a-z]/i.test(l) && !WEIGHT_LINE_RE.test(l) &&
          !usedSections.has(l.replace(/:$/, "")),
      ) ?? null;

  return { courseName, categories, weightsFound, assignments, skipped };
}

type RowResult = Omit<PastedAssignment, "categoryName"> & { categoryName: string } | "excused" | null;

function finish(
  title: string,
  categoryName: string,
  dueDate: string | null,
  score: Score | null,
  possibleOverride: number | null,
): RowResult {
  if (!title) return null;
  if (score?.excused) return "excused";
  let possible = possibleOverride ?? score?.possible ?? null;
  let earned = score?.earned ?? null;
  if (possible === null) {
    // A bare number with no "out of": treat it as a percentage.
    possible = 100;
  }
  if (!(possible > 0)) return "excused"; // zero-point items don't count toward the grade
  if (earned !== null && !Number.isFinite(earned)) earned = null;
  return {
    title,
    categoryName,
    dueDate,
    pointsEarned: earned,
    pointsPossible: possible,
    missing: score?.missing ?? false,
  };
}

function readHeaderRow(cells: string[], h: Map<Column, number>, now: Date): RowResult {
  const get = (c: Column) => (h.has(c) ? (cells[h.get(c)!] ?? "").trim() : "");
  let title = get("title");
  if (!title) {
    const used = new Set(h.values());
    title = cells.find((c, i) => !used.has(i) && looksLikeTitle(c.trim()))?.trim() ?? "";
  }
  if (!title || detectHeader(cells)) return null;

  const possibleCell = get("possible").replace(/,/g, "");
  let possible = NUMBER_RE.test(possibleCell) ? Number(possibleCell) : null;
  // Possible read as 0 (a misread "50"): work it out from the score and percent.
  if (possible === 0) {
    const earned = Number(get(h.has("score") ? "score" : "earned"));
    const pct = Number(get("percent").replace("%", ""));
    if (earned > 0 && pct > 0) possible = Math.round((earned * 100) / pct);
  }

  // The points score ("18/20", "18" with a Possible column, "M", "Ex"…).
  const primaryRaw = h.has("score") ? get("score") : get("earned");
  let score = readScore(primaryRaw);
  if (score && score.earned !== null && !score.missing) {
    if (PERCENT_RE.test(primaryRaw.trim()) && possible !== null) {
      score = { ...score, earned: (score.earned * possible) / 100, possible };
    } else if (score.possible === null && possible !== null) {
      score = { ...score, possible };
    }
  }
  if (score?.missing && possible !== null) score = { ...score, possible };

  // Fall back to the percent column when there's no points score.
  const pending = !score || (score.earned === null && !score.missing && !score.excused);
  if (pending && h.has("percent")) {
    const pct = readScore(get("percent"));
    if (pct && (pct.earned !== null || pct.missing || pct.excused)) {
      const base = possible ?? 100;
      score = { ...pct, earned: pct.earned === null ? null : (pct.earned * base) / 100, possible: base };
    }
  }
  if (score && score.possible === null && possible !== null) score = { ...score, possible };
  if (!score && possible !== null) score = { earned: null, possible, missing: false, excused: false };

  const date = toIsoDate(get("date"), now);
  // A title alone (stray text, or a misread from a photo) isn't an assignment.
  const graded = score && (score.earned !== null || score.possible !== null || score.missing || score.excused);
  if (!graded && !date && !get("category")) return null;
  return finish(title, get("category"), date, score, null);
}

function readLooseRow(cells: string[], now: Date): RowResult {
  if (cells.length < 2) return null;
  let date: string | null = null;
  let score: Score | null = null;
  let possible: number | null = null;
  const texts: string[] = [];
  const numbers: number[] = [];

  // "9/10" is a date or a score. Prefer a date with a year; once a row has a
  // date, a yearless "m/d" cell is read as a score instead.
  const hasFullDate = cells.some((c) => /\d{4}|\d+[/-]\d+[/-]\d+/.test(c) && toIsoDate(c, now));
  for (const cell of cells) {
    const yearless = /^\d{1,2}[/-]\d{1,2}$/.test(cell);
    const asDate: string | null = yearless && (hasFullDate || date) ? null : toIsoDate(cell, now);
    if (asDate) {
      date ??= asDate; // first date is usually the due date
      continue;
    }
    if (LETTER_RE.test(cell)) continue;
    const s = readScore(cell);
    if (s && NUMBER_RE.test(cell.replace(/,/g, ""))) {
      numbers.push(Number(cell.replace(/,/g, "")));
      continue;
    }
    if (s) {
      if (!score || (score.possible === null && s.possible !== null)) score = s;
      continue;
    }
    texts.push(cell);
  }

  // Two bare numbers side by side: earned then possible ("18  20").
  if (!score && numbers.length >= 2) {
    score = { earned: numbers[0], possible: numbers[1], missing: false, excused: false };
  } else if (!score && numbers.length === 1) {
    score = { earned: numbers[0], possible: null, missing: false, excused: false };
  } else if (score && score.possible === null && numbers.length >= 1) {
    possible = numbers[0];
  }
  if (!score && !date) return null; // nothing that looks like a grade row
  const [title = "", category = ""] = texts;
  return finish(title, texts.length > 1 ? category : "", date, score, possible);
}
