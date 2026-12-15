/**
 * Study timer and hours log: the sessions you actually studied, so the week
 * plan can show studied vs. planned. Weeks run Monday to Sunday, local time.
 */
import type { ActiveTimer, StudySession } from "./types.ts";

/** A timer left running overnight is capped at this, so one slip can't wreck the week. */
export const MAX_SESSION_MINUTES = 8 * 60;
/** Most sessions kept per account. */
const MAX_SESSIONS = 2000;

export function startOfWeek(now: Date): Date {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const sinceMonday = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - sinceMonday);
  return d;
}

const inWeek = (session: StudySession, from: number) => Date.parse(session.startedAt) >= from;

/** This week's sessions, newest first. */
export function sessionsThisWeek(sessions: StudySession[], now: Date): StudySession[] {
  const from = startOfWeek(now).getTime();
  return sessions
    .filter((x) => inWeek(x, from))
    .sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt));
}

/** Minutes studied this week, by course id. */
export function studiedMinutesThisWeek(sessions: StudySession[], now: Date): Map<string, number> {
  const out = new Map<string, number>();
  for (const x of sessionsThisWeek(sessions, now)) out.set(x.courseId, (out.get(x.courseId) ?? 0) + x.minutes);
  return out;
}

/** Whole minutes for a stopped timer, or null when it ran under a minute. */
export function finishTimer(timer: ActiveTimer, end: Date): number | null {
  const ms = end.getTime() - Date.parse(timer.startedAt);
  if (!(ms >= 60_000)) return null;
  return Math.min(Math.round(ms / 60_000), MAX_SESSION_MINUTES);
}

/** 65s → "1:05", 1h2m5s → "1:02:05". */
export function formatElapsed(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const sec = String(total % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
}

/** Minutes as hours to one decimal, without a trailing ".0": 90 → "1.5". */
export function formatHours(minutes: number): string {
  return String(Math.round((minutes / 60) * 10) / 10);
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;
const isTime = (v: unknown): v is string => typeof v === "string" && v.length <= 40 && !Number.isNaN(Date.parse(v));

/**
 * Cleans the study fields of saved data. Sessions and timers for classes that
 * no longer exist are dropped; the fields are left out entirely when empty.
 */
export function sanitizeStudy(
  data: Record<string, unknown>,
  courseIds: Set<string>,
): { sessions?: StudySession[]; timer?: ActiveTimer } {
  const sessions: StudySession[] = (Array.isArray(data.sessions) ? data.sessions.slice(-MAX_SESSIONS) : [])
    .filter(isObj)
    .filter((x) => typeof x.id === "string" && x.id && courseIds.has(String(x.courseId)) && isTime(x.startedAt))
    .filter((x) => typeof x.minutes === "number" && x.minutes >= 1)
    .map((x) => ({
      id: String(x.id).slice(0, 80),
      courseId: String(x.courseId),
      startedAt: String(x.startedAt),
      minutes: Math.min(MAX_SESSION_MINUTES, Math.round(x.minutes as number)),
    }));
  const t = data.timer;
  const timer = isObj(t) && courseIds.has(String(t.courseId)) && isTime(t.startedAt)
    ? { courseId: String(t.courseId), startedAt: String(t.startedAt) }
    : null;
  return { ...(sessions.length ? { sessions } : {}), ...(timer ? { timer } : {}) };
}
