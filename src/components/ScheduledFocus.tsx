"use client";

import { AlarmClock, Plus, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  dueSchedule, newSchedule, nextScheduledStart, parseFocusState, skipKey,
  type DueFocus, type FocusSchedule, type FocusSession, type FocusState,
} from "@/lib/focus";
import { newId } from "@/lib/store";
import { selfStarting } from "@/lib/appBlock";
import { haptic } from "@/lib/haptics";
import { AndroidSettings } from "./AppBlocking";
import { Button, IconButton, Modal, TimeTap, cx } from "./ui";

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
    <div role="status" className="rise surface mb-6 flex flex-wrap items-center gap-3 rounded-2xl px-4 py-3">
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

/** "Mon to Fri", "Every day", "Weekends", or the days by name. */
function daysText(days: number[]): string {
  const key = [...days].sort().join("");
  if (key === "0123456") return "Every day";
  if (key === "12345") return "Weekdays";
  if (key === "01234") return "School nights";
  if (key === "06") return "Weekends";
  return days.map((d) => DAY_NAMES[d].slice(0, 3)).join(", ");
}
/** The Focus screen's one line about it: the next time that's coming, or "Off". */
export function scheduleLine(schedules: FocusSchedule[], now: number): string {
  const next = nextScheduledStart(schedules, now);
  return next === null ? "Off" : `${dayLabel(next, now)}, ${clock(next).replace(":00", "")}`;
}

const IDEAS: { title: string; detail: string; set: Partial<FocusSchedule> }[] = [
  { title: "School nights", detail: "7 to 9 PM, Sunday to Thursday", set: { days: [0, 1, 2, 3, 4], start: "19:00", end: "21:00" } },
  { title: "Right after school", detail: "3:30 to 5 PM, Monday to Friday", set: { days: [1, 2, 3, 4, 5], start: "15:30", end: "17:00" } },
  { title: "Weekend mornings", detail: "10 AM to noon, Saturday and Sunday", set: { days: [0, 6], start: "10:00", end: "12:00" } },
];

/** Focus times that repeat: pick one that sounds like you, then nudge the time or the days. */
export function ScheduleSheet({ state, save, onClose }: { state: FocusState; save: (s: FocusState) => void; onClose: () => void }) {
  const set = (id: string, patch: Partial<FocusSchedule>) =>
    save({ ...state, schedules: state.schedules.map((s) => (s.id === id ? { ...s, ...patch } : s)) });
  const add = (patch: Partial<FocusSchedule>) => {
    haptic("light");
    save({ ...state, schedules: [...state.schedules, { ...newSchedule(newId()), ...patch }] });
  };
  const remove = (id: string) => save({ ...state, schedules: state.schedules.filter((s) => s.id !== id) });
  const ideas = IDEAS.filter((i) => !state.schedules.some((s) => daysText(s.days) === daysText(i.set.days!)));

  return (
    <Modal poster title="Schedule" subtitle="Focus at the same time every week, without having to remember." onClose={onClose}>
      <ul className="space-y-9">
        {state.schedules.map((s) => (
          <li key={s.id} className="pop-in text-center">
            <div className={cx("transition-opacity duration-300", !s.on && "opacity-45")}>
              <div className="flex items-center justify-center gap-1">
                <TimeTap label="Starts" className="poster press px-2 text-[46px] leading-none" value={s.start} onChange={(start) => set(s.id, { start })} />
                <span className="text-[16px] font-semibold text-ink-soft">to</span>
                <TimeTap label="Ends" className="poster press px-2 text-[46px] leading-none" value={s.end} onChange={(end) => set(s.id, { end })} />
              </div>
              {s.end <= s.start && <p className="mt-1 text-[14px] text-bad">It has to end after it starts, on the same day.</p>}
              <div className="mx-auto mt-3 grid max-w-sm grid-cols-7 gap-1.5" role="group" aria-label="Days">
                {DAYS.map((d, i) => {
                  const on = s.days.includes(i);
                  return (
                    <button key={i} type="button" aria-pressed={on} aria-label={DAY_NAMES[i]}
                      onClick={() => set(s.id, { days: on ? s.days.filter((x) => x !== i) : [...s.days, i].sort() })}
                      className={cx("press grid aspect-square place-items-center rounded-full text-[15px] font-semibold transition-colors duration-200", on ? "bg-ink text-paper" : "bg-line-soft text-ink-soft")}>
                      {d}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="mt-4 divide-y-2 divide-line border-y-2 border-line text-left">
              <label className="flex cursor-pointer items-center justify-between gap-3 py-3">
                <span className="text-[17px] font-semibold tracking-[-0.01em]">{daysText(s.days) || "No days yet"}</span>
                <input type="checkbox" role="switch" aria-label="On" checked={s.on} onChange={(e) => set(s.id, { on: e.target.checked })} />
              </label>
              <label className="flex cursor-pointer items-center justify-between gap-3 py-3">
                <span>
                  <span className="block text-[17px] font-semibold tracking-[-0.01em]">Start by itself</span>
                  <span className="block text-[14px] text-ink-soft">{s.auto ? "It just begins." : "It asks you first."}</span>
                </span>
                <input type="checkbox" role="switch" checked={s.auto} onChange={(e) => set(s.id, { auto: e.target.checked })} />
              </label>
              <button type="button" onClick={() => remove(s.id)} className="press block w-full py-3 text-left text-[17px] font-semibold tracking-[-0.01em] text-bad">Remove</button>
            </div>
          </li>
        ))}
      </ul>
      {selfStarting(state.schedules).length > 0 && <AndroidSettings state={state} className="mt-9" />}
      {ideas.length > 0 && (
        <div className={cx(state.schedules.length > 0 && "mt-9")}>
          {state.schedules.length > 0 && <h3 className="poster mb-2.5 text-[24px] leading-none">Add another</h3>}
          <div className="divide-y-2 divide-line border-y-2 border-line">
            {ideas.map((i) => (
              <button key={i.title} type="button" onClick={() => add(i.set)} className="press flex w-full items-center gap-3 py-3 text-left">
                <span className="min-w-0 flex-1">
                  <span className="block text-[17px] font-semibold leading-snug tracking-[-0.01em]">{i.title}</span>
                  <span className="block text-[14px] text-ink-soft">{i.detail}</span>
                </span>
                <Plus className="size-5 shrink-0 text-ink-soft" aria-hidden />
              </button>
            ))}
          </div>
        </div>
      )}
    </Modal>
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
    <div role="status" className="fixed inset-x-0 bottom-[92px] z-30 flex justify-center px-float rail:bottom-6">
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
