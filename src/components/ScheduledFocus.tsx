"use client";

import { AlarmClock, CalendarClock, Plus, Trash2, X } from "lucide-react";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import {
  dueSchedule, newSchedule, nextScheduledStart, parseFocusState, skipKey,
  type DueFocus, type FocusSchedule, type FocusSession, type FocusState,
} from "@/lib/focus";
import { newId } from "@/lib/store";
import { haptic } from "@/lib/haptics";
import { Button, IconButton, cx, inputClass } from "./ui";

export const FOCUS_KEY = "gradepace-focus";
const DAYS = ["S", "M", "T", "W", "T", "F", "S"];
const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const clock = (t: number | string) => {
  const d = typeof t === "number" ? new Date(t) : new Date(`2000-01-01T${t}`);
  return d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
};

function dayLabel(t: number, now: number) {
  const d = new Date(t), today = new Date(now), tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  if (d.toDateString() === today.toDateString()) return "Today";
  if (d.toDateString() === tomorrow.toDateString()) return "Tomorrow";
  return d.toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" });
}

/** A session that runs from now to the end of the scheduled window. */
export function scheduledSession(state: FocusState, due: DueFocus, courseId: string | null): FocusSession {
  return {
    id: newId(),
    startedAt: Date.now(),
    plannedMin: due.minutes,
    endedAt: null,
    completed: false,
    strictness: state.strictness,
    blocked: state.blocked,
    courseId,
  };
}

/** Re-checks the clock every 20 seconds, so a window opening while the app is open is noticed. */
export function useMinuteClock(enabled = true) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!enabled) return;
    const id = window.setInterval(() => setNow(Date.now()), 20_000);
    const wake = () => setNow(Date.now());
    document.addEventListener("visibilitychange", wake);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", wake);
    };
  }, [enabled]);
  return now;
}

/** "It's focus time" on the Focus screen, with Start and Skip tonight. */
export function DueFocusBanner({ due, onStart, onSkip }: { due: DueFocus; onStart: () => void; onSkip: () => void }) {
  return (
    <div role="status" className="rise surface mt-6 flex flex-wrap items-center gap-3 rounded-2xl px-4 py-3">
      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-accent-soft text-accent-ink">
        <AlarmClock className="size-4.5" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-medium">It&apos;s your focus time</span>
        <span className="block text-sm text-ink-soft">
          Until {clock(due.endsAt)}, {due.minutes} min left.
        </span>
      </span>
      <Button variant="ghost" size="sm" onClick={onSkip}>Skip tonight</Button>
      <Button variant="primary" size="sm" onClick={onStart}>Start</Button>
    </div>
  );
}

