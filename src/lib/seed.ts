import type { AppState, Assignment, AssignmentStep, CalendarEvent, Course, StudyBlock, StudySession } from "./types.ts";

export const DEFAULT_BUDGET = 15;

/** Everything in the sample has an id that starts with this, so it can all be cleared at once. */
export const SAMPLE = "seed-";
const isSample = (x: { id: string }) => x.id.startsWith(SAMPLE);

const key = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const plus = (now: Date, days: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + days);
const weekend = (d: Date) => d.getDay() === 0 || d.getDay() === 6;

/** The nth school day from today: 0 is today (or Monday, on a weekend), 1 the one after, -1 the last one. */
export function schoolDay(now: Date, n: number): string {
  let d = plus(now, 0);
  const dir = n < 0 ? -1 : 1;
  if (n >= 0) while (weekend(d)) d = plus(d, 1);
  for (let left = Math.abs(n); left > 0;) {
    d = plus(d, dir);
    if (!weekend(d)) left -= 1;
  }
  return key(d);
}

/** [category, title, school day, points earned (null: still to do), points possible] */
type Work = [cat: string, title: string, day: number, earned: number | null, possible: number];

/**
 * The sample: a tenth grader's whole semester. Six classes with times, rooms and
 * teachers, months of graded work, this week's homework and tests, practice, clubs
 * and planned study. Dated from `now`, on school days, so it always looks current.
 */
