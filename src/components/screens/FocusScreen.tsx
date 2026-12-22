"use client";

import { Check, ChevronRight, Minus, Plus } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import {
  dueSchedule, skipKey, POMODORO_REST, POMODORO_WORK, STRICTNESS, endRule, focusedMinutes, parseFocusState,
  pomodoroPhase, pomodoroTotalMin, raysFor, remainingMs, sessionFocusMinutes, streakDays,
  type FocusSession, type FocusState,
} from "@/lib/focus";
import { addDays, courseHues, dateKey, parseKey } from "@/lib/calendar";
import { todosBetween } from "@/lib/dayPlan";
import { play } from "@/lib/sounds";
import { newId, useStore } from "@/lib/store";
import type { Course } from "@/lib/types";
import { AnimatedDuration, AnimatedNumber, Countdown, Modal, cx } from "../ui";
import type { ScreenProps } from "./types";
import { haptic } from "@/lib/haptics";
import { screenTime } from "@/lib/appBlock";
import { BlockingSheet, useAppBlocking, useBlockSchedules } from "../AppBlocking";
import { FocusArch, archLayout } from "../scene/FocusArch";
import { useSize } from "../scene/useLive";
import {
  FriendsRow, FriendsSheet, InviteSheet, minutesLeft, useStudyRoom, useTick,
  type Friend, type MyFocus, type StudyRoomState,
} from "../StudyRoom";
import { DueFocusBanner, FOCUS_KEY, ScheduleSheet, scheduleLine, scheduledSession, useMinuteClock } from "../ScheduledFocus";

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

/** One that ends when a friend's does, to the second, so you both finish together. */
function joinSession(state: FocusState, m: Friend, courseId: string | null): FocusSession {
  const left = ((m.until ?? 0) - Date.now()) / 60_000;
  return newSession({ ...state, mode: "block", minutes: Math.max(1, Math.round(left * 100) / 100) }, courseId);
}

