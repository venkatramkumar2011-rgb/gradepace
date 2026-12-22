"use client";

import { Lean } from "./Lean";
import { ChevronDown, Play, Plus, Square, Trash2, X } from "lucide-react";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useStore } from "@/lib/store";
import { formatElapsed, formatHours, sessionsThisWeek, studiedMinutesThisWeek } from "@/lib/study";
import type { Course } from "@/lib/types";
import { AnimatedNumber, Button, Collapse, IconButton, cx, inputClass } from "./ui";

/** Current time, ticking once a second while `active`. */
function useNow(active: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const tick = () => setNow(Date.now());
    const first = window.setTimeout(tick, 0);
    const id = window.setInterval(tick, 1000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(id);
    };
  }, [active]);
  return now;
}

/** Minutes studied this week, by course id. */
export function useStudied(): Map<string, number> {
  const { state } = useStore();
  return useMemo(() => studiedMinutesThisWeek(state.sessions ?? [], new Date()), [state.sessions]);
}

type Flash = { text: string; undo?: () => void };

/** A short note after stopping ("Logged 26 min") or discarding (with Undo, shown a little longer). */
function useFlash(): [Flash | null, (flash: Flash | null) => void] {
  const [flash, setFlash] = useState<Flash | null>(null);
  useEffect(() => {
    if (!flash) return;
    const id = window.setTimeout(() => setFlash(null), flash.undo ? 6000 : 3200);
    return () => window.clearTimeout(id);
  }, [flash]);
  return [flash, setFlash];
}

const loggedMessage = (minutes: number | null) =>
  minutes === null ? "Under a minute, so it wasn't logged." : `Logged ${minutes} min.`;

/**
 * The running timer, floating above everything on every screen, so you can
 * leave the class page and still stop it.
 */
export function TimerDock({ onOpenCourse }: { onOpenCourse: (courseId: string) => void }) {
  const store = useStore();
  const timer = store.state.timer;
  const course = timer ? store.state.courses.find((c) => c.id === timer.courseId) : undefined;
  const now = useNow(Boolean(timer));
  const [flash, setFlash] = useFlash();

  if (!timer && !flash) return null;

  return (
    <div
      className="pointer-events-none fixed inset-x-0 bottom-[calc(76px+env(safe-area-inset-bottom))] z-40 flex justify-center px-4 lg:bottom-6 lg:left-24"
      aria-live="polite"
    >
      {timer && course ? (
        <div className="dock-in pointer-events-auto flex w-full max-w-sm items-center gap-3 rounded-full bg-ink py-2 pl-4 pr-2 text-paper shadow-[0_12px_32px_-12px_rgb(9_30_26/0.55)]">
          <span className="relative flex size-2.5 shrink-0" aria-hidden>
            <span className="timer-ping absolute inset-0 rounded-full bg-accent-mark" />
            <span className="relative size-2.5 rounded-full bg-accent-mark" />
          </span>
          <button
            type="button"
            onClick={() => onOpenCourse(course.id)}
            className="min-w-0 flex-1 text-left"
            aria-label={`Studying ${course.name}, open the class`}
          >
            <span className="block truncate text-[13px] leading-tight opacity-70">{course.name}</span>
            <span className="tabular block text-lg font-semibold leading-tight tracking-[-0.02em]">
              {formatElapsed(now - Date.parse(timer.startedAt))}
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              const discarded = store.cancelTimer();
              setFlash({
                text: "Timer discarded.",
                undo: discarded
                  ? () => {
                      store.restoreTimer(discarded);
                      setFlash(null);
                    }
                  : undefined,
              });
            }}
            aria-label="Discard this timer"
            title="Discard"
            className="press flex size-9 items-center justify-center rounded-full opacity-60 transition-opacity hover:opacity-100"
          >
            <X className="size-4" />
          </button>
          <button
            type="button"
            onClick={() => setFlash({ text: loggedMessage(store.stopTimer()) })}
            className="press flex h-10 items-center gap-1.5 rounded-full bg-accent px-4 text-sm font-semibold text-on-accent hover:bg-accent-strong"
          >
            <Square className="size-3.5 fill-current" />
            Stop
          </button>
        </div>
      ) : (
        flash && (
          <p className="dock-in pointer-events-auto flex items-center gap-3 rounded-full bg-ink py-1.5 pl-4 pr-1.5 text-sm font-medium text-paper shadow-[0_12px_32px_-12px_rgb(9_30_26/0.55)]">
            <span className={flash.undo ? undefined : "py-1 pr-2.5"}>{flash.text}</span>
            {flash.undo && (
              <button
                type="button"
                onClick={flash.undo}
                className="press h-9 rounded-full bg-paper/15 px-4 font-semibold hover:bg-paper/25"
              >
                Undo
              </button>
            )}
          </p>
        )
      )}
    </div>
  );
}

/** Studied vs. planned bar. */
export function StudyBar({ studied, planned, className }: { studied: number; planned: number; className?: string }) {
  const share = planned > 0 ? Math.min(1, studied / (planned * 60)) : studied > 0 ? 1 : 0;
  return (
    <span className={cx("block h-1.5 overflow-hidden rounded-full bg-track", className)}>
      <span
        className="block h-full rounded-full bg-accent-mark transition-[width] duration-500 [transition-timing-function:var(--ease-out)]"
        style={{ width: `${share * 100}%` }}
      />
    </span>
  );
}

