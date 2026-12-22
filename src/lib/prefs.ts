/**
 * The settings that change how grades, the planner and the calendar work, kept
 * where plain functions can read them. The store sets them whenever settings
 * change; everything defaults to how GradePace worked before these settings.
 */
import { DEFAULT_SETTINGS, type HomeCardId, type LetterCutoffs, type Settings } from "./types.ts";

let active: Settings = DEFAULT_SETTINGS;

export function setActivePrefs(s: Settings): void {
  active = s;
}
export const prefs = (): Settings => active;

export const DEFAULT_CUTOFFS: LetterCutoffs = { A: 90, B: 80, C: 70, D: 60 };
export const SCALE_PRESETS: { id: string; label: string; cutoffs: LetterCutoffs }[] = [
  { id: "10", label: "90\u00a0/\u00a080 /\u00a070\u00a0/\u00a060", cutoffs: DEFAULT_CUTOFFS },
  { id: "7", label: "93\u00a0/\u00a085 /\u00a077\u00a0/\u00a070", cutoffs: { A: 93, B: 85, C: 77, D: 70 } },
  { id: "hard", label: "94\u00a0/\u00a086 /\u00a078\u00a0/\u00a070", cutoffs: { A: 94, B: 86, C: 78, D: 70 } },
];

/** Cutoffs that make sense: each letter below the one above it, all between 1 and 100. */
export function cleanCutoffs(c: Partial<LetterCutoffs> | undefined): LetterCutoffs {
  const out = { ...DEFAULT_CUTOFFS, ...c };
  const ok = (["A", "B", "C", "D"] as const).every((k) => Number.isFinite(out[k]) && out[k] > 0 && out[k] <= 100);
  return ok && out.A > out.B && out.B > out.C && out.C > out.D ? out : DEFAULT_CUTOFFS;
}

/** A grade rounded the way the school rounds it before picking a letter. */
export function roundGrade(percent: number, rounding: Settings["rounding"] = active.rounding): number {
  if (rounding === "whole") return Math.round(percent + 1e-9);
  if (rounding === "tenth") return Math.round((percent + 1e-9) * 10) / 10;
  return percent;
}

const BASE: Record<string, number> = { A: 4, B: 3, C: 2, D: 1, F: 0 };

/** Letter and GPA points for a percent, by the school's scale. */
export function letterAndPoints(percent: number, s: Settings = active): { letter: string; points: number } {
  const v = roundGrade(percent, s.rounding) + 1e-9;
  const c = cleanCutoffs(s.letterCutoffs);
  const bands: [string, number, number][] = [["A", c.A, 100], ["B", c.B, c.A], ["C", c.C, c.B], ["D", c.D, c.C]];
  let letter = "F";
  let sign = "";
  for (const [l, min, top] of bands) {
    if (v < min) continue;
    letter = l;
    const w = Math.max(1, top - min);
    if (v < min + w * 0.3) sign = "-";
    else if (l !== "A" && v >= min + w * 0.7) sign = "+";
    break;
  }
  const signs = s.plusMinus !== false;
  const shown = signs ? letter + sign : letter;
  let points = BASE[letter];
  if (signs && s.plusMinusGpa !== false && letter !== "F") points += sign === "+" ? 0.3 : sign === "-" ? -0.3 : 0;
  const scale = s.gpaScale ?? 4;
  if (scale === 5 && points > 0) points += 1;
  if (scale === 100) points = roundGrade(percent, s.rounding);
  return { letter: shown, points: Math.round(points * 100) / 100 };
}

