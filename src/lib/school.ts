/**
 * School life around the grades: weighted GPA, past terms, class details
 * (teacher, links, notes, meeting times), rotating A/B schedules and steps
 * inside big assignments. Pure functions, plus the sanitizers that keep saved
 * data well formed.
 */
import { schoolDaysOf } from "./prefs.ts";
import { calculateTargetRequirements, percentToGpa } from "./gradeEngine.ts";
import type {
  AppState, Assignment, AssignmentStep, ClassLink, ClassMeeting, Course, CourseLevel, PastTerm, Settings, Teacher,
} from "./types.ts";

// ---------- GPA ----------

export const LEVELS: { id: CourseLevel; label: string; short: string }[] = [
  { id: "regular", label: "Regular", short: "" },
  { id: "honors", label: "Honors", short: "H" },
  { id: "ap", label: "AP", short: "AP" },
  { id: "ib", label: "IB", short: "IB" },
  { id: "de", label: "Dual enrollment", short: "DE" },
];

export const DEFAULT_HONORS_BOOST = 0.5;
export const DEFAULT_ADVANCED_BOOST = 1;

/** GPA points a class's level adds on a weighted scale. No boost for a failing grade. */
export function levelBoost(level: CourseLevel | undefined, settings: Partial<Settings>): number {
  if (level === "honors") return settings.honorsBoost ?? DEFAULT_HONORS_BOOST;
  if (level === "ap" || level === "ib" || level === "de") return settings.advancedBoost ?? DEFAULT_ADVANCED_BOOST;
  return 0;
}

export interface GradedClass {
  percent: number;
  level?: CourseLevel;
}

export interface GpaPair {
  unweighted: number;
  weighted: number;
  count: number;
}

/** Unweighted and weighted GPA of a set of class grades, each class counting once. */
export function gpaOf(classes: GradedClass[], settings: Partial<Settings>): GpaPair | null {
  if (classes.length === 0) return null;
  let u = 0;
  let w = 0;
  for (const c of classes) {
    const points = percentToGpa(c.percent).points;
    u += points;
    w += points > 0 ? points + levelBoost(c.level, settings) : 0;
  }
  return { unweighted: u / classes.length, weighted: w / classes.length, count: classes.length };
}

/** This term's classes that have a grade, with the grade. `overrides` sets a class's grade (what-if). */
export function currentClasses(courses: Course[], overrides: Record<string, number> = {}): (GradedClass & { id: string; name: string })[] {
  const out: (GradedClass & { id: string; name: string })[] = [];
  for (const c of courses) {
    const percent = overrides[c.id] ?? calculateTargetRequirements(c).currentGrade;
    if (percent === null || percent === undefined) continue;
    out.push({ id: c.id, name: c.name, percent, level: c.level });
  }
  return out;
}

/** GPA across every past term and this one, each class counting once. */
export function cumulativeGpa(terms: PastTerm[], current: GradedClass[], settings: Partial<Settings>): GpaPair | null {
  return gpaOf([...terms.flatMap((t) => t.classes), ...current], settings);
}

/** Saves this term's classes as a finished term (the classes stay; start fresh when you're ready). */
export function termFromCourses(name: string, courses: Course[], id: string): PastTerm {
  return {
    id,
    name: name.trim() || "Past term",
    classes: currentClasses(courses).map((c) => ({ name: c.name, percent: Math.round(c.percent * 10) / 10, ...(c.level ? { level: c.level } : {}) })),
  };
}

export interface MinimumCheck {
  minimum: number;
  weighted: boolean;
  gpa: number;
  /** How far above the minimum (negative: below). */
  margin: number;
  state: "safe" | "close" | "below";
}

/** Whether a GPA minimum (a scholarship, a program) is safe. "close" is within 0.15. */
export function checkMinimum(gpa: GpaPair | null, settings: Partial<Settings>): MinimumCheck | null {
  if (!gpa || !settings.gpaMinimum) return null;
  const weighted = settings.gpaMinimumWeighted ?? false;
  const value = weighted ? gpa.weighted : gpa.unweighted;
  const margin = value - settings.gpaMinimum;
  return {
    minimum: settings.gpaMinimum,
    weighted,
    gpa: value,
    margin,
    state: margin < -1e-9 ? "below" : margin < 0.15 ? "close" : "safe",
  };
}

// ---------- rotating A/B schedules ----------

const parse = (key: string) => {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d);
};
const isSchoolDay = (d: Date, off: Set<string>, key: string) => schoolDaysOf().includes(d.getDay()) && !off.has(key);
const keyOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/**
 * A or B for a school day, counting school days (weekdays not marked off)
 * from a day that was an A day. Null on weekends, days off, or without a
 * rotation set up.
 */