/** Start/stop for one class, with this week's progress and the sessions behind it. */
export function StudyPanel({ course, plannedHours }: { course: Course; plannedHours: number }) {
  const store = useStore();
  const studied = useStudied().get(course.id) ?? 0;
  const running = store.state.timer?.courseId === course.id;
  const otherRunning = Boolean(store.state.timer) && !running;
  const now = useNow(running);
  const [adding, setAdding] = useState(false);
  const [showLog, setShowLog] = useState(false);
  const count = useMemo(
    () => sessionsThisWeek(store.state.sessions ?? [], new Date()).filter((x) => x.courseId === course.id).length,
    [store.state.sessions, course.id],
  );
  const addTime = adding ? (
    <AddTime courseId={course.id} onDone={() => setAdding(false)} />
  ) : (
    <button
      type="button"
      onClick={() => setAdding(true)}
      className="tap mt-3 flex items-center gap-1 text-sm font-medium text-accent-ink hover:underline"
    >
      <Plus className="size-3.5" />
      Add time by hand
    </button>
  );

  return (
    <div className="surface p-5">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h2 className="display text-[30px] leading-none"><Lean>Studying</Lean></h2>
          <p className="tabular mt-1 text-sm text-ink-soft">
            <b className="font-semibold text-ink">{formatHours(studied)}</b> of {plannedHours} {plannedHours === 1 ? "hr" : "hrs"} this week
          </p>
        </div>
        {running ? (
          <button
            type="button"
            onClick={() => store.stopTimer()}
            className="press tabular flex h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-full bg-ink px-5 text-sm font-semibold text-paper"
          >
            <Square className="size-3.5 fill-current" />
            {formatElapsed(now - Date.parse(store.state.timer!.startedAt))}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => store.startTimer(course.id)}
            className="press flex h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-full bg-accent px-5 text-sm font-semibold text-on-accent hover:bg-accent-strong"
          >
            <Play className="size-3.5 fill-current" />
            Start studying
          </button>
        )}
      </div>
      <StudyBar studied={studied} planned={plannedHours} className="mt-4" />
      {otherRunning && (
        <p className="mt-3 text-[13px] text-ink-faint">Starting here stops and logs the timer that&apos;s running.</p>
      )}

      {count === 0 ? (
        addTime
      ) : (
        <>
          {/* The log folds into one line; open it to fix or add a session. */}
          <button
            type="button"
            aria-expanded={showLog}
            onClick={() => setShowLog((v) => !v)}
            className="mt-4 flex w-full items-center justify-between border-t border-line-soft pt-3 text-left text-sm text-ink-soft hover:text-ink"
          >
            <span>
              <AnimatedNumber value={count} decimals={0} className="font-medium text-ink" /> {count === 1 ? "session" : "sessions"} this week
            </span>
            <ChevronDown className={cx("size-4 text-ink-faint transition-transform duration-200", showLog && "rotate-180")} />
          </button>
          <Collapse open={showLog}>
            <SessionList courseId={course.id} />
            {addTime}
          </Collapse>
        </>
      )}
    </div>
  );
}

const dayTime = new Intl.DateTimeFormat(undefined, { weekday: "short", hour: "numeric", minute: "2-digit" });

/** This week's sessions for one class, newest first. */
export function SessionList({ courseId }: { courseId: string }) {
  const store = useStore();
  const sessions = useMemo(
    () => sessionsThisWeek(store.state.sessions ?? [], new Date()).filter((x) => x.courseId === courseId),
    [store.state.sessions, courseId],
  );
  if (sessions.length === 0) return null;
  return (
    <ul className="mt-4 divide-y divide-line-soft border-t border-line-soft">
      {sessions.map((x) => (
        <li key={x.id} className="flex items-center justify-between gap-3 py-2 text-sm">
          <span className="text-ink-soft">{dayTime.format(new Date(x.startedAt))}</span>
          <span className="flex items-center gap-1">
            <span className="tabular font-medium">{x.minutes} min</span>
            <IconButton label="Delete this session" onClick={() => store.deleteSession(x.id)}>
              <Trash2 className="size-3.5" />
            </IconButton>
          </span>
        </li>
      ))}
    </ul>
  );
}

function AddTime({ courseId, onDone }: { courseId: string; onDone: () => void }) {
  const store = useStore();
  const [value, setValue] = useState("30");
  const minutes = Math.round(Number(value));
  const valid = Number.isFinite(minutes) && minutes >= 1 && minutes <= 480;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!valid) return;
    store.addSession(courseId, minutes);
    onDone();
  };

  return (
    <form onSubmit={submit} className="mt-3 flex flex-wrap items-center gap-2">
      <label className="flex items-center gap-2 text-sm text-ink-soft">
        <input
          autoFocus
          inputMode="numeric"
          value={value}
          onChange={(e) => setValue(e.target.value.replace(/[^\d]/g, ""))}
          onFocus={(e) => e.currentTarget.select()}
          className={cx(inputClass, "tabular max-w-20")}
          aria-label="Minutes studied"
          aria-describedby="add-time-hint"
        />
        minutes
      </label>
      <Button type="submit" size="sm" variant="primary" disabled={!valid}>
        Add
      </Button>
      <Button size="sm" variant="ghost" onClick={onDone}>
        Cancel
      </Button>
      <p id="add-time-hint" className={cx("w-full text-[13px]", valid ? "text-ink-faint" : "text-bad")}>
        {valid ? "Counts toward today." : "Enter between 1 and 480 minutes."}
      </p>
    </form>
  );
}
