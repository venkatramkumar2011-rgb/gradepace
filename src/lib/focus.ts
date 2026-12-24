/**
 * Focus mode: study sessions that lock away distracting apps, with three
 * strictness levels. The web app keeps the timer, the rules, the streak and the
 * study log; actually blocking other apps needs the native phone app (Screen
 * Time on iOS, Usage Access on Android), which reads this same state.
 */

export type Strictness = "gentle" | "firm" | "locked";

export const STRICTNESS: { value: Strictness; label: string; line: string; detail: string }[] = [
  {
    value: "gentle",
    label: "Gentle",
    line: "A nudge, not a wall",
    detail: "One tap ends it.",
  },
  {
    value: "firm",
    label: "Firm",
    line: "Pause before you quit",
    detail: "Hold for 3 seconds to end early.",
  },
  {
    value: "locked",
    label: "Locked",
    line: "No way out until it's done",
    detail: "No ending early. The emergency unlock breaks your streak.",
  },
];

export type EndRule =
  | { kind: "tap" }
  | { kind: "hold"; ms: number }
  | { kind: "locked"; emergencyHoldMs: number };

export function endRule(s: Strictness): EndRule {
  if (s === "gentle") return { kind: "tap" };
  if (s === "firm") return { kind: "hold", ms: 3000 };
  return { kind: "locked", emergencyHoldMs: 10_000 };
}

/** The distractions most students name first. Ids match what the native app maps to bundle ids. */
export const DISTRACTIONS = [
  { id: "tiktok", label: "TikTok" },
  { id: "instagram", label: "Instagram" },
  { id: "youtube", label: "YouTube" },
  { id: "snapchat", label: "Snapchat" },
  { id: "x", label: "X" },
  { id: "reddit", label: "Reddit" },
  { id: "discord", label: "Discord" },
  { id: "netflix", label: "Netflix" },
  { id: "twitch", label: "Twitch" },
  { id: "games", label: "Games" },
] as const;

/** A stretch of focus for one class. null is "Anything": just the timer. */
export type FocusPart = { courseId: string | null; minutes: number };

export type FocusSession = {
  id: string;
  startedAt: number;
  plannedMin: number;
  /** null while the session is running. */
  endedAt: number | null;
  /** True when the timer ran out; false when it was ended early. */
  completed: boolean;
  strictness: Strictness;
  blocked: string[];
  courseId: string | null;
  /** Only when several classes share the time: in order, adding up to all of it (one per round in a Pomodoro). */
  parts?: FocusPart[];
  /** Set for a Pomodoro run: rounds of focus with short breaks between them. */
  pomodoro?: Pomodoro;
};

export type Pomodoro = { rounds: number; work: number; rest: number };
export const POMODORO_WORK = 25;
export const POMODORO_REST = 5;

/** Whole length of a Pomodoro run: no break after the last round. */
export function pomodoroTotalMin(p: Pomodoro): number {
  return p.rounds * p.work + Math.max(0, p.rounds - 1) * p.rest;
}

export interface PomodoroPhase {
  phase: "focus" | "break";
  /** 1-based. */
  round: number;
  phaseTotalMs: number;
  phaseLeftMs: number;
}

/** Where a Pomodoro run is after `elapsedMs`. */
export function pomodoroPhase(p: Pomodoro, elapsedMs: number): PomodoroPhase {
  const work = p.work * 60_000;
  const rest = p.rest * 60_000;
  const cycle = work + rest;
  const t = Math.max(0, Math.min(elapsedMs, pomodoroTotalMin(p) * 60_000));
  const round = Math.min(p.rounds, Math.floor(t / cycle) + 1);
  const into = t - (round - 1) * cycle;
  if (into < work || round === p.rounds) {
    return { phase: "focus", round, phaseTotalMs: work, phaseLeftMs: Math.max(0, work - into) };
  }
  return { phase: "break", round, phaseTotalMs: rest, phaseLeftMs: cycle - into };
}

function pomodoroFocusMs(p: Pomodoro, elapsedMs: number): number {
  const work = p.work * 60_000;
  const cycle = work + p.rest * 60_000;
  const t = Math.max(0, Math.min(elapsedMs, pomodoroTotalMin(p) * 60_000));
  const full = Math.floor(t / cycle);
  const into = t - full * cycle;
  return full * work + Math.min(into, work);
}

/** Minutes actually spent in focus rounds (breaks don't count as study time). */
export function pomodoroFocusMinutes(p: Pomodoro, elapsedMs: number): number {
  return Math.round(pomodoroFocusMs(p, elapsedMs) / 60_000);
}

/** Minutes of real focus in a finished session. */
export function sessionFocusMinutes(s: FocusSession): number {
  if (s.endedAt === null) return 0;
  const elapsed = s.endedAt - s.startedAt;
  return s.pomodoro ? pomodoroFocusMinutes(s.pomodoro, elapsed) : elapsed / 60_000;
}