export function FocusScreen(p: ScreenProps) {
  const store = useStore();
  const [state, setState] = useState<FocusState>(load);
  // For the class with the soonest thing due, until you pick another.
  const [courseId, setCourseId] = useState<string | null>(() => {
    const at = new Date();
    const next = todosBetween(p.courses, dateKey(at), addDays(dateKey(at), 7), at).find((t) => !t.done);
    return next?.courseId ?? p.courses[0]?.id ?? null;
  });
  const [sheet, setSheet] = useState<"class" | "blocking" | "schedule" | "friends" | null>(null);
  const [together, setTogether] = useState<string[]>([]);
  const [now, setNow] = useState(() => Date.now());
  const active = state.sessions.find((s) => s.endedAt === null) ?? null;
  const [finished, setFinished] = useState<FocusSession | null>(null);

  const save = (next: FocusState) => {
    setState(next);
    localStorage.setItem(KEY, JSON.stringify(next));
  };
  const stateRef = useRef(state);
  const roomRef = useRef<{ friends: Friend[] }>({ friends: [] });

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
    // Whoever's timer was still going, or ran out along with mine.
    setTogether(roomRef.current.friends.filter((m) => m.endsAt).map((m) => m.name).slice(0, 2));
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
  const endsAt = !active ? null : ph ? Math.round((now + ph.phaseLeftMs) / 10_000) * 10_000 : active.startedAt + active.plannedMin * 60_000;
  const mine: MyFocus = {
    endsAt,
    phase: !active ? "" : ph?.phase === "break" ? "Break" : "Focus",
    startedAt: !active ? null : ph && endsAt ? endsAt - ph.phaseTotalMs : active.startedAt,
    until: active ? Math.max(endsAt ?? 0, active.startedAt + active.plannedMin * 60_000) : null,
  };
  const room = useStudyRoom(mine);
  useEffect(() => {
    roomRef.current = room;
  });
  const tick = useTick(room.friends.some((m) => m.endsAt));

  // The arch in the plan: as many rays as there are minutes to come.
  const [frame, setFrame] = useState<HTMLElement | null>(null);
  // A little in from the column, so the flowers end where everything else does.
  const archW = Math.max(0, useSize(frame).w - 24);
  const archH = Math.round(archW * 1.02);
  const planned = pomodoro ? pomodoro.work : state.minutes;
  const rays = raysFor(planned);
  const bump = (dir: 1 | -1) => {
    haptic("light");
    save(pomodoro ? { ...state, rounds: Math.min(8, Math.max(1, state.rounds + dir)) } : { ...state, minutes: Math.min(240, Math.max(5, state.minutes + dir * 5)) });
  };

  const course = p.courses.find((c) => c.id === courseId) ?? null;
  const joinable = active ? null : room.friends.find((m) => minutesLeft(m, tick) >= 2) ?? null;
  const joinFriend = (m: Friend) => {
    const session = joinSession(state, m, courseId);
    setNow(session.startedAt);
    haptic("medium");
    save({ ...state, sessions: [...state.sessions, session] });
  };

  return (
    <div className="mx-auto max-w-md pt-1 text-center sm:pt-4">
      {due && !due.schedule.auto && (
        <DueFocusBanner due={due} onStart={startScheduled}
          onSkip={() => save({ ...state, skipped: skipKey(due.schedule.id, clockNow) })} />
      )}

      <div className="rise">
        <h1 className="poster text-[84px] leading-[0.86] sm:text-[112px]">Lock in</h1>
        <p className="mt-2.5 text-[17px] font-semibold leading-tight tracking-[-0.01em]">
          {todayMin > 0 ? <><AnimatedNumber value={todayMin} decimals={0} /> min today</> : "Nothing yet today"}
          {streak > 0 && <>, <AnimatedNumber value={streak} decimals={0} /> {streak === 1 ? "day" : "days"} in a row</>}
        </p>
      </div>

      <div className="rise seg relative mt-5 flex w-full rounded-full p-1" role="tablist" aria-label="Focus style"
        style={{ "--i": state.mode === "block" ? 0 : 1, "--n": 2 } as CSSProperties}>
        <span aria-hidden className="seg-pill" />
        {(["block", "pomodoro"] as const).map((m) => (
          <button key={m} type="button" role="tab" aria-selected={state.mode === m} onClick={() => save({ ...state, mode: m })}
            className={cx("relative z-10 h-10 min-w-0 rounded-full text-[15px] font-semibold transition-colors",
              state.mode === m ? "text-ink" : "text-ink-soft hover:text-ink")}>
            {m === "block" ? "One block" : "Pomodoro"}
          </button>
        ))}
      </div>

      <div ref={setFrame} className="rise mt-5" style={{ "--i": 1 } as CSSProperties}>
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
      </div>

      <div className="rise mt-3" style={{ "--i": 2 } as CSSProperties}>
        {pomodoro ? (
          <p className="flex h-12 items-center justify-center text-[15px] text-ink-soft">
            <span>{POMODORO_WORK} on, {POMODORO_REST} off. <AnimatedDuration minutes={pomodoroTotalMin(pomodoro)} className="font-semibold text-ink" /> in all.</span>
          </p>
        ) : (
          <div className="grid grid-cols-4 gap-2">
            {PRESETS.map((m) => (
              <button key={m} type="button" onClick={() => save({ ...state, minutes: m })} aria-pressed={state.minutes === m} aria-label={`${m} minutes`}
                className={cx("press poster h-12 rounded-full text-[24px] transition-colors",
                  state.minutes === m ? "bg-ink text-paper" : "bg-card text-ink-soft hover:text-ink")}>
                {m}
              </button>
            ))}
          </div>
        )}
      </div>

      {room.code && (
        <section className="rise mt-8" aria-label="Studying with friends">
          <FriendsRow room={room} mine={mine} now={tick} onInvite={() => setSheet("friends")} />
          {joinable && (
            <button type="button" onClick={() => joinFriend(joinable)} className="pop-in press mt-4 h-12 w-full rounded-full bg-card text-[16px] font-semibold ring-1 ring-line hover:bg-line-soft">
              Join {joinable.name}, {minutesLeft(joinable, tick)} min left
            </button>
          )}
        </section>
      )}

      <div className="rise mt-7 divide-y-2 divide-line border-y-2 border-line" style={{ "--i": 3 } as CSSProperties}>
        {p.courses.length > 0 && <Row label="Studying" value={course?.name ?? "Anything"} onClick={() => setSheet("class")} />}
        <Row label="Blocking" value={blockingLine(state, Boolean(iphone))} onClick={() => setSheet("blocking")} />
        <Row label="Schedule" value={scheduleLine(state.schedules, clockNow)} onClick={() => setSheet("schedule")} />
        <Row label="With friends" value={!room.code ? "Just me" : room.friends.length ? room.friends.map((m) => m.name).join(", ") : "Waiting for them"} onClick={() => setSheet("friends")} />
      </div>
      {room.error && !sheet && <p role="alert" className="mt-3 text-[14px] text-bad">{room.error}</p>}

      <div className="start-dock pointer-events-none sticky z-10 -mx-4 mt-4 px-4 pb-3 pt-10 lg:pb-6">
        <button type="button" onClick={start}
          className="press sun-button pointer-events-auto flex h-16 w-full items-center justify-center gap-2.5 rounded-full text-[19px] font-semibold">
          <span className="inline-flex items-baseline gap-[0.28em]">
            Start <AnimatedNumber value={pomodoro ? state.rounds : state.minutes} decimals={0} /> {pomodoro ? (state.rounds === 1 ? "round" : "rounds") : "min focus"}
          </span>
        </button>
      </div>

      {sheet &&
        createPortal(
          <>
            {sheet === "class" && <StudyingSheet courses={p.courses} value={courseId} onPick={setCourseId} onClose={() => setSheet(null)} />}
            {sheet === "blocking" && <BlockingSheet state={state} save={save} iphone={iphone} onClose={() => setSheet(null)} />}
            {sheet === "schedule" && <ScheduleSheet state={state} save={save} onClose={() => setSheet(null)} />}
            {sheet === "friends" && <FriendsSheet room={room} mine={mine} onClose={() => setSheet(null)} />}
          </>,
          document.body,
        )}
      {room.invite && !active && createPortal(<InviteSheet key={room.invite} code={room.invite} room={room} />, document.body)}

      {(active || finished) &&
        createPortal(
          <FocusOverlay
            session={active ?? finished!}
            now={now}
            done={!active}
            courseName={p.courses.find((c) => c.id === (active ?? finished)!.courseId)?.name}
            room={room}
            mine={mine}
            together={together}
            onEnd={() => finish(false)}
            onClose={() => setFinished(null)}
          />,
          document.body,
        )}
    </div>
  );
}

