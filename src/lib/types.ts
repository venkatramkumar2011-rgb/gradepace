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
  /** How it's handed in, from Canvas: online, on paper, nothing to hand in, or another tool. */
  submit?: SubmitKind;
  /** Canvas says it was turned in and is waiting for a grade. */
  submitted?: boolean;
  /** Canvas marked it missing. */
  canvasMissing?: boolean;
  /** The grade is Canvas's automatic grade for missing work, not one a teacher entered. */
  autoGrade?: boolean;
  /** Your answer to "Is it really missing?": "yes" counts it, "no" waits for a real grade. */
  missing?: "yes" | "no";
}

export type SubmitKind = "online" | "paper" | "none" | "external";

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

  // ---- Grades ----
  /** Lowest percent for each letter. Default 90 / 80 / 70 / 60. */
  letterCutoffs?: LetterCutoffs;
  /** Letters get + and − (B+, B−). On unless turned off. */
  plusMinus?: boolean;
  /** + and − change GPA points (B+ = 3.3). On unless turned off. */
  plusMinusGpa?: boolean;
  /** How a grade is rounded before its letter is picked. Default "none". */
  rounding?: "none" | "whole" | "tenth";
  /** GPA out of 4, 5 or 100. Default 4. */
  gpaScale?: 4 | 5 | 100;
  /** Past-due work with no grade counts as a 0 instead of being left out. */
  missingAsZero?: boolean;
  /** Decimal places on grades. Default 1. */
  gradeDecimals?: 0 | 1 | 2;
  /** How a class grade is shown. Default "both". */
  gradeDisplay?: "percent" | "letter" | "both";
  /** Goal grade for a new class. Default 90. */
  defaultTarget?: number;
  /** Categories a new class starts with. */
  defaultCategories?: { name: string; weight: number }[];

  // ---- School year ----
  /** `YYYY-MM-DD`. The current term (semester or trimester). */
  termStart?: string;
  termEnd?: string;
  /** `YYYY-MM-DD`. Finals week. */
  finalsStart?: string;
  finalsEnd?: string;
  /** "HH:MM". When school starts and ends. */
  schoolStart?: string;
  schoolEnd?: string;
  /** Weekdays with school, 0 = Sunday. Default Monday to Friday. */
  schoolDays?: number[];

  // ---- Study planner ----
  /** Most study planned on one day, in minutes. Unset: no limit. */
  maxStudyPerDay?: number;
  /** Weekdays never to plan study on, 0 = Sunday. */
  noStudyDays?: number[];
  /** "HH:MM". Study isn't planned before it. Default 16:00. */
  earliestStudy?: string;
  /** Longest planned study block, minutes. Default 60. */
  blockMinutes?: number;
  /** Break between planned blocks, minutes. Default 15. */
  breakMinutes?: number;
  /** Days of test prep before a test. Default 3. */
  prepDays?: number;
  /** Length of a test prep session, minutes. Default 30 (longer the night before). */
  prepMinutes?: number;

  // ---- Reminders ----
  /** When the due-work reminder comes. Default "evening" (the day before). */
  reminderTiming?: "evening" | "morning" | "twoDays";
  /** "HH:MM". No reminders or nudges between these. */
  quietStart?: string;
  quietEnd?: string;
  /** The "time to focus" card for scheduled focus. On unless turned off. */
  focusNudge?: boolean;

  // ---- Calendar ----
  /** 0 = weeks start on Sunday, 1 = Monday (default). */
  weekStartsOn?: 0 | 1;
  /** The view the calendar opens in. Unset: the one you used last. */
  calendarView?: "rays" | "month" | "day";
  /** "12" or "24" hour time. Unset: the device's choice. */
  clock?: "12" | "24";
  /** Class times on the calendar. On unless turned off. */
  showClassTimes?: boolean;

  // ---- You ----
  /** What GradePace calls you. Empty: asked, and you'd rather not say. */
  name?: string;

  // ---- Look and feel ----
  /** Turn off movement across the app, whatever the device says. */
  reduceMotion?: boolean;
  /** Hide the sample-classes note and tips. */
  hideTips?: boolean;

  // ---- Privacy ----
  /** Blur grades until tapped. */
  hideGrades?: boolean;
}

export interface LetterCutoffs { A: number; B: number; C: number; D: number }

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
    submit?: SubmitKind;
    submitted?: boolean;
    canvasMissing?: boolean;
    autoGrade?: boolean;
  }[];
  /** Assignments left out, with the reason (ungraded, unpublished, …). */
  skipped: number;
}
