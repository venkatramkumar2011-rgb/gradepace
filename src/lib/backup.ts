import { sanitizeCalendar, sanitizeHue } from "./calendar.ts";
import { sanitizeStudy } from "./study.ts";
import { sanitizePrefs } from "./prefs.ts";
import { sanitizeCourseExtras, sanitizeSchoolSettings, sanitizeSteps, sanitizeTerms } from "./school.ts";
import type { AppState, Assignment, Category, Course, Settings } from "./types.ts";

/**
 * Backup files move your courses between devices (laptop → phone). Data lives
 * in each browser's own storage, so this is how two devices end up in sync.
 */

export function backupFileName(now: Date): string {
  const d = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  return `gradepace-backup-${d}.json`;
}

export function serializeBackup(state: AppState): string {
  return JSON.stringify({ app: "gradepace", ...state }, null, 2);
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;
const num = (v: unknown, fallback: number) => (typeof v === "number" && Number.isFinite(v) ? v : fallback);
const str = (v: unknown, max = 200) => (typeof v === "string" ? v.slice(0, max) : "");

/** Reads a backup file. Throws an Error with a readable message if it isn't one. */
export function parseBackup(text: string): AppState {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("That file isn't a GradePace backup.");
  }
  return sanitizeState(data);
}

/**
 * Checks and cleans saved data (a backup file, or what a browser sends the
 * server). Throws when it isn't GradePace data. Caps sizes so one account
 * can't store unbounded data.
 */
export function sanitizeState(data: unknown): AppState {
  if (!isObj(data) || data.version !== 1 || !Array.isArray(data.courses)) {
    throw new Error("That file isn't a GradePace backup.");
  }

  const courses: Course[] = data.courses.slice(0, 50).filter(isObj).map((c) => {
    const categories: Category[] = (Array.isArray(c.categories) ? c.categories.slice(0, 30) : [])
      .filter(isObj)
      .filter((g) => str(g.id) && str(g.name))
      .map((g) => ({
        id: str(g.id),
        name: str(g.name),
        weight: Math.max(0, num(g.weight, 0)),
        dropLowest: Math.max(0, Math.floor(num(g.dropLowest, 0))),
      }));
    const ids = new Set(categories.map((g) => g.id));
    const assignments: Assignment[] = (Array.isArray(c.assignments) ? c.assignments.slice(0, 500) : [])
      .filter(isObj)
      .filter((a) => str(a.id) && str(a.title) && ids.has(str(a.categoryId)))
      .map((a) => {
        const earned = typeof a.pointsEarned === "number" && Number.isFinite(a.pointsEarned) ? a.pointsEarned : null;
        return {
          id: str(a.id),
          categoryId: str(a.categoryId),
          title: str(a.title),
          dueDate: /^\d{4}-\d{2}-\d{2}$/.test(str(a.dueDate)) ? str(a.dueDate) : null,
          pointsEarned: earned,
          pointsPossible: Math.max(0.01, num(a.pointsPossible, 100)),
          // Turned in and waiting for a grade is "completed" with no points.
          status: earned !== null || a.status === "completed" ? "completed" : "upcoming",
          ...(str(a.externalId) ? { externalId: str(a.externalId) } : {}),
          ...((steps) => (steps ? { steps } : {}))(sanitizeSteps(a.steps)),
          ...(["online", "paper", "none", "external"].includes(str(a.submit)) ? { submit: str(a.submit) as Assignment["submit"] } : {}),
          ...(a.submitted === true ? { submitted: true } : {}),
          ...(a.canvasMissing === true ? { canvasMissing: true } : {}),
          ...(a.autoGrade === true ? { autoGrade: true } : {}),
          ...(a.missing === "yes" || a.missing === "no" ? { missing: a.missing } : {}),
        };
      });
    const source = isObj(c.source) && c.source.kind === "canvas"
      ? {
          kind: "canvas" as const,
          baseUrl: str(c.source.baseUrl),
          courseId: str(c.source.courseId),
          syncedAt: str(c.source.syncedAt),
        }
      : undefined;
    const hue = sanitizeHue(c.hue);
    return {
      id: str(c.id) || crypto.randomUUID(),
      name: str(c.name) || "Untitled course",
      targetGrade: num(c.targetGrade, 90),
      difficulty: Math.min(5, Math.max(1, Math.round(num(c.difficulty, 3)))),
      categories,
      assignments,
      createdAt: str(c.createdAt) || new Date().toISOString(),
      ...(source ? { source } : {}),
      ...(hue !== undefined ? { hue } : {}),
      ...sanitizeCourseExtras(c),
    };
  });

  const s = isObj(data.settings) ? data.settings : {};
  const settings: Partial<Settings> = {
    ...(s.gradeEntry === "own" || s.gradeEntry === "canvas" ? { gradeEntry: s.gradeEntry as Settings["gradeEntry"] } : {}),
    ...(typeof s.dueReminders === "boolean" ? { dueReminders: s.dueReminders } : {}),
    ...sanitizeSchoolSettings(s),
    ...sanitizePrefs(s),
  };
  const terms = sanitizeTerms(data.terms);
  return {
    version: 1,
    weeklyStudyBudget: Math.min(80, Math.max(1, num(data.weeklyStudyBudget, 15))),
    courses,
    ...sanitizeStudy(data, new Set(courses.map((c) => c.id))),
    ...sanitizeCalendar(data, new Set(courses.map((c) => c.id))),
    ...(Object.keys(settings).length ? { settings } : {}),
    ...(terms ? { terms } : {}),
  };
}
