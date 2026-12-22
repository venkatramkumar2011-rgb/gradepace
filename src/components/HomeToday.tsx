"use client";

import { AlertCircle, AlertTriangle, ArrowUpRight, GraduationCap, PenLine, Play, Square } from "lucide-react";
import { useEffect, useState, type CSSProperties } from "react";
import { dueAcrossCourses, pastDue, todaysBlocks, weekRecap } from "@/lib/insights";
import { checkMinimum, cumulativeGpa, currentClasses, gpaOf } from "@/lib/school";
import { play } from "@/lib/sounds";
import { useStore } from "@/lib/store";
import { studiedMinutesThisWeek } from "@/lib/study";
import { Confetti } from "./Confetti";
import type { ScreenProps } from "./screens/types";
import { AnimatedDuration, AnimatedNumber, cx } from "./ui";
import { haptic } from "@/lib/haptics";

/** Work whose due date passed with no grade logged: the first thing on Home when there is any. */
export function PastDue(p: ScreenProps) {
  const { now } = useStore();
  const items = pastDue(p.courses, now);
  if (items.length === 0) return null;
  const shown = items.slice(0, 4);
  return (
    <section className="rise late-card mt-6 px-5 py-4" style={{ "--i": 1 } as CSSProperties} aria-labelledby="past-due">
      <h2 id="past-due" className="flex items-center gap-2 text-[15px] font-semibold text-bad">
        <AlertCircle className="size-4" />
        Past due <AnimatedNumber value={items.length} decimals={0} className="text-bad/70" />
      </h2>
      <p className="mt-0.5 text-[13px] text-ink-soft">No grade yet. Turn it in, or log the grade if it&apos;s back.</p>
      <ul className="arrive mt-2 divide-y divide-line-soft">
        {shown.map((u) => {
          const late = -(u.daysUntil as number);
          return (
            <li key={u.assignment.id} className="flex items-center gap-3 py-2.5">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-medium">{u.assignment.title}</span>
                <span className="block truncate text-xs text-ink-faint">
                  {u.courseName} · {late === 1 ? "1 day late" : `${late} days late`} · {u.weight.toFixed(1)}% of grade
                </span>
              </span>
              {!u.assignment.externalId && (
                <button
                  type="button"
                  onClick={() => p.openModal({ kind: "assignment", courseId: u.courseId, assignment: u.assignment, grading: true })}
                  className="press inline-flex shrink-0 items-center gap-1.5 rounded-full bg-card px-3 py-1.5 text-xs font-semibold text-ink ring-1 ring-line hover:bg-line-soft"
                >
                  <PenLine className="size-3.5" /> Grade
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {items.length > shown.length && (
        <p className="pt-1 text-xs text-ink-faint">and {items.length - shown.length} more in your classes</p>
      )}
    </section>
  );
}

/** Today, in order: what's due first, then how long to study each class. */
export function TodayPlan(p: ScreenProps) {
  const store = useStore();
  const { now } = store;
  const timer = store.state.timer;
  const studied = studiedMinutesThisWeek(store.state.sessions ?? [], now);
  const due = dueAcrossCourses(p.courses, now, 1).filter((u) => (u.daysUntil as number) >= 0);
  const blocks = todaysBlocks(p.plan.allocations, studied, now);
  const total = blocks.reduce((s, b) => s + b.minutes, 0);
  const weekday = now.toLocaleDateString(undefined, { weekday: "long" });

  const [first, ...later] = blocks;
  const running = first && timer?.courseId === first.courseId;

  return (
    <section className="rise mt-2" style={{ "--i": 1 } as CSSProperties} aria-label={`Today, ${weekday}`}>
      {first ? (
        <button
          type="button"
          onClick={() => (running ? store.stopTimer() : store.startTimer(first.courseId))}
          className={cx(
            "press flex h-[66px] w-full items-center justify-between gap-4 rounded-full px-7 text-left text-[19px] font-bold tracking-[-0.02em]",
            running ? "bg-ink text-paper" : "sun-button",
          )}
        >
          <span className="flex min-w-0 items-center gap-3">
            {running ? <Square className="size-4 shrink-0 fill-current" /> : <Play className="size-[18px] shrink-0 fill-current" />}
            <span className="truncate">{running ? "Stop" : "Start"} {first.courseName}</span>
          </span>
          <AnimatedDuration minutes={first.minutes} className="shrink-0" />
        </button>
      ) : due.length === 0 ? (
        <p className="text-[17px] text-ink-soft">Nothing due and no study left for today. Enjoy the afternoon.</p>
      ) : null}

      <ol className="arrive mt-3 divide-y-2 divide-line">
        {due.map((u) => (
          <li key={u.assignment.id}>
            <button
              type="button"
              onClick={() => p.navigate({ screen: "course", courseId: u.courseId })}
              className="flex w-full items-center justify-between gap-4 py-3.5 text-left"
            >
              <span className="min-w-0">
                <span className="block truncate text-[17px] font-semibold tracking-[-0.01em]">{u.assignment.title}</span>
                <span className="block truncate text-[14px] text-ink-soft">{u.courseName}</span>
              </span>
              <span className={cx("shrink-0 text-[15px] font-semibold", u.daysUntil === 0 ? "text-bloom" : "text-ink-soft")}>
                {u.daysUntil === 0 ? "Due today" : "Due tomorrow"}
              </span>
            </button>
          </li>
        ))}
        {later.map((b) => {
          const on = timer?.courseId === b.courseId;
          return (
            <li key={b.courseId} className="flex items-center gap-4 py-2.5">
              <span className="min-w-0 flex-1 truncate text-[17px] font-semibold tracking-[-0.01em]">
                {b.courseName}
              </span>
              <AnimatedDuration minutes={b.minutes} className="shrink-0 text-[15px] text-ink-soft" />
              <button
                type="button"
                aria-label={on ? `Stop timer for ${b.courseName}` : `Start studying ${b.courseName}`}
                onClick={() => (on ? store.stopTimer() : store.startTimer(b.courseId))}
                className={cx(
                  "press flex size-10 shrink-0 items-center justify-center rounded-full",
                  on ? "bg-ink text-paper" : "bg-accent text-on-accent hover:bg-accent-strong",
                )}
              >
                {on ? <Square className="size-3 fill-current" /> : <Play className="size-3.5 fill-current" />}
              </button>
            </li>
          );
        })}
      </ol>
      {later.length > 0 && (
        <p className="mt-2 text-[13px] text-ink-faint">
          About <AnimatedDuration minutes={total} /> of studying today, your share of this week&apos;s hours left.
        </p>
      )}
    </section>
  );
}

/** A quiet shortcut to the final exam calculator. */
export function FinalsShortcut({ onOpen }: { onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="press rise group mt-3 flex w-full items-center gap-4 surface px-5 py-4 text-left"
      style={{ "--i": 1 } as CSSProperties}
    >
      <span className="grid size-11 shrink-0 place-items-center rounded-full bg-line-soft text-ink">
        <GraduationCap className="size-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold text-ink">What do I need on the final?</span>
        <span className="block text-sm text-ink-soft">The score for an A, B or C in any class.</span>
      </span>
      <ArrowUpRight className="size-5 shrink-0 text-ink-faint transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
    </button>
  );
}

const CELEBRATED = "gradepace-week-cleared";

/** Every piece of work due this week is in: say so, and celebrate once a week. */
export function WeekCleared(p: ScreenProps) {
  const store = useStore();
  const recap = weekRecap(p.courses, store.state.sessions ?? [], store.now);
  if (!recap.allDone) return null;
  // Keyed by week, so it remounts (and can burst) the moment a week is cleared.
  return <Cleared key={recap.weekKey} weekKey={recap.weekKey} count={recap.dueThisWeek} />;
}

function Cleared({ weekKey, count }: { weekKey: string; count: number }) {
  const [burst] = useState(() => typeof window !== "undefined" && localStorage.getItem(CELEBRATED) !== weekKey);
  useEffect(() => {
    if (!burst) return;
    localStorage.setItem(CELEBRATED, weekKey);
    play("celebrate");
    haptic("success");
  }, [burst, weekKey]);
  return (
    <section className="rise cleared-card mt-6 px-5 py-4" aria-live="polite">
      {burst && <Confetti />}
      <h2 className="display text-[28px] leading-none">Week <span className="display-em text-accent-ink">cleared.</span></h2>
      <p className="mt-1.5 text-[15px] text-ink-soft">
        {count === 1 ? "The one thing due this week is done." : `All ${count} things due this week are done.`} That&apos;s the whole list.
      </p>
    </section>
  );
}

/** GPA on Home: unweighted big, weighted under it, and a flag when a GPA minimum is close. Opens the GPA sheet. */
export function GpaTile({ onOpen, fallback }: { onOpen: () => void; fallback: number | null }) {
  const { state } = useStore();
  const settings = state.settings ?? {};
  const current = currentClasses(state.courses);
  const term = gpaOf(current, settings);
  const total = state.terms?.length ? cumulativeGpa(state.terms, current, settings) : null;
  const check = checkMinimum(total ?? term, settings);
  const weighted = term && Math.abs(term.weighted - term.unweighted) > 0.005 ? term.weighted : null;
  return (
    <button type="button" onClick={onOpen} aria-label="Open GPA details"
      className="press flex flex-col items-start surface px-4 py-4 text-left sm:px-5">
      <span className="text-[13px] text-ink-soft">GPA</span>
      <AnimatedNumber value={term?.unweighted ?? fallback} decimals={2} className="pv mt-1 block poster text-[42px] leading-none sm:text-[48px]" />
      {weighted !== null && (
        <span className="mt-1 text-xs text-ink-faint"><span className="pv"><AnimatedNumber value={weighted} decimals={2} /></span> weighted</span>
      )}
      {check && check.state !== "safe" && (
        <span className={cx("mt-1.5 inline-flex items-center gap-1 text-xs font-medium", check.state === "below" ? "text-bad" : "text-warn")}>
          <AlertTriangle className="size-3.5" aria-hidden />
          {check.state === "below" ? "Under your minimum" : "Near your minimum"}
        </span>
      )}
    </button>
  );
}
