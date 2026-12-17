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
    detail: "Blocked apps show a reminder. You can end the session with one tap.",
  },
  {
    value: "firm",
    label: "Firm",
    line: "Pause before you quit",
    detail: "Ending early takes a 3-second hold, so quitting is a choice, not a reflex.",
  },
  {
    value: "locked",
    label: "Locked",
    line: "No way out until it's done",
    detail: "Apps stay blocked until the timer ends. An emergency unlock exists, but it breaks your streak.",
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
};

export type FocusState = {
  sessions: FocusSession[];
  strictness: Strictness;
  blocked: string[];
  minutes: number;
};

export const DEFAULT_FOCUS: FocusState = {
  sessions: [],
  strictness: "firm",
  blocked: ["tiktok", "instagram", "youtube", "snapchat"],
  minutes: 45,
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
      .reduce((sum, s) => sum + ((s.endedAt as number) - s.startedAt) / 60_000, 0),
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
    if (!v || typeof v !== "object") return { ...DEFAULT_FOCUS };
    const sessions = Array.isArray(v.sessions)
      ? v.sessions.filter(
          (s: FocusSession) =>
            s && typeof s.startedAt === "number" && typeof s.plannedMin === "number" && isStrictness(s.strictness),
        )
      : [];
    return {
      sessions,
      strictness: isStrictness(v.strictness) ? v.strictness : DEFAULT_FOCUS.strictness,
      blocked: Array.isArray(v.blocked) ? v.blocked.filter((x: unknown) => typeof x === "string") : DEFAULT_FOCUS.blocked,
      minutes: typeof v.minutes === "number" && v.minutes >= 5 && v.minutes <= 240 ? v.minutes : DEFAULT_FOCUS.minutes,
    };
  } catch {
    return { ...DEFAULT_FOCUS };
  }
}