// ---------- several classes in one session ----------

export const MAX_MIX = 6;

/** What you're studying: one class, or several sharing the time. */
export type FocusMix = {
  /** In the order you'll study them, with each one's share of a single block. */
  picks: { id: string | null; share: number }[];
  /** The class of each Pomodoro round, when they were picked one by one. Otherwise the picks take turns. */
  rounds?: (string | null)[];
  /** The day it was made. A new day starts from what's due next again. */
  day: string;
};

/** Cuts a block by shares into minutes that add up exactly: in fives when they fit, never less than a minute each. */
export function splitMinutes(total: number, shares: number[]): number[] {
  const whole = Math.floor(total);
  const step = whole % 5 === 0 && whole / 5 >= shares.length ? 5 : 1;
  const units = whole / step;
  const some = shares.slice(0, Math.max(1, units));
  if (some.length <= 1) return [total];
  const sum = some.reduce((a, b) => a + b, 0);
  const want = some.map((x) => (x / sum) * units);
  const got = want.map((x) => Math.max(1, Math.floor(x + 1e-9)));
  for (let left = units - got.reduce((a, b) => a + b, 0); left !== 0; left -= Math.sign(left)) {
    let at = -1;
    got.forEach((g, i) => {
      if (left < 0 && g <= 1) return;
      if (at < 0 || Math.sign(left) * (want[i] - g - (want[at] - got[at])) > 1e-9) at = i;
    });
    got[at] += Math.sign(left);
  }
  return got.map((g, i) => g * step + (i === got.length - 1 ? total - whole : 0));
}

/** The class of each round. */
export function mixRounds(mix: Pick<FocusMix, "picks" | "rounds">, rounds: number): (string | null)[] {
  const from = mix.rounds?.length ? mix.rounds : mix.picks.map((x) => x.id);
  return Array.from({ length: rounds }, (_, i) => from[i % from.length] ?? null);
}

/** The classes of a session about to start, with their minutes. */
export function mixParts(mix: Pick<FocusMix, "picks" | "rounds">, plan: { mode: "block"; minutes: number } | { mode: "pomodoro"; rounds: number }): FocusPart[] {
  if (plan.mode === "pomodoro") return mixRounds(mix, plan.rounds).map((courseId) => ({ courseId, minutes: POMODORO_WORK }));
  return splitMinutes(plan.minutes, mix.picks.map((x) => x.share)).map((minutes, i) => ({ courseId: mix.picks[i]?.id ?? null, minutes }));
}

/** How a session keeps its classes: one is just a courseId, several keep their parts. */
export function sessionClasses(parts: FocusPart[]): Pick<FocusSession, "courseId" | "parts"> {
  const courseId = parts[0]?.courseId ?? null;
  return parts.some((x) => x.courseId !== courseId) ? { courseId, parts } : { courseId };
}

/** Real focus in `elapsedMs` of a session, breaks left out. */
function focusMs(s: FocusSession, elapsedMs: number): number {
  return s.pomodoro ? pomodoroFocusMs(s.pomodoro, elapsedMs) : Math.max(0, Math.min(elapsedMs, s.plannedMin * 60_000));
}

export interface PartNow {
  index: number;
  part: FocusPart;
  totalMs: number;
  leftMs: number;
  /** The next different class, or undefined when this is the last one. */
  next?: FocusPart;
}

/** Which class a shared session is on. In a break it's already the one that comes next. */
export function partNow(s: FocusSession, elapsedMs: number): PartNow | null {
  if (!s.parts?.length) return null;
  let at = focusMs(s, elapsedMs);
  let index = 0;
  while (index < s.parts.length - 1 && at >= s.parts[index].minutes * 60_000) at -= s.parts[index++].minutes * 60_000;
  const part = s.parts[index];
  const totalMs = part.minutes * 60_000;
  return { index, part, totalMs, leftMs: Math.max(0, totalMs - at), next: s.parts.slice(index + 1).find((x) => x.courseId !== part.courseId) };
}

/** What a finished session gave each class: whole minutes, and when that class first came up. */
export function studiedByClass(s: FocusSession): { courseId: string | null; minutes: number; startedAt: number }[] {
  if (s.endedAt === null) return [];
  if (!s.parts?.length) return [{ courseId: s.courseId, minutes: Math.round(sessionFocusMinutes(s)), startedAt: s.startedAt }];
  let left = focusMs(s, s.endedAt - s.startedAt);
  let startsAt = s.startedAt;
  const out = new Map<string | null, { ms: number; startedAt: number }>();
  for (const x of s.parts) {
    const ms = Math.min(left, x.minutes * 60_000);
    if (ms <= 0) break;
    const was = out.get(x.courseId);
    out.set(x.courseId, { ms: (was?.ms ?? 0) + ms, startedAt: was?.startedAt ?? startsAt });
    left -= ms;
    startsAt += (x.minutes + (s.pomodoro?.rest ?? 0)) * 60_000;
  }
  return [...out].map(([courseId, x]) => ({ courseId, minutes: Math.round(x.ms / 60_000), startedAt: x.startedAt })).filter((x) => x.minutes >= 1);
}

