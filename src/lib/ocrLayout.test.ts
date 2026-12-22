import { test } from "node:test";
import assert from "node:assert/strict";
import { fixDigits, layoutText, readOverallPercent, straighten, type OcrWord } from "./ocrLayout.ts";
import { parsePastedGrades } from "./gradePaste.ts";

// Builds words the way an OCR engine reports them: one box per word.
// Each row is a y position and a list of [x, text] pairs; words are 12 px tall
// and 9 px per character wide.
function page(rows: [number, [number, string][]][], conf = 92): OcrWord[] {
  return rows.flatMap(([y, words]) =>
    words.map(([x, text]) => ({ text, conf, x0: x, y0: y, x1: x + text.length * 9, y1: y + 12 })),
  );
}

const NOW = new Date(2026, 11, 16);

test("rebuilds a MiStar-style table into tab-separated rows", () => {
  const words = page([
    [10, [[20, "AP"], [42, "Biology"]]],
    [40, [[20, "Assignment"], [260, "Category"], [400, "Due"], [430, "Date"], [520, "Score"], [600, "Possible"]]],
    [70, [[20, "Cell"], [62, "Lab"], [260, "Labs"], [400, "9/15/2026"], [520, "18"], [600, "20"]]],
    [100, [[20, "Unit"], [64, "1"], [80, "Test"], [260, "Tests"], [400, "9/30/2026"], [520, "41"], [600, "50"]]],
    // Not graded yet: the score cell is empty and the columns must not shift.
    [130, [[20, "Unit"], [64, "2"], [80, "Test"], [260, "Tests"], [400, "12/18/2026"], [600, "50"]]],
  ]);
  const { text } = layoutText(words);
  const lines = text.split("\n");
  assert.equal(lines[0], "AP Biology");
  assert.deepEqual(lines[2].split("\t"), ["Cell Lab", "Labs", "9/15/2026", "18", "20"]);
  assert.deepEqual(lines[4].split("\t"), ["Unit 2 Test", "Tests", "12/18/2026", "", "50"]);

  const parsed = parsePastedGrades(text, NOW);
  assert.equal(parsed.courseName, "AP Biology");
  assert.equal(parsed.assignments.length, 3);
  const [lab, , unit2] = parsed.assignments;
  assert.deepEqual(
    { title: lab.title, cat: lab.categoryName, due: lab.dueDate, earned: lab.pointsEarned, possible: lab.pointsPossible },
    { title: "Cell Lab", cat: "Labs", due: "2026-09-15", earned: 18, possible: 20 },
  );
  assert.equal(unit2.pointsEarned, null);
  assert.equal(unit2.pointsPossible, 50);
});

test("groups slightly tilted rows from a phone photo", () => {
  const words = page([
    [40, [[20, "Assignment"], [260, "Score"], [360, "Possible"]]],
    [70, [[20, "Quiz"], [60, "1"], [260, "8"], [360, "10"]]],
    [100, [[20, "Quiz"], [60, "2"], [260, "9"], [360, "10"]]],
  ]).map((w) => ({ ...w, y0: w.y0 + w.x0 / 60, y1: w.y1 + w.x0 / 60 })); // drifts 6 px across the row
  const parsed = parsePastedGrades(layoutText(words).text, NOW);
  assert.deepEqual(
    parsed.assignments.map((a) => [a.title, a.pointsEarned, a.pointsPossible]),
    [["Quiz 1", 8, 10], ["Quiz 2", 9, 10]],
  );
});

test("drops table border marks and keeps weight lines whole", () => {
  const words = page([
    [10, [[20, "Tests"], [70, "40%"]]],
    [30, [[20, "Homework"], [100, "60%"]]],
    [60, [[10, "|"], [20, "Assignment"], [250, "|"], [260, "Category"], [400, "Score"]]],
    [90, [[10, "|"], [20, "HW"], [44, "1"], [250, "|"], [260, "Homework"], [400, "10/10"]]],
    [120, [[10, "|"], [20, "Test"], [60, "A"], [250, "|"], [260, "Tests"], [400, "45/50"]]],
  ]);
  const parsed = parsePastedGrades(layoutText(words).text, NOW);
  assert.equal(parsed.weightsFound, true);
  assert.deepEqual(parsed.categories, [
    { name: "Homework", weight: 60 },
    { name: "Tests", weight: 40 },
  ]);
  assert.deepEqual(parsed.assignments.map((a) => a.title), ["HW 1", "Test A"]);
});

