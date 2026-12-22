"use client";

import { Check, Lock, Minus, Plus } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import {
  DISTRACTIONS, dueSchedule, skipKey, POMODORO_REST, POMODORO_WORK, STRICTNESS, endRule, focusedMinutes, parseFocusState,
  pomodoroPhase, pomodoroTotalMin, raysFor, remainingMs, sessionFocusMinutes, streakDays,
  type FocusSession, type FocusState,
} from "@/lib/focus";
import { play } from "@/lib/sounds";
import { newId, useStore } from "@/lib/store";
import { AnimatedDuration, AnimatedNumber, Countdown, cx } from "../ui";
import type { ScreenProps } from "./types";
import { haptic } from "@/lib/haptics";
import { screenTime } from "@/lib/appBlock";
import { AppBlocking, IphoneBlocking, useAppBlocking, useBlockSchedules } from "../AppBlocking";
import { FocusArch, archLayout } from "../scene/FocusArch";
import { useSize } from "../scene/useLive";
import { StudyRoom } from "../StudyRoom";
import { DueFocusBanner, FOCUS_KEY, ScheduleEditor, scheduledSession, useMinuteClock } from "../ScheduledFocus";

const KEY = FOCUS_KEY;
const PRESETS = [25, 45, 60, 90];

function load(): FocusState {
  return parseFocusState(typeof window === "undefined" ? null : localStorage.getItem(KEY));
}

/** A session starting now, from what's picked on screen. */
function newSession(state: FocusState, courseId: string | null): FocusSession {
  const pomodoro = state.mode === "pomodoro" ? { rounds: state.rounds, work: POMODORO_WORK, rest: POMODORO_REST } : null;
  return {
    id: newId(),
    startedAt: Date.now(),
    plannedMin: pomodoro ? pomodoroTotalMin(pomodoro) : state.minutes,
    ...(pomodoro ? { pomodoro } : {}),
    endedAt: null,
    completed: false,
    strictness: state.strictness,
    blocked: state.blocked,
    courseId,
  };
}

