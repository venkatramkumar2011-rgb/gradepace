/**
 * Core data models. These are plain, serialisable records with string ids and
 * foreign keys (assignment.categoryId), so they map 1:1 onto Postgres/Supabase
 * tables (courses, categories, assignments) when persistence is swapped out.
 */

export type AssignmentStatus = "completed" | "upcoming";

export interface Category {
  id: string;
  name: string;
  /** Weight as a percentage of the final grade, e.g. 50 for 50%. */
  weight: number;
  /** Drop the lowest N scores in this category. */
  dropLowest: number;
}

export interface Assignment {
  id: string;
  categoryId: string;
  title: string;
  /** Local calendar date, `YYYY-MM-DD`, or null when unknown. */
  dueDate: string | null;
  /** Null until a grade is logged. */
  pointsEarned: number | null;
  pointsPossible: number;
  status: AssignmentStatus;
  /** Id of this assignment in the system it was imported from (e.g. Canvas). */
  externalId?: string;
  /** Smaller pieces with their own mini due dates (essay: outline, draft, edit). */
  steps?: AssignmentStep[];
}

export interface AssignmentStep {
  id: string;
  title: string;
  /** `YYYY-MM-DD`, or null. */
  date: string | null;
  done: boolean;
}

/** How a class counts toward a weighted GPA. */
export type CourseLevel = "regular" | "honors" | "ap" | "ib" | "de";

export interface Teacher {
  name?: string;
  email?: string;
  room?: string;
  officeHours?: string;
}

export interface ClassLink {
  id: string;
  label: string;
  url: string;
}

/** When a class meets: on these weekdays, or on A or B days of a rotating schedule. */
export interface ClassMeeting {
  id: string;
  /** 0 = Sunday … 6 = Saturday. */
  days: number[];
  /** On a rotating schedule, only on this kind of day. */
  dayType?: "A" | "B";
  /** "HH:MM", 24-hour. */
  start: string;
  end: string;
  room?: string;
}

/** A finished semester or term, kept for cumulative GPA. */
export interface PastTerm {
  id: string;
  name: string;
  classes: { name: string; percent: number; level?: CourseLevel }[];
}

/** Where a course was imported from, so it can be re-synced. */
export interface CourseSource {
  kind: "canvas";
  /** e.g. https://school.instructure.com */
  baseUrl: string;
  courseId: string;
  syncedAt: string;
}

export interface Course {
  id: string;
  name: string;
  /** Target final grade in percent, e.g. 93. */
  targetGrade: number;
  /** 1 (easy) to 5 (brutal). */
  difficulty: number;
  categories: Category[];
  assignments: Assignment[];
  createdAt: string;
  source?: CourseSource;
  /** The class's color on the calendar, as a hue 0–359. Left out: picked from its place in the list. */
  hue?: number;
  level?: CourseLevel;
  teacher?: Teacher;
  links?: ClassLink[];
  notes?: string;
  meetings?: ClassMeeting[];
}

/** Something of your own on the calendar: practice, work, plans. */
export interface CalendarEvent {
  id: string;
  title: string;
  /** First (or only) day, `YYYY-MM-DD`. */
  date: string;
  /** "HH:MM", 24-hour. Both left out for an all-day event. */
  start?: string;
  end?: string;
  repeat?: "daily" | "weekly";
  /** Last day a repeating event happens, `YYYY-MM-DD`. */
  until?: string;
  /** Days taken out of a repeating event (deleted or moved on their own). */
  skip?: string[];
  /** A color of its own, as a hue. Left out: the linked class's color, or the default. */
  hue?: number;
  /** A class it belongs to (a review session, a club for that class). */
  courseId?: string;
  notes?: string;
}

/** Study time for a class, planned on the calendar. */
export interface StudyBlock {
  id: string;
  courseId: string;
  /** `YYYY-MM-DD`. */
  date: string;
  /** "HH:MM", 24-hour. */
  start: string;
  minutes: number;
  /** Test prep: the assignment (a test or quiz) this block gets ready for. */
  prepFor?: string;
}

/** One stretch of studying for a class, from the timer or added by hand. */
export interface StudySession {
  id: string;
  courseId: string;
  /** ISO timestamp. */
  startedAt: string;
  minutes: number;
}

/** A study timer that is running right now. Saved, so it survives a reload or a switch of device. */
export interface ActiveTimer {
  courseId: string;
  /** ISO timestamp. */
  startedAt: string;
}

/** How grades get in, and which reminders to send. */
export interface Settings {
  /** "own": type, paste or scan grades and customize classes. "canvas": grades come only from Canvas. */
  gradeEntry: "own" | "canvas";
  /** Phone reminder the evening before something is due (needs alerts on). */
  dueReminders: boolean;
  /** GPA points added for honors classes, and for AP, IB and dual enrollment. */
  honorsBoost?: number;
  advancedBoost?: number;
  /** A GPA to stay above (a scholarship or program minimum), and which GPA it means. */
  gpaMinimum?: number;
  gpaMinimumWeighted?: boolean;
  /** Rotating schedule: a date that was an A day, and school days off (holidays) that don't count. */
  rotationAnchor?: string;
  offDays?: string[];
  /** "HH:MM". Study isn't planned past half an hour before it on school nights. */
  bedtime?: string;
  /** Bigger text across the app. */
  largeText?: boolean;
  /** Vibration on a phone for big moments. On unless turned off. */
  haptics?: boolean;
}

export const DEFAULT_SETTINGS: Settings = { gradeEntry: "own", dueReminders: true };

export interface AppState {
  version: 1;
  weeklyStudyBudget: number;
  courses: Course[];
  /** Left out when there are none, so older saved data stays valid. */
  sessions?: StudySession[];
  timer?: ActiveTimer;
  /** Left out until changed from the defaults. */
  settings?: Partial<Settings>;
  /** Your own calendar events. Left out when there are none. */
  events?: CalendarEvent[];
  /** Study time planned on the calendar. Left out when there is none. */
  studyBlocks?: StudyBlock[];
  /** Finished terms, for cumulative GPA. Left out when there are none. */
  terms?: PastTerm[];
}

export const settingsOf = (state: Pick<AppState, "settings">): Settings => ({ ...DEFAULT_SETTINGS, ...state.settings });

/** Shape returned by /api/parse-syllabus. */
export interface ParsedSyllabus {
  courseName: string;
  categories: { name: string; weight: number; dropLowest: number }[];
  assignments: {
    title: string;
    categoryName: string;
    dueDate: string | null;
    pointsPossible: number;
  }[];
}

export interface ParseSyllabusResponse {
  source: "ai" | "mock";
  /** Human-readable note, e.g. why the mock parser was used. */
  notice?: string;
  syllabus: ParsedSyllabus;
}

/** One Canvas course, normalised by /api/canvas. */
export interface CanvasCourseSummary {
  id: string;
  name: string;
  code: string | null;
  term: string | null;
}

export interface CanvasCourseData {
  id: string;
  name: string;
  /** False when Canvas grades the course by total points instead of weights. */
  weighted: boolean;
  categories: { externalId: string; name: string; weight: number; dropLowest: number }[];
  assignments: {
    externalId: string;
    categoryExternalId: string;
    title: string;
    /** ISO timestamp from Canvas, or null. Converted to a local date in the browser. */
    dueAt: string | null;
    pointsPossible: number;
    /** Null until Canvas has a posted grade. */
    pointsEarned: number | null;
  }[];
  /** Assignments left out, with the reason (ungraded, unpublished, …). */
  skipped: number;
}
