/**
 * Evening-before reminders for work that's due, from the account's saved
 * classes (Canvas, MiStar scans or typed in). Pure, so it is unit tested.
 */
import { calculateUpcomingWeights } from "../gradeEngine.ts";
import { inQuietHours } from "../prefs.ts";
import { settingsOf, type AppState } from "../types.ts";
import type { PushPayload } from "./notify.ts";

/** Reminders go out from this local hour on, so they land in the evening, not at midnight. */
export const REMIND_FROM_HOUR = 16;

/** Today's date (YYYY-MM-DD) and hour in a time zone (the server's when none is known). */
export function localParts(now: Date, timeZone?: string): { date: string; hour: number } {
  let parts: Intl.DateTimeFormatPart[];
  try {
    parts = new Intl.DateTimeFormat("en-CA", {
      timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23",
    }).formatToParts(now);
  } catch {
    return localParts(now); // unknown time zone
  }
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return { date: `${get("year")}-${get("month")}-${get("day")}`, hour: Number(get("hour")) % 24 };
}

export function addDays(date: string, days: number): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

export interface ReminderResult {
  payload: PushPayload | null;
  /** "courseId:assignmentId" → the due date it was reminded for. Old entries are dropped. */
  reminded: Record<string, string>;
}

/**
 * One notification listing ungraded work due tomorrow that hasn't been
 * reminded yet. A due date that moves gets a fresh reminder.
 */
export function dueReminder(
  state: AppState | null, now: Date, timeZone: string | undefined, reminded: Record<string, string> = {},
): ReminderResult {
  const { date, hour } = localParts(now, timeZone);
  const kept = Object.fromEntries(Object.entries(reminded).filter(([, due]) => due >= date));
  if (!state) return { payload: null, reminded: kept };
  const s = settingsOf(state);
  // "evening": the day before from 4 pm. "morning": the same day from 7 am. "twoDays": two days before.
  const timing = s.reminderTiming ?? "evening";
  const from = timing === "morning" ? 7 : REMIND_FROM_HOUR;
  if (!s.dueReminders || hour < from || inQuietHours(hour * 60, s)) return { payload: null, reminded: kept };

  const tomorrow = addDays(date, timing === "morning" ? 0 : timing === "twoDays" ? 2 : 1);
  const when = timing === "morning" ? "today" : timing === "twoDays" ? "in 2 days" : "tomorrow";
  const due: { key: string; title: string; course: string; weight: number }[] = [];
  for (const c of state.courses) {
    for (const u of calculateUpcomingWeights(c, now)) {
      const a = u.assignment;
      const key = `${c.id}:${a.id}`;
      if (a.dueDate !== tomorrow || kept[key] === tomorrow) continue;
      due.push({ key, title: a.title, course: c.name, weight: u.weight });
    }
  }
  if (due.length === 0) return { payload: null, reminded: kept };
  due.sort((a, b) => b.weight - a.weight);
  for (const d of due) kept[d.key] = tomorrow;

  const pct = (w: number) => `${Math.round(w * 10) / 10}% of your grade`;
  const payload: PushPayload =
    due.length === 1
      ? { title: `Due ${when}: ${due[0].title}`, body: `${due[0].course}, ${pct(due[0].weight)}. You've got this.`, tag: "due-tomorrow", url: "/" }
      : {
          title: `${due.length} things due ${when}`,
          body:
            due.slice(0, 3).map((d) => `${d.title} (${d.course})`).join(", ") +
            (due.length > 3 ? ` and ${due.length - 3} more` : ""),
          tag: "due-tomorrow",
          url: "/",
        };
  return { payload, reminded: kept };
}