export function FocusScreen(p: ScreenProps) {
  const store = useStore();
  const [state, setState] = useState<FocusState>(load);
  const [courseId, setCourseId] = useState<string | null>(p.courses[0]?.id ?? null);
  const [now, setNow] = useState(() => Date.now());
  const active = state.sessions.find((s) => s.endedAt === null) ?? null;
  const [finished, setFinished] = useState<FocusSession | null>(null);

  const save = (next: FocusState) => {
    setState(next);
    localStorage.setItem(KEY, JSON.stringify(next));
  };
  const stateRef = useRef(state);

  const finish = (completed: boolean) => {
    const cur = stateRef.current;
    const run = cur.sessions.find((s) => s.endedAt === null);
    if (!run) return;
    const endedAt = completed ? run.startedAt + run.plannedMin * 60_000 : Date.now();
    const done = { ...run, endedAt, completed };
    save({ ...cur, sessions: cur.sessions.map((s) => (s.id === run.id ? done : s)) });
    const minutes = Math.round(sessionFocusMinutes(done));
    if (run.courseId && minutes >= 1) store.addSession(run.courseId, minutes, new Date(run.startedAt));
    if (completed) play("complete");
    setFinished(done);
  };
  const finishRef = useRef(finish);
  useEffect(() => {
    stateRef.current = state;
    finishRef.current = finish;
  });

  const [iphone] = useState(screenTime);
  useAppBlocking(active);
  useBlockSchedules(state);

  // Tick once a second while a session runs; finish it when time is up.
  useEffect(() => {
    if (!active) return;
    const phaseKey = (t: number) => {
      if (!active.pomodoro) return "";
      const ph = pomodoroPhase(active.pomodoro, t - active.startedAt);
      return `${ph.phase}-${ph.round}`;
    };
    let last = phaseKey(Date.now());
    const id = window.setInterval(() => {
      const t = Date.now();
      setNow(t);
      if (remainingMs(active, t) === 0) return finishRef.current(true);
      const key = phaseKey(t);
      if (key !== last) {
        last = key;
        play("phase");
        haptic("medium");
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [active]);

  const pomodoro = state.mode === "pomodoro" ? { rounds: state.rounds, work: POMODORO_WORK, rest: POMODORO_REST } : null;
  const start = () => {
    const session = newSession(state, courseId);
    setNow(session.startedAt);
    save({ ...state, sessions: [...state.sessions, session] });
  };

  // Scheduled focus: offer (or auto-start) when a repeating focus time opens.
  const clockNow = useMinuteClock(!active);
  const due = active ? null : dueSchedule(state, clockNow);
  const startScheduled = () => {
    if (!due || load().sessions.some((x) => x.endedAt === null)) return;
    setNow(Date.now());
    haptic("medium");
    save({ ...state, sessions: [...state.sessions, scheduledSession(state, due, courseId)] });
  };
  const autoRef = useRef(startScheduled);
  useEffect(() => {
    autoRef.current = startScheduled;
  });
  const autoId = due?.schedule.auto ? `${due.schedule.id}@${due.endsAt}` : null;
  useEffect(() => {
    if (autoId) autoRef.current();
  }, [autoId]);

  const today = new Date(now);
  const todayMin = focusedMinutes(state.sessions, today);
  const streak = streakDays(state.sessions, today);
  // What friends in a study room see: when my focus (or Pomodoro phase) ends.
  const ph = active?.pomodoro ? pomodoroPhase(active.pomodoro, now - active.startedAt) : null;
  const roomEndsAt = !active ? null : ph ? Math.round((now + ph.phaseLeftMs) / 10_000) * 10_000 : active.startedAt + active.plannedMin * 60_000;
  const roomPhase: "Focus" | "Break" | "" = !active ? "" : ph?.phase === "break" ? "Break" : "Focus";
  const toggleApp = (id: string) =>
    save({ ...state, blocked: state.blocked.includes(id) ? state.blocked.filter((x) => x !== id) : [...state.blocked, id] });

  // The arch in the plan: as many rays as there are minutes to come.
  const [frame, setFrame] = useState<HTMLElement | null>(null);
  const archW = Math.min(useSize(frame).w, 460);
  const archH = Math.round(archW * 1.02);
  const planned = pomodoro ? pomodoro.work : state.minutes;
  const rays = raysFor(planned);
  const bump = (dir: 1 | -1) => {
    haptic("light");
    save(pomodoro ? { ...state, rounds: Math.min(8, Math.max(1, state.rounds + dir)) } : { ...state, minutes: Math.min(240, Math.max(5, state.minutes + dir * 5)) });
  };

  return (
    <div className="pt-1 sm:pt-6">
      {due && !due.schedule.auto && (
        <DueFocusBanner due={due} onStart={startScheduled}
          onSkip={() => save({ ...state, skipped: skipKey(due.schedule.id, clockNow) })} />
      )}

      <section className="grid grid-cols-[minmax(0,1fr)] items-center gap-x-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
        <div className="rise lg:self-end">
          <h1 className="poster text-[84px] leading-[0.86] sm:text-[132px]">Lock in</h1>
          <p className="mt-2.5 text-[18px] font-semibold leading-tight tracking-[-0.01em] sm:text-[21px]">
            {todayMin > 0 ? <><AnimatedNumber value={todayMin} decimals={0} /> min today</> : "Nothing yet today"}
            {streak > 0 && <>, <AnimatedNumber value={streak} decimals={0} /> {streak === 1 ? "day" : "days"} in a row</>}
          </p>
        </div>

        <div ref={setFrame} className="rise mt-1.5 lg:row-span-2 lg:mt-0" style={{ "--i": 1 } as CSSProperties}>
          <div className="relative mx-auto" style={{ width: archW || undefined, height: archH || undefined }}>
            {archW > 0 && (
              <FocusArch id="focus-plan" w={archW} h={archH} rays={rays.count} lit={1} bloom={0.62}>
                <p className="poster leading-[0.8]" style={{ fontSize: archW * 0.29 }} aria-live="polite">
                  <AnimatedNumber value={pomodoro ? state.rounds : state.minutes} decimals={0} />
                </p>
                <p className="text-[16px] font-semibold sm:text-[18px]" style={{ marginTop: archW * -0.035 }}>{pomodoro ? (state.rounds === 1 ? "round" : "rounds") : "minutes"}</p>
              </FocusArch>
            )}
            {([-1, 1] as const).map((dir) => (
              <button key={dir} type="button" onClick={() => bump(dir)}
                aria-label={pomodoro ? `One round ${dir < 0 ? "less" : "more"}` : `5 minutes ${dir < 0 ? "less" : "more"}`}
                className={cx("press absolute bottom-[8%] grid size-13 place-items-center rounded-full bg-card text-ink shadow-[0_6px_18px_-6px_rgb(10_20_90/0.5)] hover:bg-line-soft", dir < 0 ? "left-[17%]" : "right-[17%]")}>
                {dir < 0 ? <Minus className="size-5" /> : <Plus className="size-5" />}
              </button>
            ))}
          </div>
          <p className="mt-1 text-center text-[14px] text-ink-soft">
            {pomodoro
              ? <>{POMODORO_WORK} min on, {POMODORO_REST} min off. About <AnimatedDuration minutes={pomodoroTotalMin(pomodoro)} className="font-semibold text-ink" /> in all.</>
              : <>Every ray is {rays.each}. They light up as you go.</>}
          </p>
        </div>

        <div className="rise mt-4 max-w-md lg:mt-6 lg:self-start" style={{ "--i": 2 } as CSSProperties}>
          <div className="seg relative flex w-full rounded-full p-1" role="tablist" aria-label="Focus style"
            style={{ "--i": state.mode === "block" ? 0 : 1, "--n": 2 } as CSSProperties}>
            <span aria-hidden className="seg-pill" />
            {(["block", "pomodoro"] as const).map((m) => (
              <button key={m} type="button" role="tab" aria-selected={state.mode === m} onClick={() => save({ ...state, mode: m })}
                className={cx("relative z-10 h-9 rounded-full text-[14px] font-medium transition-colors",
                  state.mode === m ? "text-ink" : "text-ink-soft hover:text-ink")}>
                {m === "block" ? "One block" : "Pomodoro"}
              </button>
            ))}
          </div>
          {!pomodoro && (
            <div className="mt-3 grid grid-cols-4 gap-2">
              {PRESETS.map((m) => (
                <button key={m} type="button" onClick={() => save({ ...state, minutes: m })} aria-pressed={state.minutes === m} aria-label={`${m} minutes`}
                  className={cx("press poster h-12 rounded-full text-[24px] transition-colors",
                    state.minutes === m ? "bg-ink text-paper" : "bg-card text-ink-soft hover:text-ink")}>
                  {m}
                </button>
              ))}
            </div>
          )}
          {p.courses.length > 0 && (
            <label className="mt-5 block">
              <span className="text-[15px] font-semibold">Studying for</span>
              <select value={courseId ?? ""} onChange={(e) => setCourseId(e.target.value || null)}
                className="mt-1.5 h-12 w-full rounded-2xl bg-card px-4 text-[16px] text-ink ring-1 ring-line">
                {p.courses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                <option value="">Nothing in particular</option>
              </select>
              <span className="mt-1.5 block text-[13px] text-ink-faint">Your time gets logged as studying for this class.</span>
            </label>
          )}
        </div>
      </section>

      <div className="mt-10 grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-2">
        {/* How strict */}
        <section className="rise glass-panel p-5 sm:p-6" style={{ "--i": 2 } as CSSProperties}>
          <h2 className="poster text-[32px] leading-none">How strict</h2>
          <div role="radiogroup" aria-label="Strictness" className="mt-3 grid gap-2">
            {STRICTNESS.map((s, i) => {
              const on = state.strictness === s.value;
              return (
                <button key={s.value} type="button" role="radio" aria-checked={on}
                  onClick={() => save({ ...state, strictness: s.value })}
                  className={cx("press strict-card relative w-full rounded-2xl p-4 text-left", on && "is-on")}>
                  <span className="flex items-center gap-3">
                    <StrictMeter level={i} on={on} />
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold text-ink">{s.label}</span>
                      <span className="block text-sm text-ink-soft">{s.line}</span>
                    </span>
                    <span className={cx("grid size-6 place-items-center rounded-full transition-all duration-300", on ? "scale-100 bg-ink text-paper" : "scale-75 opacity-0")}>
                      <Check className="size-3.5" strokeWidth={3} />
                    </span>
                  </span>
                  <span className="disclosure mt-0" data-open={on}>
                    <span className="block overflow-hidden">
                      <span className="block pt-2 text-[13px] leading-relaxed text-ink-faint">{s.detail}</span>
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* What to block */}
        <section className="rise glass-panel p-5 sm:p-6" style={{ "--i": 3 } as CSSProperties}>
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="poster text-[32px] leading-none">What to block</h2>
            {!iphone && <span className="text-sm text-ink-faint"><AnimatedNumber value={state.blocked.length} decimals={0} /> selected</span>}
          </div>
          {iphone ? <IphoneBlocking blocker={iphone} state={state} /> : (
          <>
          <div className="mt-3 flex flex-wrap gap-2">
            {DISTRACTIONS.map((a) => {
              const on = state.blocked.includes(a.id);
              return (
                <button key={a.id} type="button" aria-pressed={on} onClick={() => toggleApp(a.id)}
                  className={cx("press inline-flex h-10 items-center gap-2 rounded-full pl-3 pr-4 text-sm font-medium ring-1 transition-[background-color,color,box-shadow] duration-200",
                    on ? "bg-ink text-paper ring-ink" : "bg-card text-ink-soft ring-line hover:text-ink")}>
                  <span className={cx("grid size-5 place-items-center rounded-full transition-colors", on ? "bg-accent text-on-accent" : "bg-line-soft")}>
                    {on ? <Lock className="size-3" strokeWidth={2.5} /> : <Plus className="size-3" />}
                  </span>
                  {a.label}
                </button>
              );
            })}
          </div>
          <AppBlocking blocked={state.blocked} onToggle={toggleApp} />
          </>
          )}
        </section>

        <ScheduleEditor state={state} save={save} now={clockNow} />

        <StudyRoom endsAt={roomEndsAt} phase={roomPhase} />
      </div>

      <div className="start-dock pointer-events-none sticky z-10 -mx-4 mt-4 px-4 pb-3 pt-10 sm:-mx-6 sm:px-6 lg:pb-6">
        <button type="button" onClick={start}
          className="press sun-button pointer-events-auto mx-auto flex h-16 w-full max-w-md items-center justify-center gap-2.5 rounded-full text-[19px] font-semibold">
          {pomodoro ? (
            <>Start <AnimatedNumber value={state.rounds} decimals={0} /> {state.rounds === 1 ? "round" : "rounds"}</>
          ) : (
            <>Start <AnimatedNumber value={state.minutes} decimals={0} /> min focus</>
          )}
        </button>
      </div>

      {(active || finished) &&
        createPortal(
          <FocusOverlay
            session={active ?? finished!}
            now={now}
            done={!active}
            courseName={p.courses.find((c) => c.id === (active ?? finished)!.courseId)?.name}
            showBlocked={!iphone}
            onEnd={() => finish(false)}
            onClose={() => setFinished(null)}
          />,
          document.body,
        )}
    </div>
  );
}

function StrictMeter({ level, on }: { level: number; on: boolean }) {
  return (
    <span aria-hidden className="flex h-7 items-end gap-[3px]">
      {[0, 1, 2].map((b) => (
        <span key={b}
          className={cx("w-[5px] rounded-full transition-colors duration-300", b <= level ? (on ? "bg-accent-mark" : "bg-ink-faint/60") : "bg-line")}
          style={{ height: `${10 + b * 7}px` }} />
      ))}
    </span>
  );
}

function FocusOverlay({ session, now, done, courseName, showBlocked, onEnd, onClose }: {
  session: FocusSession;
  now: number;
  done: boolean;
  courseName?: string;
  /** iPhone never says which apps were picked, so there's no list to show. */
  showBlocked: boolean;
  onEnd: () => void;
  onClose: () => void;
}) {
  const total = session.plannedMin * 60_000;
  const phase = session.pomodoro && !done ? pomodoroPhase(session.pomodoro, now - session.startedAt) : null;
  const left = done ? Math.max(0, total - ((session.endedAt ?? now) - session.startedAt))
    : phase ? phase.phaseLeftMs : remainingMs(session, now);
  const progress = phase ? 1 - phase.phaseLeftMs / phase.phaseTotalMs : 1 - left / total;
  const rule = endRule(session.strictness);
  const label = STRICTNESS.find((s) => s.value === session.strictness)!.label;
  const minutes = session.endedAt ? Math.round(sessionFocusMinutes(session)) : 0;
  // Each stretch of focus or break gets its own sun; the flowers climb over the whole session.
  const span = raysFor(phase ? phase.phaseTotalMs / 60_000 : session.plannedMin);
  const whole = Math.min(1, ((done ? (session.endedAt ?? now) : now) - session.startedAt) / total);
  const [win, setWin] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    // Large text zooms the page, so measure in the page's own pixels.
    const zoom = () => parseFloat(getComputedStyle(document.body).zoom) || 1;
    const read = () => setWin({ w: window.innerWidth / zoom(), h: window.innerHeight / zoom() });
    read();
    window.addEventListener("resize", read);
    return () => window.removeEventListener("resize", read);
  }, []);
  const chips = !done && showBlocked && session.blocked.length > 0;
  const h = Math.round(Math.max(230, Math.min(620, win.h - (chips ? 262 : 214) - (rule.kind === "locked" ? 34 : 0))));
  const w = Math.round(Math.min(win.w - 12, 480, h / 1.02));
  const { sun } = archLayout(w, h);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  return (
    <div className="focus-overlay fixed inset-0 z-[60] flex flex-col items-center justify-center overflow-y-auto overflow-x-hidden px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-[max(1rem,env(safe-area-inset-top))]" role="dialog" aria-modal="true" aria-label="Focus session">
      <div className="flex w-full max-w-md flex-col items-center text-center">
        <p className="max-w-full truncate text-[17px] font-semibold tracking-[-0.01em]">
          {done ? (session.completed ? "You did it" : "Session ended")
            : phase ? (phase.phase === "break" ? "Break time" : `Round ${phase.round} of ${session.pomodoro!.rounds}${courseName ? `, ${courseName}` : ""}`)
            : courseName ?? "Focus"}
        </p>
        <p className="text-[14px] text-ink-soft">
          {done ? (session.completed ? "Every ray is lit." : "What you did still counts.")
            : phase?.phase === "break" ? `Stretch, drink water, no scrolling. ${phase.round} of ${session.pomodoro!.rounds} done.`
            : `${label} focus, every ray is ${span.each}`}
        </p>

        <div className="-mx-4 mt-3">
          {win.w > 0 && (
            <FocusArch id={`focus-${session.id}`} w={w} h={h} rays={span.count} lit={done ? (session.completed ? 1 : whole) : progress} bloom={done && session.completed ? 1 : whole}>
              {done ? (
                <>
                  <p className="poster leading-[0.8]" style={{ fontSize: sun.r * 1.05 }}><AnimatedNumber value={minutes} decimals={0} prefix="+" /></p>
                  <p className="text-[16px] font-semibold" style={{ marginTop: sun.r * -0.12 }}>{minutes === 1 ? "minute" : "minutes"}</p>
                </>
              ) : (
                <p className="poster leading-[0.8] tabular-nums" style={{ fontSize: sun.r * (left >= 6_000_000 ? 0.66 : 0.8) }} aria-live="off">
                  <Countdown ms={left} />
                </p>
              )}
            </FocusArch>
          )}
        </div>

        {chips && (
          <div className="mt-4 flex max-h-[34px] flex-wrap justify-center gap-1.5 overflow-hidden">
            {session.blocked.map((id) => (
              <span key={id} className="inline-flex h-[30px] items-center gap-1.5 rounded-full bg-card px-3 text-[13px] font-medium text-ink-soft">
                <Lock className="size-3" /> {DISTRACTIONS.find((d) => d.id === id)?.label ?? id}
              </span>
            ))}
          </div>
        )}

        <div className="mt-4 w-full">
          {done ? (
            <button type="button" onClick={onClose} className="press sun-button h-14 w-full rounded-full text-[17px] font-semibold">
              Done
            </button>
          ) : rule.kind === "tap" ? (
            <button type="button" onClick={onEnd} className="press h-14 w-full rounded-full bg-card text-[17px] font-semibold text-ink">
              End session
            </button>
          ) : rule.kind === "hold" ? (
            <HoldButton ms={rule.ms} onDone={onEnd} label="Hold to end early" />
          ) : (
            <div>
              <p className="mb-2.5 text-[14px] text-ink-soft">Locked until the timer ends.</p>
              <HoldButton ms={rule.emergencyHoldMs} onDone={onEnd} label="Emergency unlock (hold 10s)" quiet />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/** Press and hold to confirm: a fill sweeps across slowly; letting go snaps it back fast. */
function HoldButton({ ms, onDone, label, quiet }: { ms: number; onDone: () => void; label: string; quiet?: boolean }) {
  const timer = useRef<number | null>(null);
  const [holding, setHolding] = useState(false);
  const stop = () => {
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = null;
    setHolding(false);
  };
  const start = () => {
    if (timer.current) return;
    setHolding(true);
    timer.current = window.setTimeout(() => {
      stop();
      haptic("medium");
      onDone();
    }, ms);
  };
  return (
    <button
      type="button"
      onPointerDown={(e) => {
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // Fine without capture.
        }
        start();
      }}
      // Holding Space or Enter works the same way.
      onKeyDown={(e) => {
        if (e.key !== " " && e.key !== "Enter") return;
        e.preventDefault();
        if (!e.repeat) start();
      }}
      onKeyUp={stop}
      onBlur={stop}
      onPointerUp={stop}
      onPointerCancel={stop}
      onContextMenu={(e) => e.preventDefault()}
      className={cx(
        "press hold-button relative h-14 w-full select-none overflow-hidden rounded-full text-[17px] font-semibold",
        quiet ? "bg-card/60 text-ink-soft" : "bg-card text-ink",
      )}
      style={{ "--hold": `${ms}ms` } as CSSProperties}
      data-holding={holding}
    >
      <span aria-hidden className="hold-fill absolute inset-0 bg-accent" />
      <span className="relative">{label}</span>
    </button>
  );
}