test("fixes letters misread as digits in number cells only", () => {
  assert.equal(fixDigits("1O/2O"), "10/20");
  assert.equal(fixDigits("9l%"), "91%");
  assert.equal(fixDigits("S0"), "50");
  assert.equal(fixDigits("9/l5/2026"), "9/15/2026");
  assert.equal(fixDigits("Lab"), "Lab");
  assert.equal(fixDigits("Ex"), "Ex");
  assert.equal(fixDigits("M"), "M");
  assert.equal(fixDigits("Unit 1"), "Unit 1");
});

test("counts low-confidence numbers so the review can warn", () => {
  const words = page([
    [40, [[20, "Assignment"], [260, "Score"]]],
    [70, [[20, "Quiz"], [60, "1"], [260, "8"]]],
  ]).map((w) => (w.text === "8" ? { ...w, conf: 40 } : w));
  assert.equal(layoutText(words).unsure, 1);
});

test("finds the overall grade MiStar shows", () => {
  assert.equal(readOverallPercent("AP Biology\nCurrent Grade: 92.4% A-\nAssignment\tScore"), 92.4);
  assert.equal(readOverallPercent("Term Average 88 %"), 88);
  assert.equal(readOverallPercent("Quiz 1\t9/10"), null);
});

test("returns nothing for an empty page", () => {
  assert.deepEqual(layoutText([]), { text: "", unsure: 0, blanks: [] });
});

test("splits category weights shown side by side into weight lines", () => {
  const words = page([
    [10, [[20, "Tests"], [70, "50%"], [150, "Labs"], [196, "30%"], [270, "Homework"], [350, "20%"]]],
    [40, [[20, "Assignment"], [260, "Category"], [400, "Score"]]],
    [70, [[20, "Lab"], [50, "1"], [260, "Labs"], [400, "9/10"]]],
    [100, [[20, "Test"], [60, "1"], [260, "Tests"], [400, "40/50"]]],
  ]);
  const { text } = layoutText(words);
  assert.deepEqual(text.split("\n").slice(0, 3), ["Tests 50%", "Labs 30%", "Homework 20%"]);
  assert.deepEqual(text.split("\n")[4].split("\t"), ["Lab 1", "Labs", "9/10"], "no extra columns from the weights row");
  // Also when the reader joins them into one cell.
  const joined = layoutText(page([[10, [[20, "Tests"], [70, "50%"], [110, "Labs"], [156, "30%"]]]])).text;
  assert.equal(joined, "Tests 50%\nLabs 30%");
  const overall = layoutText(page([[10, [[20, "Current"], [90, "Grade:"], [150, "91.2%"], [210, "A-"]]]])).text;
  assert.ok(!overall.includes("\n"), "an overall grade isn't a weight");
});

test("reads a % header misread as 'Yo' so a blank score falls back to it", () => {
  const words = page([
    [40, [[20, "Assignment"], [260, "Score"], [360, "Possible"], [460, "Yo"]]],
    [70, [[20, "Enzyme"], [80, "Lab"], [360, "25"], [460, "0.0"]]],
    [100, [[20, "Quiz"], [60, "1"], [260, "9"], [360, "10"], [460, "90.0"]]],
  ]);
  const { text } = layoutText(words);
  assert.equal(text.split("\n")[0].split("\t")[3], "%");
  const [enzyme] = parsePastedGrades(text, NOW).assignments;
  assert.deepEqual([enzyme.pointsEarned, enzyme.pointsPossible], [0, 25]);
});

test("points at blank cells in mostly-filled columns for a second look", () => {
  const words = page([
    [40, [[20, "Assignment"], [260, "Score"], [360, "Possible"]]],
    [70, [[20, "Quiz"], [60, "1"], [260, "8"], [360, "10"]]],
    [100, [[20, "Quiz"], [60, "2"], [360, "10"]]], // score didn't read
    [130, [[20, "Quiz"], [60, "3"], [260, "9"], [360, "10"]]],
  ]);
  const { blanks } = layoutText(words);
  assert.equal(blanks.length, 1);
  const [b] = blanks;
  assert.ok(b.x0 <= 260 && b.x1 >= 269, "covers the score column");
  assert.ok(b.y0 <= 100 && b.y1 >= 112 && b.y1 < 130, "covers only that row");

  // Filling it in puts the value in the right cell.
  const filled = layoutText([...words, { text: "7", conf: 80, ...b }]).text;
  assert.deepEqual(filled.split("\n")[2].split("\t"), ["Quiz 2", "7", "10"]);
});