/** One setting on one line: what it is, what it's set to. Tapping opens it. */
function Row({ label, value, onClick }: { label: string; value: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="press group flex h-14 w-full items-center gap-3 text-left text-[17px]">
      <span className="shrink-0 font-semibold tracking-[-0.01em]">{label}</span>
      <span key={value} className="swap-in min-w-0 flex-1 truncate text-right text-ink-soft">{value}</span>
      <ChevronRight aria-hidden className="size-4 shrink-0 text-ink-faint transition-transform duration-200 group-hover:translate-x-0.5" />
    </button>
  );
}

function blockingLine(s: FocusState, iphone: boolean): string {
  const level = STRICTNESS.find((x) => x.value === s.strictness)!.label;
  if (iphone) return level;
  return s.blocked.length === 0 ? "Nothing" : `${s.blocked.length} ${s.blocked.length === 1 ? "app" : "apps"}, ${level.toLowerCase()}`;
}

/** Which class this is for, with what's due there next to help you choose. */
function StudyingSheet({ courses, value, onPick, onClose }: {
  courses: Course[];
  value: string | null;
  onPick: (id: string | null) => void;
  onClose: () => void;
}) {
  const now = new Date();
  const today = dateKey(now);
  const hues = courseHues(courses);
  const next = new Map<string, string>();
  for (const t of todosBetween(courses, today, addDays(today, 7), now)) {
    if (t.done || next.has(t.courseId)) continue;
    const when = t.date === today ? "today" : t.date === addDays(today, 1) ? "tomorrow" : parseKey(t.date).toLocaleDateString(undefined, { weekday: "long" });
    next.set(t.courseId, `${t.title}, ${when}`);
  }
  const pick = (id: string | null) => {
    haptic("light");
    onPick(id);
    onClose();
  };
  return (
    <Modal poster title="What are you studying?" subtitle="Your time counts toward that class." onClose={onClose}>
      <div className="divide-y-2 divide-line border-y-2 border-line">
        {[...courses.map((c) => ({ id: c.id as string | null, name: c.name, line: next.get(c.id) ?? "Nothing due this week" })), { id: null, name: "Anything", line: "Just the timer" }].map((c) => (
          <button key={c.id ?? "any"} type="button" aria-pressed={value === c.id} onClick={() => pick(c.id)} className="press flex w-full items-center gap-3.5 py-3 text-left">
            <span aria-hidden className={cx("size-3 shrink-0 rounded-full", c.id ? "cal-tint" : "bg-track")}
              style={c.id ? ({ "--h": hues.get(c.id), background: "var(--cal-dot)" } as CSSProperties) : undefined} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[17px] font-semibold leading-snug tracking-[-0.01em]">{c.name}</span>
              <span className="block truncate text-[14px] text-ink-soft">{c.line}</span>
            </span>
            {value === c.id && <Check className="size-5 shrink-0" strokeWidth={2.6} aria-hidden />}
          </button>
        ))}
      </div>
    </Modal>
  );
}

function FocusOverlay({ session, now, done, courseName, room, mine, together, onEnd, onClose }: {
  session: FocusSession;
  now: number;
  done: boolean;
  courseName?: string;
  room: StudyRoomState;
  mine: MyFocus;
  /** Friends who were focusing when this session ended. */
  together: string[];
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
  const friends = room.friends.length > 0;
  const h = Math.round(Math.max(230, Math.min(620, win.h - (friends ? 336 : 214) - (rule.kind === "locked" ? 34 : 0))));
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
          {done ? (session.completed ? (together.length ? `You and ${together.join(" and ")} did it` : "You did it") : "Session ended")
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

        {friends && <div className="mt-3"><FriendsRow room={room} mine={mine} now={now} small /></div>}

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