export function createSeedState(now: Date): AppState {
  const course = (
    slug: string,
    about: Pick<Course, "name" | "targetGrade" | "difficulty" | "teacher"> & Pick<Partial<Course>, "level" | "notes">,
    [start, end]: [string, string],
    weights: Record<string, [name: string, weight: number, drop?: number]>,
    work: Work[],
    steps: Record<string, AssignmentStep[]> = {},
  ): Course => {
    const id = `${SAMPLE}${slug}`;
    return {
      ...about,
      id,
      createdAt: plus(now, -112).toISOString(),
      categories: Object.entries(weights).map(([c, [name, weight, drop]]) => ({ id: `${id}-${c}`, name, weight, dropLowest: drop ?? 0 })),
      assignments: work.map(([c, title, n, earned, possible], i): Assignment => ({
        id: `${id}-a${i + 1}`,
        categoryId: `${id}-${c}`,
        title,
        dueDate: schoolDay(now, n),
        pointsEarned: earned,
        pointsPossible: possible,
        status: earned === null ? "upcoming" : "completed",
        ...(steps[title] ? { steps: steps[title] } : {}),
      })),
      meetings: [{ id: `${id}-m`, days: [1, 2, 3, 4, 5], start, end }],
    };
  };

  const courses = [
    course("history", { name: "AP World History", targetGrade: 90, difficulty: 4, level: "ap", teacher: { name: "Mr. Okonkwo", room: "214" } }, ["07:25", "08:21"], {
      test: ["Tests", 50], essay: ["Essays", 30], work: ["Classwork", 20],
    }, [
      ["work", "Map quiz: Afro-Eurasia", -62, 18, 20],
      ["test", "Unit 1 Test: The Global Tapestry", -56, 84, 100],
      ["work", "Reading notes, chapter 3", -50, 10, 10],
      ["essay", "Essay: The Silk Roads", -44, 40, 50],
      ["test", "Unit 2 Test: Networks of Exchange", -37, 88, 100],
      ["work", "Reading notes, chapter 7", -31, 9, 10],
      ["essay", "DBQ: The Mongol Empire", -25, 43, 50],
      ["test", "Unit 3 Test: Land Empires", -16, 91, 100],
      ["work", "Primary source analysis", -11, 17, 20],
      ["work", "Reading notes, chapter 10", -4, 10, 10],
      ["work", "Reading notes, chapter 11", 1, null, 10],
      ["essay", "DBQ: The Columbian Exchange", 3, null, 50],
      ["test", "Unit 4 Test: Ocean Trade", 7, null, 100],
      ["test", "Semester Exam", 19, null, 150],
    ], {
      "DBQ: The Columbian Exchange": [
        { id: `${SAMPLE}step-1`, title: "Outline", date: schoolDay(now, -1), done: true },
        { id: `${SAMPLE}step-2`, title: "First draft", date: schoolDay(now, 1), done: false },
        { id: `${SAMPLE}step-3`, title: "Edit and polish", date: schoolDay(now, 2), done: false },
      ],
    }),
    course("chem", { name: "Honors Chemistry", targetGrade: 90, difficulty: 4, level: "honors", teacher: { name: "Ms. Lindqvist", room: "118" }, notes: "Goggles and closed shoes on lab days." }, ["08:27", "09:23"], {
      test: ["Tests", 45], lab: ["Labs", 30], hw: ["Homework", 15, 1], quiz: ["Quizzes", 10],
    }, [
      ["quiz", "Element symbols quiz", -63, 20, 20],
      ["lab", "Density lab", -58, 28, 30],
      ["test", "Atomic Structure Test", -53, 82, 100],
      ["hw", "Naming compounds", -47, 10, 10],
      ["lab", "Flame test lab", -41, 27, 30],
      ["hw", "Electron configurations", -38, 8, 10],
      ["test", "Periodic Trends Test", -33, 86, 100],
      ["quiz", "Ion charges quiz", -28, 16, 20],
      ["lab", "Molecular models lab", -20, 29, 30],
      ["test", "Bonding Test", -13, 79, 100],
      ["hw", "Balancing equations", -8, 9, 10],
      ["quiz", "Mole quiz", -5, 17, 20],
      ["hw", "Mole conversions", -2, 10, 10],
      ["lab", "Lab report: Limiting reactants", 1, null, 30],
      ["hw", "Stoichiometry practice", 2, null, 10],
      ["test", "Stoichiometry Test", 9, null, 100],
      ["test", "Semester Exam", 20, null, 150],
    ]),
    course("english", { name: "English 10", targetGrade: 93, difficulty: 2, teacher: { name: "Mrs. Abara", room: "307" } }, ["09:29", "10:25"], {
      essay: ["Essays", 45], quiz: ["Reading quizzes", 25], work: ["Classwork", 30],
    }, [
      ["quiz", "Lord of the Flies, 1 to 4", -57, 19, 20],
      ["quiz", "Lord of the Flies, 5 to 8", -52, 18, 20],
      ["essay", "Personal narrative", -48, 47, 50],
      ["work", "Vocab unit 1", -42, 10, 10],
      ["quiz", "Night quiz", -30, 20, 20],
      ["work", "Socratic seminar", -27, 20, 20],
      ["essay", "Literary analysis: Night", -22, 45, 50],
      ["work", "Vocab unit 2", -17, 14, 15],
      ["quiz", "Macbeth Act 1 quiz", -7, 18, 20],
      ["work", "Macbeth Act 1 journal", -5, 10, 10],
      ["work", "Macbeth Act 2 journal", 0, null, 10],
      ["quiz", "Macbeth Act 2 quiz", 2, null, 20],
      ["essay", "Macbeth essay", 11, null, 50],
    ]),
    course("algebra", { name: "Algebra II", targetGrade: 90, difficulty: 3, teacher: { name: "Mr. Petrossian", room: "221" } }, ["10:31", "11:27"], {
      test: ["Tests", 60], quiz: ["Quizzes", 25], hw: ["Homework", 15],
    }, [
      ["hw", "2.1 Function notation", -59, 10, 10],
      ["test", "Functions Test", -51, 93, 100],
      ["quiz", "Factoring quiz", -43, 23, 25],
      ["hw", "3.4 Completing the square", -36, 10, 10],
      ["quiz", "Completing the square quiz", -32, 21, 25],
      ["test", "Quadratics Test", -26, 88, 100],
      ["hw", "5.2 Dividing polynomials", -15, 9, 10],
      ["test", "Polynomials Test", -10, 95, 100],
      ["quiz", "Rational exponents quiz", -6, 24, 25],
      ["hw", "6.1 Exponential growth", -3, 10, 10],
      ["hw", "6.2 Properties of logs", 0, null, 10],
      ["hw", "6.3 Log equations", 2, null, 10],
      ["test", "Logarithms Test", 4, null, 100],
      ["test", "Semester Exam", 18, null, 150],
    ]),
    course("spanish", { name: "Spanish III", targetGrade: 93, difficulty: 2, teacher: { name: "Señora Villalobos", room: "105" } }, ["12:03", "12:59"], {
      test: ["Tests", 40], talk: ["Speaking", 30], hw: ["Vocab and homework", 30],
    }, [
      ["talk", "Introductions", -60, 24, 25],
      ["test", "Preterite and imperfect test", -46, 94, 100],
      ["hw", "Vocab quiz 3A", -35, 15, 15],
      ["talk", "Mi rutina", -24, 23, 25],
      ["test", "La salud test", -19, 90, 100],
      ["hw", "Vocab quiz 3B", -12, 14, 15],
      ["hw", "Vocab quiz 4A", 1, null, 15],
      ["talk", "Dialogue: Asking for directions", 5, null, 25],
      ["test", "La ciudad test", 12, null, 100],
    ]),
    course("csp", { name: "AP Computer Science", targetGrade: 95, difficulty: 2, level: "ap", teacher: { name: "Ms. Thackeray", room: "Lab 2" } }, ["13:05", "14:01"], {
      project: ["Projects", 50], quiz: ["Unit quizzes", 30], lab: ["Labs", 20],
    }, [
      ["quiz", "Binary and data quiz", -49, 19, 20],
      ["project", "Pixel art generator", -40, 50, 50],
      ["lab", "Lists lab", -34, 10, 10],
      ["quiz", "The Internet quiz", -29, 20, 20],
      ["project", "Quiz game", -18, 48, 50],
      ["lab", "Loops lab", -9, 10, 10],
      ["quiz", "Algorithms quiz", -7, 18, 20],
      ["lab", "Functions lab", 3, null, 10],
      ["project", "Create task: first build", 13, null, 50],
    ]),
  ];

  const id = (slug: string) => `${SAMPLE}${slug}`;
  // Weekly things, starting ten weeks back on the right weekday.
  const weekly = (slug: string, title: string, dow: number, start: string, end: string, hue: number): CalendarEvent => ({
    id: id(`ev-${slug}`), title, date: key(plus(now, -70 + ((dow - now.getDay() + 7) % 7))), start, end, repeat: "weekly", hue,
  });
  const events = [
    weekly("soccer-mon", "Soccer practice", 1, "15:00", "16:45", 96),
    weekly("soccer-tue", "Soccer practice", 2, "15:00", "16:45", 96),
    weekly("robotics", "Robotics club", 3, "14:30", "16:00", 186),
    weekly("soccer-thu", "Soccer practice", 4, "15:00", "16:45", 96),
    weekly("guitar", "Guitar lesson", 5, "17:00", "17:45", 290),
    weekly("game", "Soccer game", 6, "10:00", "11:30", 96),
    weekly("dinner", "Family dinner", 0, "18:00", "19:30", 0),
  ];

  const work = (title: string) => courses.flatMap((c) => c.assignments).find((a) => a.title === title)!.id;
  const block = (n: number, slug: string, days: number, start: string, minutes: number, prepFor?: string): StudyBlock => ({
    id: id(`b${n}`), courseId: id(slug), date: key(plus(now, days)), start, minutes, ...(prepFor ? { prepFor } : {}),
  });
  const studyBlocks = [
    block(1, "chem", 0, "19:00", 45, work("Lab report: Limiting reactants")),
    block(2, "algebra", 0, "20:00", 30, work("6.2 Properties of logs")),
    block(3, "history", 1, "19:00", 45, work("DBQ: The Columbian Exchange")),
    block(4, "algebra", 2, "19:00", 45, work("Logarithms Test")),
    block(5, "algebra", 3, "19:00", 45, work("Logarithms Test")),
    block(6, "history", 4, "13:00", 60),
  ];

  const session = (n: number, slug: string, daysAgo: number, hour: number, minutes: number): StudySession => {
    const d = plus(now, -daysAgo);
    d.setHours(hour, 5);
    return { id: id(`s${n}`), courseId: id(slug), startedAt: d.toISOString(), minutes };
  };
  const sessions = [
    session(1, "chem", 1, 19, 45), session(2, "algebra", 1, 20, 30), session(3, "history", 2, 19, 50),
    session(4, "english", 3, 18, 35), session(5, "chem", 4, 19, 60), session(6, "algebra", 5, 20, 45),
    session(7, "spanish", 6, 19, 25), session(8, "history", 8, 19, 55), session(9, "chem", 9, 20, 40),
    session(10, "csp", 11, 17, 50),
  ];

  return {
    version: 1,
    weeklyStudyBudget: 10,
    courses,
    sessions,
    events,
    studyBlocks,
    terms: [{
      id: id("term"),
      name: "Freshman year",
      classes: [
        { name: "Biology", percent: 91.2 }, { name: "Geometry", percent: 93.8 }, { name: "English 9", percent: 94.5 },
        { name: "Spanish II", percent: 95.1 }, { name: "US History", percent: 88.7 }, { name: "Art", percent: 98 },
      ],
    }],
  };
}

/** The same data with every sample class, event, study block and past year taken out. */
export function withoutSample(state: AppState): AppState {
  const gone = new Set(state.courses.filter(isSample).map((c) => c.id));
  const mine = <T extends { id: string; courseId?: string }>(list: T[] | undefined) =>
    list?.filter((x) => !isSample(x) && !(x.courseId && gone.has(x.courseId)));
  const next: AppState = { ...state, courses: state.courses.filter((c) => !gone.has(c.id)) };
  for (const k of ["sessions", "events", "studyBlocks", "terms"] as const) {
    const left = mine(state[k] as { id: string; courseId?: string }[] | undefined);
    if (left?.length) (next as unknown as Record<string, unknown>)[k] = left;
    else delete next[k];
  }
  if (next.timer && gone.has(next.timer.courseId)) delete next.timer;
  return next;
}