/** The list of repeating focus times, on the Focus screen. */
export function ScheduleEditor({ state, save, now }: { state: FocusState; save: (s: FocusState) => void; now: number }) {
  const set = (id: string, patch: Partial<FocusSchedule>) =>
    save({ ...state, schedules: state.schedules.map((s) => (s.id === id ? { ...s, ...patch } : s)) });
  const add = () => save({ ...state, schedules: [...state.schedules, newSchedule(newId())] });
  const remove = (id: string) => save({ ...state, schedules: state.schedules.filter((s) => s.id !== id) });
  const next = nextScheduledStart(state.schedules, now);
  const nextLabel = next === null ? null : `${dayLabel(next, now)} at ${clock(next)}`;

  return (
    <section className="rise glass-panel p-5 sm:p-6 lg:col-span-2" style={{ "--i": 4 } as CSSProperties} aria-labelledby="sched-h">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="sched-h" className="text-sm font-medium text-ink-soft">Scheduled focus</h2>
        {nextLabel && <span className="text-sm text-ink-faint">Next: {nextLabel}</span>}
      </div>
      {state.schedules.length === 0 && (
        <p className="mt-2 max-w-prose text-sm text-ink-soft">
          Set a time that repeats, like 7 to 9 pm on school nights. When it comes around, GradePace offers to start,
          or starts on its own.
        </p>
      )}

      <ul className="mt-3 space-y-3">
        {state.schedules.map((s) => {
          const bad = !(s.end > s.start);
          return (
            <li key={s.id} className={cx("rounded-2xl bg-line-soft/50 p-3 sm:p-4", !s.on && "opacity-60")}>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
                <div className="flex gap-1" role="group" aria-label="Days">
                  {DAYS.map((d, i) => {
                    const on = s.days.includes(i);
                    return (
                      <button key={i} type="button" aria-pressed={on} aria-label={DAY_NAMES[i]}
                        onClick={() => set(s.id, { days: on ? s.days.filter((x) => x !== i) : [...s.days, i].sort() })}
                        className={cx("press grid size-8 place-items-center rounded-full text-[13px] font-semibold ring-1 transition-colors",
                          on ? "bg-ink text-paper ring-ink" : "bg-card text-ink-soft ring-line hover:text-ink")}>
                        {d}
                      </button>
                    );
                  })}
                </div>
                <div className="flex items-center gap-2 text-sm">
                  <input type="time" aria-label="Starts" className={cx(inputClass, "w-32 min-w-0")} value={s.start}
                    onChange={(e) => e.target.value && set(s.id, { start: e.target.value })} />
                  <span className="text-ink-faint">to</span>
                  <input type="time" aria-label="Ends" className={cx(inputClass, "w-32 min-w-0")} value={s.end}
                    onChange={(e) => e.target.value && set(s.id, { end: e.target.value })} />
                </div>
              </div>
              {bad && <p className="mt-2 text-sm text-bad">The end has to be after the start (same day).</p>}
              <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-sm">
                <label className="inline-flex cursor-pointer items-center gap-2">
                  <input type="checkbox" role="switch" checked={s.on} onChange={(e) => set(s.id, { on: e.target.checked })}
                    className="size-4 accent-[var(--color-accent)]" />
                  On
                </label>
                <label className="order-last inline-flex w-full cursor-pointer items-center gap-2 sm:order-none sm:w-auto">
                  <input type="checkbox" checked={s.auto} onChange={(e) => set(s.id, { auto: e.target.checked })}
                    className="size-4 accent-[var(--color-accent)]" />
                  Start on its own when the app is open
                </label>
                <IconButton label="Remove this focus time" className="ml-auto" onClick={() => remove(s.id)}>
                  <Trash2 className="size-4" />
                </IconButton>
              </div>
            </li>
          );
        })}
      </ul>

      <div className="mt-3">
        <Button variant="ghost" size="sm" onClick={add}><Plus className="size-4" /> Add a focus time</Button>
      </div>
      <p className="mt-3 flex gap-2.5 text-[13px] leading-relaxed text-ink-faint">
        <CalendarClock className="mt-0.5 size-4 shrink-0" aria-hidden />
        <span>Sessions use your strictness and blocked apps from above, and end when the focus time does.</span>
      </p>
    </section>
  );
}

/**
 * On every screen but Focus: when a scheduled focus opens, a small card offers to start it
 * (or starts it on its own) and takes you to Focus.
 */
export function ScheduledFocusNudge({ onFocus }: { onFocus: () => void }) {
  const now = useMinuteClock();
  const [, bump] = useState(0);
  const state = parseFocusState(localStorage.getItem(FOCUS_KEY));
  const running = state.sessions.some((s) => s.endedAt === null);
  const due = running ? null : dueSchedule(state, now);

  const write = (next: FocusState) => {
    localStorage.setItem(FOCUS_KEY, JSON.stringify(next));
    bump((n) => n + 1);
  };
  // Saves the session and opens Focus, which picks it up as the running session.
  const begin = (d: DueFocus) => {
    const cur = parseFocusState(localStorage.getItem(FOCUS_KEY));
    if (cur.sessions.some((x) => x.endedAt === null)) return onFocus();
    localStorage.setItem(FOCUS_KEY, JSON.stringify({ ...cur, sessions: [...cur.sessions, scheduledSession(cur, d, null)] }));
    haptic("medium");
    onFocus();
  };
  const beginRef = useRef(begin);
  useEffect(() => {
    beginRef.current = begin;
  });
  const autoDue = due?.schedule.auto ? due : null;
  const autoId = autoDue ? `${autoDue.schedule.id}@${autoDue.endsAt}` : null;
  useEffect(() => {
    if (!autoId || !autoDue) return;
    // A beat later, so the app's router is ready to switch screens.
    const t = window.setTimeout(() => beginRef.current(autoDue), 300);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per window
  }, [autoId]);

  if (!due || due.schedule.auto) return null;
  return (
    <div role="status" className="fixed inset-x-0 bottom-[92px] z-30 flex justify-center px-4 lg:bottom-6">
      <div className="surface flex w-full max-w-md items-center gap-3 rounded-2xl py-2.5 pl-3.5 pr-2">
        <AlarmClock className="size-5 shrink-0 text-accent-mark" aria-hidden />
        <span className="min-w-0 flex-1 text-sm">
          <span className="font-medium">Focus time</span>
          <span className="text-ink-soft"> until {clock(due.endsAt)}</span>
        </span>
        <Button variant="primary" size="sm" onClick={() => begin(due)}>Start</Button>
        <IconButton label="Skip tonight" onClick={() => write({ ...state, skipped: skipKey(due.schedule.id, now) })}>
          <X className="size-4" />
        </IconButton>
      </div>
    </div>
  );
}
