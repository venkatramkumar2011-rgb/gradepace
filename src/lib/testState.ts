import { startOfWeek } from "./study.ts";
import { DEFAULT_BUDGET } from "./seed.ts";
import type { AppState, Assignment, Course, StudySession } from "./types.ts";

function isoDaysFromNow(now: Date, days: number): string {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + days);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Two small classes with known grades, for tests. (The sample classes people see are in seed.ts.) */
export function createTestState(now: Date): AppState {
  const day = (n: number) => isoDaysFromNow(now, n);
  const done = (
    id: string, categoryId: string, title: string, due: number, earned: number, possible: number,
  ): Assignment => ({
    id, categoryId, title, dueDate: day(due), pointsEarned: earned, pointsPossible: possible,
    status: "completed",
  });
  const todo = (
    id: string, categoryId: string, title: string, due: number, possible: number,
  ): Assignment => ({
    id, categoryId, title, dueDate: day(due), pointsEarned: null, pointsPossible: possible,
    status: "upcoming",
  });

  const orgo: Course = {
    id: "seed-orgo",
    name: "Organic Chemistry",
    targetGrade: 90,
    difficulty: 5,
    createdAt: now.toISOString(),
    categories: [
      { id: "orgo-mid", name: "Midterms", weight: 50, dropLowest: 0 },
      { id: "orgo-final", name: "Final Exam", weight: 20, dropLowest: 0 },
      { id: "orgo-lab", name: "Labs", weight: 20, dropLowest: 0 },
      { id: "orgo-hw", name: "Homework", weight: 10, dropLowest: 1 },
    ],
    assignments: [
      done("orgo-a1", "orgo-mid", "Midterm 1", -24, 86, 100),
      todo("orgo-a2", "orgo-mid", "Midterm 2", 4, 100),
      todo("orgo-a3", "orgo-final", "Final Exam", 38, 200),
      done("orgo-a4", "orgo-lab", "Lab 1: Recrystallization", -30, 46, 50),
      done("orgo-a5", "orgo-lab", "Lab 2: Distillation", -16, 45, 50),
      todo("orgo-a6", "orgo-lab", "Lab 3: SN1 / SN2 Kinetics", 9, 50),
      todo("orgo-a7", "orgo-lab", "Lab 4: Grignard Synthesis", 23, 50),
      done("orgo-a8", "orgo-hw", "Problem Set 1", -33, 18, 20),
      done("orgo-a9", "orgo-hw", "Problem Set 2", -19, 15, 20),
      done("orgo-a10", "orgo-hw", "Problem Set 3", -5, 19, 20),
      todo("orgo-a11", "orgo-hw", "Problem Set 4", 6, 20),
      todo("orgo-a12", "orgo-hw", "Problem Set 5", 20, 20),
    ],
  };

  const psych: Course = {
    id: "seed-psych",
    name: "Intro to Psychology",
    targetGrade: 90,
    difficulty: 2,
    createdAt: now.toISOString(),
    categories: [
      { id: "psy-exam", name: "Exams", weight: 40, dropLowest: 0 },
      { id: "psy-quiz", name: "Quizzes", weight: 20, dropLowest: 1 },
      { id: "psy-paper", name: "Research Paper", weight: 25, dropLowest: 0 },
      { id: "psy-part", name: "Participation", weight: 15, dropLowest: 0 },
    ],
    assignments: [
      done("psy-a1", "psy-exam", "Exam 1", -21, 94, 100),
      todo("psy-a2", "psy-exam", "Exam 2", 17, 100),
      done("psy-a3", "psy-quiz", "Quiz 1: Research Methods", -35, 9, 10),
      done("psy-a4", "psy-quiz", "Quiz 2: Neuroscience", -22, 7, 10),
      done("psy-a5", "psy-quiz", "Quiz 3: Learning", -8, 10, 10),
      todo("psy-a6", "psy-quiz", "Quiz 4: Memory", 5, 10),
      todo("psy-a7", "psy-paper", "Research Paper", 30, 100),
      done("psy-a8", "psy-part", "Participation (Weeks 1–8)", -2, 48, 50),
      todo("psy-a9", "psy-part", "Participation (Weeks 9–15)", 45, 50),
    ],
  };

  // A little studying already done this week, so the demo shows studied vs. planned.
  const weekStart = startOfWeek(now).getTime();
  const ago = (hours: number) => new Date(Math.max(weekStart, now.getTime() - hours * 3_600_000)).toISOString();
  const sessions: StudySession[] = [
    { id: "seed-s1", courseId: "seed-orgo", startedAt: ago(30), minutes: 90 },
    { id: "seed-s2", courseId: "seed-psych", startedAt: ago(26), minutes: 45 },
    { id: "seed-s3", courseId: "seed-orgo", startedAt: ago(5), minutes: 60 },
  ];

  return { version: 1, weeklyStudyBudget: DEFAULT_BUDGET, courses: [orgo, psych], sessions };
}
