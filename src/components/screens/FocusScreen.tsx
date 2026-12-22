"use client";

import { Lean } from "../Lean";
import { Check, Flame, Lock, Minus, Plus, ShieldCheck, Timer } from "lucide-react";
import dynamic from "next/dynamic";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import {
  DISTRACTIONS, dueSchedule, skipKey, POMODORO_REST, POMODORO_WORK, STRICTNESS, endRule, focusedMinutes, parseFocusState,
  pomodoroPhase, pomodoroTotalMin, remainingMs, sessionFocusMinutes, streakDays,
  type FocusSession, type FocusState,
} from "@/lib/focus";
import { formatMinutes } from "@/lib/insights";
import { play } from "@/lib/sounds";
import { newId, useStore } from "@/lib/store";
import { AnimatedDuration, AnimatedNumber, Countdown, cx } from "../ui";
import type { ScreenProps } from "./types";
import { haptic } from "@/lib/haptics";
import { screenTime } from "@/lib/appBlock";
import { AppBlocking, IphoneBlocking, useAppBlocking, useBlockSchedules } from "../AppBlocking";
import { StudyRoom } from "../StudyRoom";
import { DueFocusBanner, FOCUS_KEY, ScheduleEditor, scheduledSession, useMinuteClock } from "../ScheduledFocus";

// WebGL sun rays behind a running session; loaded only when a session starts.
const LightRays = dynamic(() => import("../bits/LightRays"), { ssr: false });

const KEY = FOCUS_KEY;
const PRESETS = [25, 45, 60, 90];