export function dayType(key: string, anchor: string | undefined, offDays: string[] = []): "A" | "B" | null {
  if (!anchor) return null;
  const off = new Set(offDays);
  const target = parse(key);
  if (!isSchoolDay(target, off, key)) return null;
  const start = parse(anchor);
  const forward = target >= start;
  let count = 0;
  const d = new Date(start);
  // Walk from the anchor to the day, counting school days on the way (at most a few hundred).
  for (let i = 0; i < 800 && keyOf(d) !== key; i++) {
    d.setDate(d.getDate() + (forward ? 1 : -1));
    const k = keyOf(d);
    if (isSchoolDay(d, off, k)) count += 1;
  }
  if (keyOf(d) !== key) return null;
  return count % 2 === 0 ? "A" : "B";
}

/** Whether a class meeting happens on a day. */
export function meetsOn(m: ClassMeeting, key: string, settings: Partial<Settings>): boolean {
  const d = parse(key);
  if (!m.days.includes(d.getDay())) return false;
  if ((settings.offDays ?? []).includes(key)) return false;
  if (!m.dayType) return true;
  return dayType(key, settings.rotationAnchor, settings.offDays) === m.dayType;
}

// ---------- assignment steps ----------

/** Suggested steps for a big assignment, spaced evenly before its due date. */
export function suggestSteps(a: Assignment, today: string, newId: () => string): AssignmentStep[] {
  const title = a.title.toLowerCase();
  const names = /essay|paper|report|writing|draft/.test(title)
    ? ["Outline", "First draft", "Edit and polish"]
    : /project|presentation|lab/.test(title)
      ? ["Plan it", "Do the main work", "Finish and check"]
      : /test|exam|quiz|midterm|final/.test(title)
        ? ["Gather notes", "Practice problems", "Review mistakes"]
        : ["Start", "Most of it", "Finish"];
  if (!a.dueDate || a.dueDate <= today) return names.map((t) => ({ id: newId(), title: t, date: null, done: false }));
  const span = Math.max(1, Math.round((parse(a.dueDate).getTime() - parse(today).getTime()) / 86_400_000));
  return names.map((t, i) => {
    const d = parse(today);
    d.setDate(d.getDate() + Math.max(0, Math.floor((span * (i + 1)) / (names.length + 1))));
    return { id: newId(), title: t, date: keyOf(d), done: false };
  });
}

/** Tests, quizzes and exams: by title or by category name. */
export function isAssessment(course: Course, a: Assignment): boolean {
  const re = /\b(test|exam|quiz|midterm|final)s?\b/i;
  if (re.test(a.title)) return true;
  const cat = course.categories.find((c) => c.id === a.categoryId);
  return !!cat && re.test(cat.name);
}

// ---------- links ----------

/** A link as typed: adds https:// when left out; null when it isn't a web address. */
export function normalizeUrl(raw: string): string | null {
  const t = raw.trim();
  if (!t) return null;
  try {
    const u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(t) ? t : `https://${t}`);
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    if (!u.hostname.includes(".")) return null;
    return u.toString();
  } catch {
    return null;
  }
}

// ---------- sanitizing saved data ----------

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;
const str = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max).trim() : "");
const isTime = (t: unknown): t is string => typeof t === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(t);
const isDateKey = (k: unknown): k is string => typeof k === "string" && /^\d{4}-\d{2}-\d{2}$/.test(k);
const LEVEL_IDS = new Set(LEVELS.map((l) => l.id));
const levelOf = (v: unknown): CourseLevel | undefined =>
  typeof v === "string" && LEVEL_IDS.has(v as CourseLevel) && v !== "regular" ? (v as CourseLevel) : undefined;

/** The optional class details of a saved course, cleaned. */
export function sanitizeCourseExtras(c: Record<string, unknown>): Partial<Course> {
  const out: Partial<Course> = {};
  const level = levelOf(c.level);
  if (level) out.level = level;
  if (isObj(c.teacher)) {
    const t: Teacher = {};
    for (const k of ["name", "email", "room", "officeHours"] as const) {
      const v = str(c.teacher[k], k === "officeHours" ? 200 : 120);
      if (v) t[k] = v;
    }
    if (Object.keys(t).length) out.teacher = t;
  }
  if (Array.isArray(c.links)) {
    const links: ClassLink[] = c.links.slice(0, 30).filter(isObj).flatMap((l) => {
      const url = normalizeUrl(str(l.url, 2000));
      const id = str(l.id, 80);
      return url && id ? [{ id, url, label: str(l.label, 80) || new URL(url).hostname }] : [];
    });
    if (links.length) out.links = links;
  }
  const notes = str(c.notes, 5000);
  if (notes) out.notes = notes;
  if (Array.isArray(c.meetings)) {
    const meetings: ClassMeeting[] = c.meetings.slice(0, 14).filter(isObj).flatMap((m) => {
      const days = Array.isArray(m.days)
        ? [...new Set(m.days.filter((d): d is number => Number.isInteger(d) && (d as number) >= 0 && (d as number) <= 6))].sort()
        : [];
      if (!str(m.id, 80) || !days.length || !isTime(m.start) || !isTime(m.end) || m.end <= m.start) return [];
      const room = str(m.room, 60);
      return [{
        id: str(m.id, 80), days, start: m.start, end: m.end,
        ...(m.dayType === "A" || m.dayType === "B" ? { dayType: m.dayType } : {}),
        ...(room ? { room } : {}),
      }];
    });
    if (meetings.length) out.meetings = meetings;
  }
  return out;
}