test("completes a clipped heading when only one fits", () => {
  const words = page([
    [40, [[20, "Assignment"], [260, "Sc"], [360, "Poss"], [460, "Po"]]],
    [70, [[20, "Quiz"], [60, "1"], [260, "Ex"], [360, "10"], [460, "x"]]],
    [100, [[20, "Quiz"], [60, "2"], [260, "9"], [360, "10"], [460, "y"]]],
  ]);
  assert.deepEqual(layoutText(words).text.split("\n")[0].split("\t"), ["Assignment", "Score", "Possible", "Po"]);
  const lookAlike = page([
    [40, [[20, "Assignment"], [260, "8c:"], [360, "Possible"]]],
    [70, [[20, "Quiz"], [60, "1"], [260, "Ex"], [360, "10"]]],
  ]);
  assert.equal(layoutText(lookAlike).text.split("\n")[0].split("\t")[1], "Score", "8 read in place of S");
});

test("names an unreadable score heading from what its column holds", () => {
  const words = page([
    [40, [[20, "Assignment"], [180, "Category"], [300, "Be:"], [400, "Possible"], [500, "%"]]],
    [70, [[20, "Quiz"], [60, "1"], [180, "Quizzes"], [300, "8"], [400, "10"], [500, "80.0"]]],
    [100, [[20, "Quiz"], [60, "2"], [180, "Quizzes"], [300, "Ex"], [400, "10"]]],
    [130, [[20, "Quiz"], [60, "3"], [180, "Quizzes"], [300, "M"], [400, "10"], [500, "0.0"]]],
  ]);
  const { text } = layoutText(words);
  assert.equal(text.split("\n")[0].split("\t")[2], "Score");
  const parsed = parsePastedGrades(text, NOW);
  assert.deepEqual(parsed.assignments.map((a) => [a.title, a.pointsEarned, a.missing]), [
    ["Quiz 1", 8, false],
    ["Quiz 3", 0, true],
  ]);
});

test("names an unreadable % heading from its column of percentages", () => {
  const words = page([
    [40, [[20, "Assignment"], [300, "Score"], [400, "Possible"]]],
    [70, [[20, "Quiz"], [60, "1"], [300, "8"], [400, "10"], [500, "80.0"]]],
    [100, [[20, "Enzyme"], [80, "Lab"], [400, "25"], [500, "0.0"]]], // the M didn't read
    [130, [[20, "Quiz"], [60, "2"], [300, "9"], [400, "10"], [500, "90.0"]]],
  ]);
  const { text } = layoutText(words);
  assert.equal(text.split("\n")[0].split("\t")[3], "%");
  const enzyme = parsePastedGrades(text, NOW).assignments[1];
  assert.deepEqual([enzyme.pointsEarned, enzyme.pointsPossible], [0, 25]);
});

test("drops stray low-confidence scraps from the edge of a photo", () => {
  const words = [
    ...page([[0, [[300, "FEY,"]]]], 35),
    ...page([[15, [[20, "Tn"], [44, "ET"], [200, "3"], [400, "EEE"]]]], 30),
    ...page([
      [30, [[20, "AP"], [42, "Biology"]]],
      [60, [[20, "Assignment"], [160, "Category"], [260, "Score"]]],
      [90, [[20, "Quiz"], [60, "1"], [160, "Quizzes"], [260, "8/10"]]],
    ]),
  ];
  assert.equal(parsePastedGrades(layoutText(words).text, NOW).courseName, "AP Biology");
});

test("fills points possible read as 0 or blank from the same category, and flags it", () => {
  const words = page([
    [40, [[20, "Assignment"], [160, "Category"], [300, "Score"], [400, "Possible"]]],
    [70, [[20, "Test"], [60, "A"], [160, "Tests"], [300, "41"], [400, "50"]]],
    [100, [[20, "Test"], [60, "B"], [160, "Tests"], [300, "47"], [400, "50"]]],
    [130, [[20, "Lab"], [50, "1"], [160, "Labs"], [300, "9"], [400, "10"]]],
    [160, [[20, "Unit"], [64, "3"], [160, "Tests"], [400, "0"]]], // "50" misread
    [190, [[20, "Lab"], [50, "2"], [160, "Labs"], [300, "8"], [400, "0"]]], // only one other lab: left alone
  ]);
  const { text, unsure } = layoutText(words);
  const parsed = parsePastedGrades(text, NOW);
  assert.deepEqual(parsed.assignments.find((a) => a.title === "Unit 3")?.pointsPossible, 50);
  assert.equal(unsure, 1);
});