function load(): FocusState {
  return parseFocusState(typeof window === "undefined" ? null : localStorage.getItem(KEY));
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
    const session: FocusSession = {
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
    setNow(Date.now());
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

  return (
    <div className="pt-4 sm:pt-10">
      <section className="rise relative">
        <h1 className="display text-[52px] leading-[0.98] sm:text-[88px]"><Lean>
          Lock <span className="display-em text-accent-mark">in.</span>
        </Lean></h1>
        <p className="mt-3 max-w-md text-[17px] leading-snug text-ink-soft">
          Pick how long, how strict, and what to block. Your phone stays quiet until you&apos;re done.
        </p>
        <div className="mt-5 flex flex-wrap gap-2 text-sm">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-card px-3 py-1.5 ring-1 ring-line">
            <Timer className="size-4 text-ink-faint" /> <AnimatedNumber value={todayMin} decimals={0} className="font-semibold" /> min today
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-card px-3 py-1.5 ring-1 ring-line">
            <Flame className={cx("size-4", streak ? "text-accent-mark" : "text-ink-faint")} />
            <AnimatedNumber value={streak} decimals={0} className="font-semibold" /> day streak
          </span>
        </div>
      </section>

      {due && !due.schedule.auto && (
        <DueFocusBanner due={due} onStart={startScheduled}
          onSkip={() => save({ ...state, skipped: skipKey(due.schedule.id, clockNow) })} />
      )}

      <div className="mt-8 grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        {/* How long */}
        <section className="rise glass-panel p-5 sm:p-6" style={{ "--i": 1 } as CSSProperties}>
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-medium text-ink-soft">How long</h2>
            <div className="seg relative flex w-[13.5rem] rounded-full p-1" role="tablist" aria-label="Focus style"
              style={{ "--i": state.mode === "block" ? 0 : 1, "--n": 2 } as CSSProperties}>
              <span aria-hidden className="seg-pill" />
              {(["block", "pomodoro"] as const).map((m) => (
                <button key={m} type="button" role="tab" aria-selected={state.mode === m} onClick={() => save({ ...state, mode: m })}
                  className={cx("relative z-10 h-8 rounded-full text-[13px] font-medium transition-colors",
                    state.mode === m ? "text-ink" : "text-ink-faint hover:text-ink")}>
                  {m === "block" ? "One block" : "Pomodoro"}
                </button>
              ))}
            </div>
          </div>
          {state.mode === "pomodoro" ? (
            <>
              <div className="mt-2 flex items-center justify-between gap-3">
                <button type="button" aria-label="One round less" className="press tap grid size-11 place-items-center rounded-full ring-1 ring-line hover:bg-line-soft"
                  onClick={() => save({ ...state, rounds: Math.max(1, state.rounds - 1) })}>
                  <Minus className="size-4" />
                </button>
                <p className="display text-center text-[72px] leading-none tabular-nums" aria-live="polite"><Lean>
                  <AnimatedNumber value={state.rounds} decimals={0} />
                  <span className="ml-1 font-sans text-lg font-medium text-ink-faint">{state.rounds === 1 ? "round" : "rounds"}</span>
                </Lean></p>
                <button type="button" aria-label="One round more" className="press tap grid size-11 place-items-center rounded-full ring-1 ring-line hover:bg-line-soft"
                  onClick={() => save({ ...state, rounds: Math.min(8, state.rounds + 1) })}>
                  <Plus className="size-4" />
                </button>
              </div>
              <p className="mt-4 text-center text-sm text-ink-soft">
                {POMODORO_WORK} min focus, {POMODORO_REST} min break, repeat. About{" "}
                <AnimatedDuration minutes={pomodoroTotalMin({ rounds: state.rounds, work: POMODORO_WORK, rest: POMODORO_REST })} className="font-medium text-ink" /> in all.
              </p>
            </>
          ) : (
          <>
          <div className="mt-2 flex items-center justify-between gap-3">
            <button type="button" aria-label="5 minutes less" className="press tap grid size-11 place-items-center rounded-full ring-1 ring-line hover:bg-line-soft"
              onClick={() => save({ ...state, minutes: Math.max(5, state.minutes - 5) })}>
              <Minus className="size-4" />
            </button>
            <p className="display text-center text-[72px] leading-none tabular-nums" aria-live="polite"><Lean>
              <AnimatedNumber value={state.minutes} decimals={0} />
              <span className="ml-1 font-sans text-lg font-medium text-ink-faint">min</span>
            </Lean></p>
            <button type="button" aria-label="5 minutes more" className="press tap grid size-11 place-items-center rounded-full ring-1 ring-line hover:bg-line-soft"
              onClick={() => save({ ...state, minutes: Math.min(240, state.minutes + 5) })}>
              <Plus className="size-4" />
            </button>
          </div>
          <div className="mt-4 grid grid-cols-4 gap-2">
            {PRESETS.map((m) => (
              <button key={m} type="button" onClick={() => save({ ...state, minutes: m })}
                className={cx("press h-10 rounded-full text-sm font-medium transition-colors",
                  state.minutes === m ? "bg-ink text-paper" : "bg-line-soft/70 text-ink-soft hover:text-ink")}>
                {m}
              </button>
            ))}
          </div>
          </>
          )}
          {p.courses.length > 0 && (
            <label className="mt-5 block">
              <span className="text-sm font-medium text-ink-soft">Studying for</span>
              <select value={courseId ?? ""} onChange={(e) => setCourseId(e.target.value || null)}
                className="mt-1.5 h-11 w-full rounded-xl bg-field px-3 text-[15px] text-ink ring-1 ring-line">
                {p.courses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                <option value="">Nothing in particular</option>
              </select>
              <span className="mt-1 block text-xs text-ink-faint">Finished time is logged as study time for this class.</span>
            </label>
          )}
        </section>

        {/* How strict */}
        <section className="rise glass-panel p-5 sm:p-6" style={{ "--i": 2 } as CSSProperties}>
          <h2 className="text-sm font-medium text-ink-soft">How strict</h2>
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
        <section className="rise glass-panel p-5 sm:p-6 lg:col-span-2" style={{ "--i": 3 } as CSSProperties}>
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="text-sm font-medium text-ink-soft">Block during focus</h2>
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
          className="press start-button pointer-events-auto mx-auto flex h-16 w-full max-w-md items-center justify-center gap-2.5 rounded-full text-lg font-semibold">
          <ShieldCheck className="size-5" />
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
  const R = 46;
  const C = 2 * Math.PI * R;
  const [rays] = useState(
    () => getComputedStyle(document.documentElement).getPropertyValue("--rays").trim() || "#f6c19f",
  );

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  return (
    <div className="focus-overlay fixed inset-0 z-[60] flex flex-col items-center justify-center overflow-hidden px-6" role="dialog" aria-modal="true" aria-label="Focus session">
      <div className="absolute inset-0 opacity-90">
        <LightRays raysOrigin="top-center" raysColor={rays} raysSpeed={0.6} lightSpread={0.9} rayLength={2.4} glow={0.5} haze={0.3} intro />
      </div>
      <div className="focus-sun" aria-hidden />

      <div className="relative flex w-full max-w-sm flex-col items-center text-center">
        <p className="text-sm font-medium text-white/70">
          {done ? (session.completed ? "Session complete" : "Session ended")
            : phase ? (phase.phase === "break"
              ? `Break · round ${phase.round} of ${session.pomodoro!.rounds} done`
              : `Round ${phase.round} of ${session.pomodoro!.rounds}${courseName ? ` · ${courseName}` : ""}`)
            : `${label} focus${courseName ? ` · ${courseName}` : ""}`}
        </p>

        <div className="relative mt-6 aspect-square w-[min(78vw,340px)]">
          <svg viewBox="0 0 100 100" className="absolute inset-0 -rotate-90">
            <defs>
              <linearGradient id="focus-ring" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="var(--sun-1)" />
                <stop offset="55%" stopColor="var(--sun-3)" />
                <stop offset="100%" stopColor="var(--sun-4)" />
              </linearGradient>
            </defs>
            <circle cx="50" cy="50" r={R} fill="none" stroke="rgb(255 255 255 / 0.1)" strokeWidth="3" />
            <circle cx="50" cy="50" r={R} fill="none" stroke="url(#focus-ring)" strokeWidth="3" strokeLinecap="round"
              strokeDasharray={C} strokeDashoffset={C * (1 - progress)}
              className="transition-[stroke-dashoffset] duration-1000 ease-linear" />
          </svg>
          <div className="absolute inset-0 grid place-items-center">
            {done ? (
              <div>
                <p className="display text-[84px] leading-none text-white tabular-nums"><Lean><AnimatedNumber value={minutes} decimals={0} prefix="+" /></Lean></p>
                <p className="mt-1 text-white/70">{minutes === 1 ? "minute" : "minutes"} focused</p>
              </div>
            ) : (
              <div>
                <p className="display text-[76px] leading-none text-white tabular-nums" aria-live="off"><Lean>
                  <Countdown ms={left} />
                </Lean></p>
                {phase && (
                  <p className="mt-2 text-sm text-white/70">
                    {phase.phase === "break" ? "Stretch, drink water, no scrolling" : `${formatMinutes(session.pomodoro!.work)} of focus`}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>

        {!done && showBlocked && session.blocked.length > 0 && (
          <div className="mt-8 flex flex-wrap justify-center gap-1.5">
            {session.blocked.map((id) => (
              <span key={id} className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-xs text-white/75 ring-1 ring-white/15 backdrop-blur">
                <Lock className="size-3" /> {DISTRACTIONS.find((d) => d.id === id)?.label ?? id}
              </span>
            ))}
          </div>
        )}

        <div className="mt-10 w-full">
          {done ? (
            <button type="button" onClick={onClose} className="press h-14 w-full rounded-full bg-white text-base font-semibold text-[var(--focus-bg)]">
              Done
            </button>
          ) : rule.kind === "tap" ? (
            <button type="button" onClick={onEnd} className="press h-14 w-full rounded-full bg-white/12 text-base font-semibold text-white ring-1 ring-white/20 backdrop-blur">
              End session
            </button>
          ) : rule.kind === "hold" ? (
            <HoldButton ms={rule.ms} onDone={onEnd} label="Hold to end early" />
          ) : (
            <div>
              <p className="mb-3 text-sm text-white/70">Locked until the timer ends.</p>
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
        "press hold-button relative h-14 w-full select-none overflow-hidden rounded-full text-base font-semibold ring-1 backdrop-blur",
        quiet ? "bg-white/5 text-white/70 ring-white/15" : "bg-white/12 text-white ring-white/20",
      )}
      style={{ "--hold": `${ms}ms` } as CSSProperties}
      data-holding={holding}
    >
      <span aria-hidden className="hold-fill absolute inset-0 bg-white/25" />
      <span className="relative">{label}</span>
    </button>
  );
}