export function sanitizeSteps(v: unknown): AssignmentStep[] | undefined {
  if (!Array.isArray(v)) return undefined;
  const steps = v.slice(0, 20).filter(isObj).flatMap((s) => {
    const id = str(s.id, 80);
    const title = str(s.title, 120);
    return id && title ? [{ id, title, date: isDateKey(s.date) ? s.date : null, done: s.done === true }] : [];
  });
  return steps.length ? steps : undefined;
}

export function sanitizeTerms(v: unknown): PastTerm[] | undefined {
  if (!Array.isArray(v)) return undefined;
  const terms = v.slice(0, 24).filter(isObj).flatMap((t) => {
    const id = str(t.id, 80);
    if (!id || !Array.isArray(t.classes)) return [];
    const classes = t.classes.slice(0, 20).filter(isObj).flatMap((c) => {
      const percent = typeof c.percent === "number" && Number.isFinite(c.percent) ? Math.max(0, Math.min(120, c.percent)) : null;
      const name = str(c.name, 120);
      if (percent === null || !name) return [];
      const level = levelOf(c.level);
      return [{ name, percent, ...(level ? { level } : {}) }];
    });
    return [{ id, name: str(t.name, 60) || "Past term", classes }];
  });
  return terms.length ? terms : undefined;
}

/** The school settings part of saved settings, cleaned. */
export function sanitizeSchoolSettings(s: Record<string, unknown>): Partial<Settings> {
  const out: Partial<Settings> = {};
  const boost = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 2 ? Math.round(v * 100) / 100 : undefined);
  const hb = boost(s.honorsBoost);
  const ab = boost(s.advancedBoost);
  if (hb !== undefined) out.honorsBoost = hb;
  if (ab !== undefined) out.advancedBoost = ab;
  if (typeof s.gpaMinimum === "number" && s.gpaMinimum > 0 && s.gpaMinimum <= 5) out.gpaMinimum = Math.round(s.gpaMinimum * 100) / 100;
  if (typeof s.gpaMinimumWeighted === "boolean") out.gpaMinimumWeighted = s.gpaMinimumWeighted;
  if (isDateKey(s.rotationAnchor)) out.rotationAnchor = s.rotationAnchor;
  if (Array.isArray(s.offDays)) {
    const off = s.offDays.filter(isDateKey).slice(0, 120);
    if (off.length) out.offDays = off;
  }
  if (isTime(s.bedtime)) out.bedtime = s.bedtime;
  if (typeof s.largeText === "boolean") out.largeText = s.largeText;
  if (typeof s.haptics === "boolean") out.haptics = s.haptics;
  return out;
}

/**
 * Starts a new school year: this year's graded classes are saved as a past term
 * (so cumulative GPA keeps them), then classes, their study time and the term
 * dates are cleared. Your own events, settings and past terms stay.
 */
export function newSchoolYear(state: AppState, termName: string, termId: string): AppState {
  const graded = currentClasses(state.courses);
  const courseIds = new Set(state.courses.map((c) => c.id));
  const next: AppState = {
    ...state,
    courses: [],
    sessions: undefined,
    studyBlocks: undefined,
    timer: undefined,
    events: state.events?.filter((e) => !e.courseId || !courseIds.has(e.courseId)),
    terms: graded.length
      ? [...(state.terms ?? []), { id: termId, name: termName.trim() || "Last year", classes: graded.map(({ name, percent, level }) => ({ name, percent, ...(level ? { level } : {}) })) }]
      : state.terms,
    settings: { ...state.settings, termStart: undefined, termEnd: undefined, finalsStart: undefined, finalsEnd: undefined },
  };
  for (const k of ["sessions", "studyBlocks", "timer"] as const) delete next[k];
  if (!next.events?.length) delete next.events;
  if (!next.terms?.length) delete next.terms;
  return next;
}