/** Today as YYYY-MM-DD, local time. */
const todayKey = (now = new Date()) =>
  `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

/** Whether ungraded work due before today should count as a 0. */
export const countMissingAsZero = (): { on: boolean; today: string } => ({ on: Boolean(active.missingAsZero), today: todayKey() });

export const schoolDaysOf = (s: Settings = active): number[] => s.schoolDays?.length ? s.schoolDays : [1, 2, 3, 4, 5];

const minutesOf = (x: string | undefined, d: number) => (x && /^\d{2}:\d{2}$/.test(x) ? Number(x.slice(0, 2)) * 60 + Number(x.slice(3)) : d);

/** On a school day, half an hour after school ends (minutes after midnight); 0 otherwise. */
export function afterSchool(dayOfWeek: number, s: Settings = active): number {
  return s.schoolEnd && schoolDaysOf(s).includes(dayOfWeek) ? minutesOf(s.schoolEnd, 0) + 30 : 0;
}

/** A planning window that starts no earlier than the time after school. */
export function clampToSchool(window: { start: number; end: number }, dayOfWeek: number, s: Settings = active) {
  const start = Math.max(window.start, afterSchool(dayOfWeek, s));
  return { start, end: Math.max(start, window.end) };
}

/** The evening planning window: from the earliest study time (and after school on school days). */
export function studyWindow(dayOfWeek: number, s: Settings = active): { start: number; end: number } {
  return clampToSchool({ start: minutesOf(s.earliestStudy, 16 * 60), end: 21 * 60 + 30 }, dayOfWeek, s);
}

export const HOME_CARDS: { id: HomeCardId; label: string }[] = [
  { id: "today", label: "Today's plan" },
  { id: "tiles", label: "GPA and study budget" },
  { id: "focus", label: "Focus session button" },
  { id: "finals", label: "What do I need on the final?" },
  { id: "coming", label: "Coming up" },
  { id: "classes", label: "Your classes" },
];

/** Home cards in the chosen order; any card missing from the saved list is added, shown. */
export function homeCards(s: Settings = active): { id: HomeCardId; on: boolean }[] {
  const saved = (s.homeCards ?? []).filter((c) => HOME_CARDS.some((h) => h.id === c.id));
  const seen = new Set(saved.map((c) => c.id));
  return [...saved, ...HOME_CARDS.filter((h) => !seen.has(h.id)).map((h) => ({ id: h.id, on: true }))]
    .map((c) => (c.id === "classes" ? { ...c, on: true } : c));
}

/** Whether a time of day (minutes) falls in quiet hours, which may run past midnight. */
export function inQuietHours(minutes: number, s: Pick<Settings, "quietStart" | "quietEnd"> = active): boolean {
  const t = (x?: string) => (x && /^\d{2}:\d{2}$/.test(x) ? Number(x.slice(0, 2)) * 60 + Number(x.slice(3)) : null);
  const a = t(s.quietStart);
  const b = t(s.quietEnd);
  if (a === null || b === null || a === b) return false;
  return a < b ? minutes >= a && minutes < b : minutes >= a || minutes < b;
}

/**
 * The settings that change how numbers and screens look. The screen is redrawn
 * when one changes, so every grade on it follows at once.
 */
export function displayKey(s: Settings): string {
  return JSON.stringify([
    s.letterCutoffs, s.plusMinus, s.plusMinusGpa, s.rounding, s.gpaScale, s.missingAsZero, s.gradeDecimals,
    s.gradeDisplay, s.weekStartsOn, s.clock, s.homeCards, s.termEnd, s.finalsStart, s.schoolDays, s.hideGrades,
  ]);
}

/** A class grade as Settings says to show it: "91.4%", "A-" or "91.4% A-". */
export function gradeText(percent: number, s: Settings = active): { pct: string; letter: string; show: "percent" | "letter" | "both" } {
  return {
    pct: `${percent.toFixed(s.gradeDecimals ?? 1)}%`,
    letter: letterAndPoints(percent, s).letter,
    show: s.gradeDisplay ?? "both",
  };
}

const isDate = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
const isClock = (v: unknown): v is string => typeof v === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
const int = (v: unknown, lo: number, hi: number) =>
  typeof v === "number" && Number.isFinite(v) && v >= lo && v <= hi ? Math.round(v) : undefined;
const days = (v: unknown) =>
  Array.isArray(v) ? [...new Set(v.filter((d): d is number => Number.isInteger(d) && d >= 0 && d <= 6))].sort() : undefined;
const pick = <T extends string | number>(v: unknown, options: readonly T[]) => (options.includes(v as T) ? (v as T) : undefined);

/** The settings added for full customization, checked one by one, from saved or imported data. */
export function sanitizePrefs(s: Record<string, unknown>): Partial<Settings> {
  const out: Partial<Settings> = {};
  const put = <K extends keyof Settings>(k: K, v: Settings[K] | undefined) => {
    if (v !== undefined) out[k] = v;
  };
  if (s.letterCutoffs && typeof s.letterCutoffs === "object") {
    const c = cleanCutoffs(s.letterCutoffs as Partial<LetterCutoffs>);
    if (c !== DEFAULT_CUTOFFS) put("letterCutoffs", c);
  }
  for (const k of ["plusMinus", "plusMinusGpa", "missingAsZero", "focusNudge", "showClassTimes", "reduceMotion", "hideTips", "hideGrades"] as const) {
    if (typeof s[k] === "boolean") put(k, s[k] as boolean);
  }
  put("rounding", pick(s.rounding, ["none", "whole", "tenth"] as const));
  put("gpaScale", pick(s.gpaScale, [4, 5, 100] as const));
  put("gradeDecimals", pick(s.gradeDecimals, [0, 1, 2] as const));
  put("gradeDisplay", pick(s.gradeDisplay, ["percent", "letter", "both"] as const));
  put("defaultTarget", int(s.defaultTarget, 1, 110));
  if (Array.isArray(s.defaultCategories)) {
    const cats = s.defaultCategories
      .filter((c): c is { name: string; weight: number } =>
        Boolean(c) && typeof c.name === "string" && c.name.trim() !== "" && typeof c.weight === "number" && c.weight >= 0 && c.weight <= 100)
      .slice(0, 12)
      .map((c) => ({ name: c.name.trim().slice(0, 60), weight: Math.round(c.weight * 10) / 10 }));
    if (cats.length) put("defaultCategories", cats);
  }
  for (const k of ["termStart", "termEnd", "finalsStart", "finalsEnd"] as const) if (isDate(s[k])) put(k, s[k] as string);
  for (const k of ["schoolStart", "schoolEnd", "earliestStudy", "quietStart", "quietEnd"] as const) if (isClock(s[k])) put(k, s[k] as string);
  const school = days(s.schoolDays);
  if (school?.length) put("schoolDays", school);
  const noStudy = days(s.noStudyDays);
  if (noStudy?.length) put("noStudyDays", noStudy);
  put("maxStudyPerDay", int(s.maxStudyPerDay, 15, 16 * 60));
  put("blockMinutes", int(s.blockMinutes, 15, 180));
  put("breakMinutes", int(s.breakMinutes, 0, 60));
  put("prepDays", int(s.prepDays, 1, 7));
  put("prepMinutes", int(s.prepMinutes, 15, 120));
  put("reminderTiming", pick(s.reminderTiming, ["evening", "morning", "twoDays"] as const));
  put("weekStartsOn", pick(s.weekStartsOn, [0, 1] as const));
  put("calendarView", pick(s.calendarView, ["rays", "month", "week", "day"] as const));
  put("clock", pick(s.clock, ["12", "24"] as const));
  if (Array.isArray(s.homeCards)) {
    const ids = new Set(HOME_CARDS.map((h) => h.id));
    const seen = new Set<string>();
    const cards = s.homeCards.filter((c): c is { id: HomeCardId; on: boolean } =>
      Boolean(c) && ids.has(c.id) && typeof c.on === "boolean" && !seen.has(c.id) && Boolean(seen.add(c.id)));
    if (cards.length) put("homeCards", cards);
  }
  return out;
}