const isClass = (v: unknown): v is string | null => v === null || typeof v === "string";

function parseMix(v: unknown): FocusMix | undefined {
  const m = v as FocusMix | null | undefined;
  if (!m || typeof m.day !== "string" || !Array.isArray(m.picks)) return undefined;
  const picks = m.picks.filter((x, i) => x && isClass(x.id) && x.share > 0 && Number.isFinite(x.share) && m.picks.findIndex((y) => y?.id === x.id) === i).slice(0, MAX_MIX);
  if (!picks.length) return undefined;
  const rounds = Array.isArray(m.rounds) && m.rounds.length > 0 && m.rounds.every(isClass) ? m.rounds.slice(0, 8) : undefined;
  return { day: m.day, picks: picks.map((x) => ({ id: x.id, share: x.share })), ...(rounds ? { rounds } : {}) };
}

/** Parts that don't make sense are dropped, and the session falls back to its one class. */
function cleanSession(s: FocusSession): FocusSession {
  if (s.parts === undefined) return s;
  const ok = Array.isArray(s.parts) && s.parts.length > 1 && s.parts.every((x) => x && isClass(x.courseId) && x.minutes > 0 && Number.isFinite(x.minutes));
  if (ok) return s;
  const plain = { ...s };
  delete plain.parts;
  return plain;
}

export type FocusState = {
  sessions: FocusSession[];
  strictness: Strictness;
  blocked: string[];
  minutes: number;
  /** One long block, or Pomodoro rounds. */
  mode: "block" | "pomodoro";
  rounds: number;
  /** Repeating focus times, like 7 to 9 pm on school nights. */
  schedules: FocusSchedule[];
  /** What today's sessions are for. */
  mix?: FocusMix;
  /** `${scheduleId}@${day}` for a scheduled focus the student skipped today. */
  skipped?: string;
};

/**
 * A focus time that repeats every week. Inside the window the app offers to start
 * (or starts on its own, with `auto`) a session that runs to the window's end.
 * The phone app will use the same schedules to block apps on time.
 */
export type FocusSchedule = {
  id: string;
  /** 0 = Sunday ... 6 = Saturday. */
  days: number[];
  /** "HH:MM", local time; end is later the same day. */
  start: string;
  end: string;
  on: boolean;
  auto: boolean;
};

const toMin = (hhmm: string) => {
  const m = /^(\d{2}):(\d{2})$/.exec(hhmm);
  if (!m) return NaN;
  const h = Number(m[1]), mm = Number(m[2]);
  return h < 24 && mm < 60 ? h * 60 + mm : NaN;
};

const atMinute = (day: Date, minute: number) => {
  const d = new Date(day);
  d.setHours(0, minute, 0, 0);
  return d.getTime();
};

/** The window of `s` on the day of `now`, or null when it doesn't run that day. */
export function scheduleWindow(s: FocusSchedule, now: Date): { startsAt: number; endsAt: number } | null {
  const a = toMin(s.start), b = toMin(s.end);
  if (!s.days.includes(now.getDay()) || !(b > a)) return null;
  return { startsAt: atMinute(now, a), endsAt: atMinute(now, b) };
}

export const SCHOOL_NIGHTS = [0, 1, 2, 3, 4];

export function newSchedule(id: string): FocusSchedule {
  return { id, days: [...SCHOOL_NIGHTS], start: "19:00", end: "21:00", on: true, auto: false };
}

export interface DueFocus {
  schedule: FocusSchedule;
  endsAt: number;
  /** Minutes left in the window, which is how long the session runs. */
  minutes: number;
}

/**
 * The scheduled focus to offer right now: inside an on schedule's window, with at
 * least 5 minutes left, not skipped today, and no session started in the window yet.
 */
export function dueSchedule(state: FocusState, now: number): DueFocus | null {
  const today = new Date(now);
  for (const s of state.schedules) {
    if (!s.on) continue;
    const w = scheduleWindow(s, today);
    if (!w || now < w.startsAt || now >= w.endsAt) continue;
    const minutes = Math.floor((w.endsAt - now) / 60_000);
    if (minutes < 5) continue;
    if (state.skipped === `${s.id}@${dayKey(now)}`) continue;
    if (state.sessions.some((x) => x.startedAt >= w.startsAt && x.startedAt < w.endsAt)) continue;
    return { schedule: s, endsAt: w.endsAt, minutes };
  }
  return null;
}

