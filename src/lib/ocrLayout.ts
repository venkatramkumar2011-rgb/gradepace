/**
 * Turns the words an on-device OCR engine found on a gradebook screenshot or
 * photo back into the table it came from: tab-separated rows, with an empty
 * cell wherever the page had a blank (an ungraded score), so the paste parser
 * in gradePaste.ts can read it exactly like grades copied from MiStar.
 *
 * Pure and dependency-free, so it is unit-tested without an OCR engine.
 */

export interface OcrWord {
  text: string;
  /** 0 to 100, as the engine reports it. */
  conf: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

interface Cell {
  text: string;
  x0: number;
  x1: number;
  conf: number;
}

/** Characters that are table borders, not text. */
const BORDER_RE = /^[|¦‖[\]{}_]+$/;
/** A cell that is a number, score, date or percent, possibly with misread digits. */
const NUMERIC_LIKE_RE = /^[\dOoIlSB|.,/%:()+\s-]+$/;
const DIGIT_SWAPS: Record<string, string> = { O: "0", o: "0", I: "1", l: "1", "|": "1", S: "5", B: "8" };
/** "Tests 50%": a category weight. Several can sit on one line. */
const WEIGHT_PAIR = /([A-Za-z][A-Za-z &/'-]*?)[\s:–-]+(\d{1,3}(?:\.\d+)?)\s*%/g;
/** Words that make a row the table's header. */
const HEADER_WORD = /^(assignments?( name)?|category|type|due( date)?|date|score|points?|possible|pts\.?|grade|description|name|title)$/i;
/** Headings a clipped or half-read one ("Sc", "Poss") can be completed to. */
const HEADINGS = ["Assignment", "Category", "Due Date", "Score", "Possible", "Points", "Grade", "Type", "Description"];
/** Folds characters OCR confuses (8 and S, 0 and O, 1 and l) so headings can be compared. */
const lookAlike = (s: string) =>
  s.toLowerCase().replace(/[.:;,]/g, "").replace(/[85]/g, "s").replace(/0/g, "o").replace(/[1i|]/g, "l").replace(/6/g, "g");
/** How OCR tends to read a lone "%" column heading. */
const PERCENT_MISREAD = /^(%|yo|%o|o\/o|0\/0|°\/o|9o)$/i;

/** Splits "Tests 50% Labs 30%" into one weight per line; null if the text is anything else. */
function weightLines(text: string): string[] | null {
  const pairs = [...text.matchAll(WEIGHT_PAIR)];
  if (pairs.length === 0 || text.replace(WEIGHT_PAIR, "").replace(/[\s,;|]/g, "") !== "") return null;
  return pairs.map((m) => `${m[1].trim()} ${m[2]}%`);
}

/** Fixes letters OCR commonly reads in place of digits, in number-like cells only. */
export function fixDigits(cell: string): string {
  if (!/\d/.test(cell) || !NUMERIC_LIKE_RE.test(cell)) return cell;
  return cell.replace(/[OoIlSB|]/g, (c) => DIGIT_SWAPS[c]).replace(/\s*([/%])\s*/g, "$1");
}

const median = (xs: number[]) => {
  if (xs.length === 0) return 0;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
};

/**
 * Undoes the slope of a photo taken at an angle, from the word positions alone:
 * finds the turn (up to 10 degrees either way) that lines the words up into the
 * sharpest rows. The phone's own readers handle a tilted picture fine, but
 * across a wide table even 2 degrees moves the last column down a whole row.
 * `angle` is in degrees, turned about the top left corner.
 */
export function straighten(words: OcrWord[]): { words: OcrWord[]; angle: number } {
  if (words.length < 8) return { words, angle: 0 };
  const height = median(words.map((w) => w.y1 - w.y0)) || 1;
  const bin = height / 4;
  const centres = words.map((w) => [(w.x0 + w.x1) / 2, (w.y0 + w.y1) / 2]);
  const turned = ([x, y]: number[], deg: number) => {
    const a = (-deg * Math.PI) / 180;
    return [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
  };
  // Words sharing a thin strip score together, so sharp rows beat smeared ones.
  const sharpness = (deg: number) => {
    const strips = new Map<number, number>();
    for (const c of centres) {
      const at = turned(c, deg)[1] / bin;
      const low = Math.floor(at);
      strips.set(low, (strips.get(low) ?? 0) + low + 1 - at);
      strips.set(low + 1, (strips.get(low + 1) ?? 0) + at - low);
    }
    let sum = 0;
    for (const n of strips.values()) sum += n * n;
    return sum;
  };
  let angle = 0;
  let score = sharpness(0) * 1.02;
  for (let tenths = -100; tenths <= 100; tenths++) {
    const s = sharpness(tenths / 10);
    if (s > score) [angle, score] = [tenths / 10, s];
  }
  if (Math.abs(angle) < 0.15) return { words, angle: 0 };
  const straight = words.map((w, i) => {
    const [x, y] = turned(centres[i], angle);
    const halfW = (w.x1 - w.x0) / 2;
    const halfH = (w.y1 - w.y0) / 2;
    return { ...w, x0: x - halfW, x1: x + halfW, y0: y - halfH, y1: y + halfH };
  });
  return { words: straight, angle };
}

/**
 * Drops words a reader imagined: one tall "word" made of marks stacked on two
 * rows (two M's read as "82"), which would glue those rows together, and scraps
 * read a second time on top of a longer word. Their cells come back as blanks,
 * which are read again up close.
 */
function dropGhosts(words: OcrWord[], height: number): OcrWord[] {
  const isTall = (w: OcrWord) => w.y1 - w.y0 > height * 2;
  const centre = (w: OcrWord) => (w.y0 + w.y1) / 2;
  return words.filter((w) => {
    if (isTall(w)) {
      const beside = words.filter((o) => !isTall(o) && centre(o) > w.y0 && centre(o) < w.y1).map(centre);
      return beside.length === 0 || Math.max(...beside) - Math.min(...beside) < height;
    }
    return !words.some((o) => {
      if (o === w || isTall(o) || o.text.length <= w.text.length) return false;
      const over =
        Math.max(0, Math.min(w.x1, o.x1) - Math.max(w.x0, o.x0)) *
        Math.max(0, Math.min(w.y1, o.y1) - Math.max(w.y0, o.y0));
      return over > 0.7 * (w.x1 - w.x0) * (w.y1 - w.y0);
    });
  });
}

/** Groups words into lines by their vertical centres, tolerating a slight tilt. */
function toLines(words: OcrWord[], height: number): OcrWord[][] {
  const lines: { y: number; words: OcrWord[] }[] = [];
  const centre = (w: OcrWord) => (w.y0 + w.y1) / 2;
  for (const w of [...words].sort((a, b) => centre(a) - centre(b))) {
    const line = lines.find((l) => Math.abs(l.y - centre(w)) <= height * 0.6);
    if (line) {
      line.words.push(w);
      line.y += (centre(w) - line.y) / line.words.length;
    } else {
      lines.push({ y: centre(w), words: [w] });
    }
  }
  return lines.sort((a, b) => a.y - b.y).map((l) => l.words.sort((a, b) => a.x0 - b.x0));
}

/** Splits a line into cells wherever the gap between words is wider than a letter height. */
function toCells(line: OcrWord[], height: number): Cell[] {
  const cells: Cell[] = [];
  for (const w of line) {
    const last = cells[cells.length - 1];
    if (last && w.x0 - last.x1 <= height) {
      last.text += ` ${w.text}`;
      last.x1 = Math.max(last.x1, w.x1);
      last.conf = Math.min(last.conf, w.conf);
    } else {
      cells.push({ text: w.text, x0: w.x0, x1: w.x1, conf: w.conf });
    }
  }
  return cells.map((c) => ({ ...c, text: fixDigits(c.text) }));
}

/**
 * Finds the table's columns from the vertical strips of whitespace that run
 * through every row (rows with three or more cells, so titles and weight lines
 * that span the page don't fill the gaps).
 */
function findColumns(rows: Cell[][]): [number, number][] {
  const table = rows.filter((r) => r.length >= 3);
  if (table.length < 2) return [];
  const left = Math.min(...table.flatMap((r) => r.map((c) => c.x0)));
  const right = Math.max(...table.flatMap((r) => r.map((c) => c.x1)));
  const width = Math.ceil(right - left) + 1;
  const coverage = new Uint16Array(width);
  for (const row of table)
    for (const c of row)
      for (let x = Math.floor(c.x0 - left); x <= Math.ceil(c.x1 - left) && x < width; x++) coverage[x]++;
  // A strip a stray long title crosses still counts as a gap.
  const gapAt = Math.floor(table.length * 0.15);
  const columns: [number, number][] = [];
  let start: number | null = null;
  for (let x = 0; x <= width; x++) {
    const filled = x < width && coverage[x] > gapAt;
    if (filled && start === null) start = x;
    if (!filled && start !== null) {
      columns.push([start + left, x - 1 + left]);
      start = null;
    }
  }
  return columns.length >= 2 ? columns : [];
}

function columnOf(cell: Cell, columns: [number, number][]): number {
  let best = 0;
  let bestOverlap = -Infinity;
  columns.forEach(([a, b], i) => {
    const overlap = Math.min(b, cell.x1) - Math.max(a, cell.x0);
    if (overlap > bestOverlap) {
      bestOverlap = overlap;
      best = i;
    }
  });
  return best;
}

/**
 * Rebuilds the page as text: one line per row, table rows tab-separated with
 * blanks kept in place. `unsure` counts number cells the engine wasn't
 * confident about, so the review screen can ask for a closer look. `blanks`
 * are empty cells in columns that are mostly filled: short text like "50" or
 * "M" that a whole-page read often misses, worth reading again on its own.
 */
export function layoutText(words: OcrWord[]): { text: string; unsure: number; blanks: Box[] } {
  const clean = words
    .map((w) => ({ ...w, text: w.text.trim() }))
    // "S0%" is 50%, even in the middle of a line of weights.
    .map((w) => (w.text.endsWith("%") ? { ...w, text: fixDigits(w.text) } : w))
    .filter((w) => w.text && !BORDER_RE.test(w.text) && (w.conf >= 30 || /[a-z0-9]/i.test(w.text)));
  if (clean.length === 0) return { text: "", unsure: 0, blanks: [] };

  const height = median(clean.map((w) => w.y1 - w.y0)) || 1;
  const rows = toLines(dropGhosts(clean, height), height)
    // Low-confidence scraps (the edge of a photo, a reflection, a keyboard) aren't text.
    .filter((line) =>
      line.length === 1
        ? line[0].conf >= 55 || SCORE_LIKE.test(line[0].text)
        : line.reduce((sum, w) => sum + w.conf, 0) / line.length >= 45,
    )
    .map((line) => {
    const cells = toCells(line, height);
    const top = Math.min(...line.map((w) => w.y0));
    const bottom = Math.max(...line.map((w) => w.y1));
    // A heading reads "%" as "Yo" more often than not.
    const headings = cells.filter((c) => HEADER_WORD.test(c.text)).length;
    const wordsOnly = cells.length >= 3 && !cells.some((c) => /\d/.test(c.text));
    if (headings >= 2 || (headings >= 1 && wordsOnly))
      for (const c of cells) {
        if (PERCENT_MISREAD.test(c.text)) c.text = "%";
        else if (!HEADER_WORD.test(c.text) && /^[a-z0-9]{2,}[.:;,]?$/i.test(c.text) && /[a-z]/i.test(c.text)) {
          const fits = HEADINGS.filter((h) => lookAlike(h).startsWith(lookAlike(c.text)));
          if (fits.length === 1) c.text = fits[0];
        }
      }
    return { cells, top, bottom, weights: weightLines(cells.map((c) => c.text).join(" ")) };
  });
  const columns = findColumns(rows.filter((r) => !r.weights).map((r) => r.cells));

  let unsure = 0;
  const slotted = rows.map(({ cells, weights }) => {
    for (const c of cells) if (/\d/.test(c.text) && c.conf < 70) unsure++;
    if (weights || cells.length < 2 || columns.length === 0) return null;
    const slots: string[] = columns.map(() => "");
    for (const c of cells) {
      const i = columnOf(c, columns);
      slots[i] = slots[i] ? `${slots[i]} ${c.text}` : c.text;
    }
    return slots;
  });

  unsure += restorePoints(slotted);
  restoreDates(slotted);
  nameColumnsByContent(slotted);
  matchCategories(slotted, rows);
  unsure += fillPossible(slotted);
  const table = slotted.filter((s): s is string[] => s !== null);
  const filled = columns.map((_, i) => table.filter((s) => s[i]).length / Math.max(1, table.length));
  const blanks: Box[] = [];
  slotted.forEach((slots, r) => {
    if (!slots) return;
    slots.forEach((v, i) => {
      if (v || filled[i] < 0.5) return;
      const pad = height * 0.3;
      blanks.push({ x0: columns[i][0] - pad, x1: columns[i][1] + pad, y0: rows[r].top - pad, y1: rows[r].bottom + pad });
    });
  });

  const lines = rows.map(({ cells, weights }, r) =>
    weights ? weights.join("\n") : slotted[r] ? slotted[r]!.join("\t") : cells.map((c) => c.text).join("\t"),
  );
  return { text: lines.join("\n"), unsure, blanks: blanks.slice(0, 40) };
}

/**
 * Puts back decimal points a blurry photo lost: in a column where most numbers
 * are printed like "87.50", a "8750", "87 50" or "87,50" is missing its point.
 * Returns how many were fixed, to flag for review.
 */
function restorePoints(slotted: (string[] | null)[]): number {
  const table = slotted.filter((s): s is string[] => s !== null);
  let fixed = 0;
  for (let i = 0; i < (table[0]?.length ?? 0); i++) {
    const numbers = table.filter((s) => /^\d[\d., ]*%{0,2}$/.test(s[i]));
    const whole = numbers.filter((s) => /^\d{1,3}\.\d\d%?$/.test(s[i])).length;
    if (whole < 3 || whole < numbers.length / 2) continue;
    for (const s of numbers) {
      const m = /^(\d{1,3})[., ]?(\d\d)(%?)%?$/.exec(s[i]);
      if (!m || s[i] === `${m[1]}.${m[2]}${m[3]}`) continue;
      s[i] = `${m[1]}.${m[2]}${m[3]}`;
      fixed++;
    }
  }
  return fixed;
}

/** Puts back a slash a blurry photo lost, in cells that are otherwise a full date ("0903/2026"). */
function restoreDates(slotted: (string[] | null)[]) {
  for (const s of slotted)
    s?.forEach((c, i) => {
      const m = /^(0[1-9]|1[0-2])\/?([0-2]\d|3[01])\/?(20\d\d)$/.exec(c);
      if (m) s[i] = `${m[1]}/${m[2]}/${m[3]}`;
    });
}

/** How many single-letter changes turn one word into the other. */
function lettersApart(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++)
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}

/**
 * A category misread by a letter or two ("Quzzes") would become a category of its
 * own, with no weight. The spelling the column uses at least twice wins, first in
 * the page's list of weights and then for the odd ones out in the column.
 */
function matchCategories(slotted: (string[] | null)[], lines: { weights: string[] | null }[]) {
  const h = slotted.findIndex((s) => s && s.filter((c) => HEADER_WORD.test(c) || c === "%").length >= 2);
  if (h < 0) return;
  const cat = slotted[h]!.findIndex((c) => /^(category|type)$/i.test(c));
  if (cat < 0) return;
  const rows = slotted.slice(h + 1).filter((s): s is string[] => s !== null && Boolean(s[cat]));
  const uses = new Map<string, number>();
  for (const s of rows) uses.set(s[cat], (uses.get(s[cat]) ?? 0) + 1);
  const common = [...uses].filter(([, n]) => n >= 2).map(([name]) => name);

  /** The one name in the list this is a misreading of. "Quiz 1" and "Quiz 2" are different, not misread. */
  const meant = (name: string, names: string[]) => {
    if (name.length < 5 || names.includes(name)) return name;
    const digits = name.replace(/\D/g, "");
    const near = names.filter(
      (n) => n.replace(/\D/g, "") === digits && lettersApart(n.toLowerCase(), name.toLowerCase()) <= 2,
    );
    return near.length === 1 ? near[0] : name;
  };
  const weighted: string[] = [];
  for (const line of lines)
    line.weights = line.weights?.map((w) => {
      const [, name, share] = /^(.*) ([\d.]+%)$/.exec(w)!;
      weighted.push(meant(name, common));
      return `${weighted[weighted.length - 1]} ${share}`;
    }) ?? null;
  for (const s of rows)
    if (weighted.length > 0 || !common.includes(s[cat])) s[cat] = meant(s[cat], weighted.length > 0 ? weighted : common);
}

/** A score cell: a number, "18/20", or a missing or excused mark. */
const SCORE_LIKE = /^(-?\d+(\.\d+)?(\s*\/\s*\d+(\.\d+)?)?|m|missing|z|ex|exc|excused|x|inc)$/i;

/** A percentage cell as gradebooks print it: "90.0", "100", "92.5%". */
const PERCENT_LIKE = /^\d{1,3}(\.\d+|%|\.\d+%)$/;

/**
 * When a heading was unreadable, names the column from what it holds: an
 * unlabelled column of percentages ("90.0") is "%", and one of mostly scores
 * (numbers, M, Ex) is "Score". The parser needs both to read a row right.
 */
function nameColumnsByContent(slotted: (string[] | null)[]) {
  const h = slotted.findIndex((s) => s && s.filter((c) => HEADER_WORD.test(c) || c === "%").length >= 2);
  if (h < 0) return;
  const header = slotted[h]!;
  const data = slotted.slice(h + 1).filter((s): s is string[] => s !== null);
  const pick = (test: RegExp, min: number) => {
    let best = -1;
    let bestShare = min;
    header.forEach((label, i) => {
      if (HEADER_WORD.test(label) || label === "%") return;
      const filled = data.map((r) => r[i]).filter(Boolean);
      const share = filled.length >= 2 ? filled.filter((c) => test.test(c)).length / filled.length : 0;
      if (share >= bestShare) [best, bestShare] = [i, share];
    });
    return best;
  };
  if (!header.includes("%")) {
    const i = pick(PERCENT_LIKE, 0.8);
    if (i >= 0) header[i] = "%";
  }
  if (!header.some((c) => /^(score|points?|pts\.?|grade|earned|mark)$/i.test(c))) {
    const i = pick(SCORE_LIKE, 0.6);
    if (i >= 0) header[i] = "Score";
  }
}

/**
 * Points possible that read as blank or 0 (a misread "50") on an assignment:
 * filled with what the other assignments in its category are worth when at
 * least two of them agree. Returns how many were filled, to flag for review.
 */
function fillPossible(slotted: (string[] | null)[]): number {
  const h = slotted.findIndex((s) => s && s.filter((c) => HEADER_WORD.test(c) || c === "%").length >= 2);
  if (h < 0) return 0;
  const header = slotted[h]!;
  const p = header.findIndex((c) => /^(possible|pts\.? ?poss(ible)?|out of|max(imum)?)$/i.test(c));
  const cat = header.findIndex((c) => /^(category|type)$/i.test(c));
  if (p < 0 || cat < 0) return 0;
  const rows = slotted.slice(h + 1).filter((s): s is string[] => s !== null && Boolean(s[cat]));
  let filled = 0;
  for (const row of rows) {
    if (row[p] !== "" && row[p] !== "0") continue;
    const counts = new Map<string, number>();
    for (const other of rows)
      if (other !== row && other[cat] === row[cat] && /^\d+(\.\d+)?$/.test(other[p]) && Number(other[p]) > 0)
        counts.set(other[p], (counts.get(other[p]) ?? 0) + 1);
    const [value, count] = [...counts].sort((a, b) => b[1] - a[1])[0] ?? ["", 0];
    if (count >= 2) {
      row[p] = value;
      filled++;
    }
  }
  return filled;
}

/** The class's overall percentage, when the page shows one ("Current Grade: 92.4% A-"). */
export function readOverallPercent(text: string): number | null {
  const m = /\b(?:current|overall|term|total|average|avg|grade)\b\D{0,24}?(\d{1,3}(?:\.\d+)?)\s*%/i.exec(text);
  if (!m) return null;
  const pct = Number(m[1]);
  return pct >= 0 && pct <= 150 ? pct : null;
}