test("a photo taken at an angle is straightened back into the same rows", () => {
  const table = page([
    [40, [[20, "Assignment"], [260, "Category"], [520, "Score"], [900, "Possible"]]],
    [70, [[20, "Lab"], [260, "Labs"], [520, "18"], [900, "20"]]],
    [100, [[20, "Quiz"], [260, "Quizzes"], [520, "9"], [900, "10"]]],
    [130, [[20, "Test"], [260, "Tests"], [520, "41"], [900, "50"]]],
  ]);
  const flat = layoutText(table).text;
  for (const degrees of [-7, -2.5, 2, 6]) {
    const a = (degrees * Math.PI) / 180;
    const tilted = table.map((w) => {
      const [cx, cy, hw, hh] = [(w.x0 + w.x1) / 2, (w.y0 + w.y1) / 2, (w.x1 - w.x0) / 2, (w.y1 - w.y0) / 2];
      const [x, y] = [cx * Math.cos(a) - cy * Math.sin(a), cx * Math.sin(a) + cy * Math.cos(a)];
      return { ...w, x0: x - hw, x1: x + hw, y0: y - hh, y1: y + hh };
    });
    const { words, angle } = straighten(tilted);
    assert.ok(Math.abs(angle - degrees) < 0.6, `${degrees} read as ${angle}`);
    assert.equal(layoutText(words).text, flat);
  }
  assert.equal(straighten(table).angle, 0);
});

const HEAD: [number, [number, string][]] = [
  40,
  [[20, "Assignment"], [160, "Category"], [280, "Date"], [420, "Score"], [520, "Possible"]],
];
const row = (y: number, name: string, cat: string, date: string, score: string): [number, [number, string][]] => [
  y,
  [[20, name], [160, cat], [280, date], [420, score], [520, "10.00"]],
];

test("ignores one tall word read across two rows", () => {
  const words = page([
    HEAD,
    row(70, "Quiz1", "Quizzes", "09/12/2026", "9.00"),
    [100, [[20, "HW1"], [160, "Homework"], [280, "09/03/2026"], [520, "10.00"]]],
    row(130, "HW2", "Homework", "09/05/2026", "10.00"),
  ]);
  words.push({ text: "82", conf: 80, x0: 430, x1: 446, y0: 72, y1: 112 });
  const lines = layoutText(words).text.split("\n");
  assert.equal(lines.length, 4);
  assert.deepEqual(lines[2].split("\t"), ["HW1", "Homework", "09/03/2026", "", "10.00"]);
});

test("repairs points, slashes and category names a blurry photo lost", () => {
  const { text, unsure } = layoutText(
    page([
      [10, [[20, "Quizzes"], [90, "40%"], [160, "Homework"], [240, "60%"]]],
      HEAD,
      row(70, "Quiz1", "Quzzes", "0912/2026", "9.00"),
      row(100, "HW1", "Homewok", "09/03/2026", "875"),
      row(130, "HW2", "Homework", "09/05/2026", "7.50"),
      row(160, "HW3", "Homework", "09/07/2026", "6.50"),
    ]),
  );
  const lines = text.split("\n").map((l) => l.split("\t"));
  assert.deepEqual(lines[3], ["Quiz1", "Quizzes", "09/12/2026", "9.00", "10.00"]);
  assert.deepEqual(lines[4], ["HW1", "Homework", "09/03/2026", "8.75", "10.00"]);
  assert.equal(unsure, 1);
});

test("leaves whole-number scores and similar category names alone", () => {
  const { text } = layoutText(
    page([
      HEAD,
      row(70, "A", "Quiz 1", "09/12/2026", "18"),
      row(100, "B", "Quiz 1", "09/03/2026", "100"),
      row(130, "C", "Quiz 2", "09/05/2026", "150"),
    ]),
  );
  const lines = text.split("\n").map((l) => l.split("\t"));
  assert.deepEqual(lines.slice(1).map((l) => l[3]), ["18", "100", "150"]);
  assert.deepEqual(lines.slice(1).map((l) => l[1]), ["Quiz 1", "Quiz 1", "Quiz 2"]);
});

test("reads weights through a misread digit and a misspelled name", () => {
  const { text } = layoutText(
    page([
      [10, [[20, "Qulzzes"], [90, "S0%"], [160, "Homework"], [240, "50%"]]],
      HEAD,
      row(70, "Quiz1", "Quizzes", "09/12/2026", "9.00"),
      row(100, "Quiz2", "Quizzes", "09/13/2026", "8.00"),
      row(130, "HW1", "Homewok", "09/05/2026", "7.50"),
    ]),
  );
  const parsed = parsePastedGrades(text, NOW);
  assert.equal(parsed.weightsFound, true);
  assert.deepEqual(parsed.categories, [
    { name: "Quizzes", weight: 50 },
    { name: "Homework", weight: 50 },
  ]);
});