/** Marks today's run of a schedule as skipped. */
export function skipKey(scheduleId: string, now: number): string {
  return `${scheduleId}@${dayKey(now)}`;
}

/** When the next scheduled focus starts after `now` (looks a week ahead), or null. */
export function nextScheduledStart(schedules: FocusSchedule[], now: number): number | null {
  let best: number | null = null;
  for (let i = 0; i < 8; i++) {
    const day = new Date(now);
    day.setDate(day.getDate() + i);
    for (const s of schedules) {
      if (!s.on) continue;
      const w = scheduleWindow(s, day);
      if (w && w.startsAt > now && (best === null || w.startsAt < best)) best = w.startsAt;
    }
    if (best !== null) return best;
  }
  return best;
}

function parseSchedules(v: unknown): FocusSchedule[] {
  if (!Array.isArray(v)) return [];
  return v
    .filter((s) => s && typeof s === "object" && typeof s.id === "string" && toMin(s.end) > toMin(s.start))
    .slice(0, 10)
    .map((s) => ({
      id: s.id,
      days: Array.isArray(s.days) ? [...new Set<number>(s.days.filter((d: unknown) => Number.isInteger(d) && (d as number) >= 0 && (d as number) <= 6))].sort() : [],
      start: s.start,
      end: s.end,
      on: s.on !== false,
      auto: s.auto === true,
    }));
}

export const DEFAULT_FOCUS: FocusState = {
  sessions: [],
  strictness: "firm",
  blocked: ["tiktok", "instagram", "youtube", "snapchat"],
  minutes: 45,
  mode: "block",
  rounds: 4,
  schedules: [],
};

export function remainingMs(s: FocusSession, now: number): number {
  return Math.max(0, s.startedAt + s.plannedMin * 60_000 - now);
}

const dayKey = (t: number | Date) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
};

/** Minutes actually focused on the given day (ended-early sessions count what was done). */
export function focusedMinutes(sessions: FocusSession[], day: Date): number {
  const key = dayKey(day);
  return Math.round(
    sessions
      .filter((s) => s.endedAt !== null && dayKey(s.startedAt) === key)
      .reduce((sum, s) => sum + sessionFocusMinutes(s), 0),
  );
}

/** Days in a row with at least one finished session, counting back from today (or yesterday). */
export function streakDays(sessions: FocusSession[], today: Date): number {
  const done = new Set(sessions.filter((s) => s.completed).map((s) => dayKey(s.startedAt)));
  const d = new Date(today);
  if (!done.has(dayKey(d))) d.setDate(d.getDate() - 1);
  let n = 0;
  while (done.has(dayKey(d))) {
    n++;
    d.setDate(d.getDate() - 1);
  }
  return n;
}

const isStrictness = (v: unknown): v is Strictness => v === "gentle" || v === "firm" || v === "locked";

export function parseFocusState(raw: string | null): FocusState {
  try {
    const v = JSON.parse(raw ?? "");
    if (!v || typeof v !== "object") return { ...DEFAULT_FOCUS, schedules: [] };
    const sessions = Array.isArray(v.sessions)
      ? v.sessions.filter(
          (s: FocusSession) =>
            s && typeof s.startedAt === "number" && typeof s.plannedMin === "number" && isStrictness(s.strictness),
        ).map(cleanSession)
      : [];
    const mix = parseMix(v.mix);
    return {
      sessions,
      strictness: isStrictness(v.strictness) ? v.strictness : DEFAULT_FOCUS.strictness,
      blocked: Array.isArray(v.blocked) ? v.blocked.filter((x: unknown) => typeof x === "string") : DEFAULT_FOCUS.blocked,
      minutes: typeof v.minutes === "number" && v.minutes >= 5 && v.minutes <= 240 ? v.minutes : DEFAULT_FOCUS.minutes,
      mode: v.mode === "pomodoro" ? "pomodoro" : "block",
      rounds: Number.isInteger(v.rounds) && v.rounds >= 1 && v.rounds <= 8 ? v.rounds : DEFAULT_FOCUS.rounds,
      schedules: parseSchedules(v.schedules),
      ...(mix ? { mix } : {}),
      ...(typeof v.skipped === "string" ? { skipped: v.skipped } : {}),
    };
  } catch {
    return { ...DEFAULT_FOCUS, schedules: [] };
  }
}

/** How a stretch of time is drawn as sun rays: how many, and how long each one stands for. */
export function raysFor(minutes: number): { count: number; each: string } {
  if (minutes < 12) return { count: Math.max(4, Math.round(minutes * 4)), each: "15 seconds" };
  if (minutes <= 60) return { count: Math.round(minutes), each: "a minute" };
  if (minutes <= 120) return { count: Math.round(minutes / 2), each: "2 minutes" };
  return { count: Math.round(minutes / 5), each: "5 minutes" };
}
