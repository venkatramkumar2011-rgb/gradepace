"use client";

import { ChevronDown, ChevronRight, Minus, Plus } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import {
  dueSchedule, skipKey, POMODORO_REST, POMODORO_WORK, STRICTNESS, endRule, focusedMinutes, parseFocusState,
  mixParts, partNow, pomodoroPhase, pomodoroTotalMin, raysFor, remainingMs, sessionClasses, sessionFocusMinutes, streakDays, studiedByClass,
  type FocusMix, type FocusPart, type FocusSession, type FocusState,
} from "@/lib/focus";
import { lockScroll } from "@/lib/lockScroll";
import { addDays, courseHues, dateKey } from "@/lib/calendar";
import { todosBetween } from "@/lib/dayPlan";
import { play } from "@/lib/sounds";
import { newId, useStore } from "@/lib/store";
import { useShort } from "@/lib/useShort";
import { AnimatedDuration, AnimatedNumber, cx } from "../ui";
import type { ScreenProps } from "./types";
import { haptic } from "@/lib/haptics";
import { screenTime } from "@/lib/appBlock";
import { ClassMixSheet, MixLine, classesIn, mixName } from "../ClassMix";
import { BlockingSheet, useAppBlocking, useBlockSchedules } from "../AppBlocking";
import { FocusPoster } from "../scene/FocusPoster";
import { lessMotion, useSize } from "../scene/useLive";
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
function newSession(state: FocusState, parts: FocusPart[]): FocusSession {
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
    ...sessionClasses(parts),
  };
}

/** One that ends when a friend's does, to the second, so you both finish together. */
function joinSession(state: FocusState, m: Friend, mix: Pick<FocusMix, "picks">): FocusSession {
  const left = ((m.until ?? 0) - Date.now()) / 60_000;
  const minutes = Math.max(1, Math.round(left * 100) / 100);
  return newSession({ ...state, mode: "block", minutes }, mixParts(mix, { mode: "block", minutes }));
}

export function FocusScreen(p: ScreenProps) {
  const store = useStore();
  const [state, setState] = useState<FocusState>(load);
  // For the class with the soonest thing due, until you pick another.
  const [firstUp] = useState<string | null>(() => {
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
    for (const x of studiedByClass(done)) if (x.courseId && x.minutes >= 1) store.addSession(x.courseId, x.minutes, new Date(x.startedAt));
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
    // A new round, a break, or the next class: each gets a soft chime.
    const phaseKey = (t: number) => {
      if (!active.pomodoro) return `${partNow(active, t - active.startedAt)?.index ?? ""}`;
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
  const clockNow = useMinuteClock(!active);
  // What today's sessions are for: what you picked earlier today, or the class that's up first.
  const day = dateKey(new Date(clockNow));
  const known = (id: string | null) => id === null || p.courses.some((c) => c.id === id);
  const kept = state.mix?.day === day ? state.mix.picks.filter((x) => known(x.id)) : [];
  const mix: Pick<FocusMix, "picks" | "rounds"> = kept.length
    ? { picks: kept, ...(state.mix!.rounds?.every(known) ? { rounds: state.mix!.rounds } : {}) }
    : { picks: [{ id: known(firstUp) ? firstUp : null, share: 1 }] };
  const parts = mixParts(mix, pomodoro ? { mode: "pomodoro", rounds: state.rounds } : { mode: "block", minutes: state.minutes });
  const hues = courseHues(p.courses);
  const names = classesIn(parts).map((id) => p.courses.find((c) => c.id === id)?.name ?? "anything");
  const start = () => {
    const session = newSession(state, parts);
    setNow(session.startedAt);
    save({ ...state, sessions: [...state.sessions, session] });
  };

  // Scheduled focus: offer (or auto-start) when a repeating focus time opens.
  const due = active ? null : dueSchedule(state, clockNow);
  const startScheduled = () => {
    if (!due || load().sessions.some((x) => x.endedAt === null)) return;
    const session = scheduledSession(state, due, sessionClasses(mixParts(mix, { mode: "block", minutes: due.minutes })));
    setNow(session.startedAt);
    haptic("medium");
    save({ ...state, sessions: [...state.sessions, session] });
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

  // The poster fills the screen behind the controls; the numbers take whatever room is left between them.
  const [stage, setStage] = useState<HTMLElement | null>(null);
  const [plan, setPlan] = useState<HTMLElement | null>(null);
  const [room4, setRoom4] = useState<HTMLElement | null>(null);
  const [dock, setDock] = useState<HTMLElement | null>(null);
  const screen = useSize(stage);
  const space = usePlace(room4, stage, plan);
  const base = usePlace(dock, stage, plan);
  // Beside the controls on a short screen; everywhere else as wide as the screen, in line with them.
  const short = useShort() !== null;
  const mid = space ? (space.left + space.right) / 2 : 0;
  const planned = pomodoro ? pomodoro.work : state.minutes;
  const rays = raysFor(planned);
  const bump = (dir: 1 | -1) => {
    haptic("light");
    save(pomodoro ? { ...state, rounds: Math.min(8, Math.max(1, state.rounds + dir)) } : { ...state, minutes: Math.min(240, Math.max(5, state.minutes + dir * 5)) });
  };

  const joinable = active ? null : room.friends.find((m) => minutesLeft(m, tick) >= 2) ?? null;
  // Fresh from an invite, the friends you came for are below the poster: go to them once the sheet and keyboard are gone.
  const friendsRef = useRef<HTMLElement>(null);
  const showFriends = () => {
    window.setTimeout(() => friendsRef.current?.scrollIntoView({ block: "center", behavior: lessMotion() ? "auto" : "smooth" }), 550);
  };
  const joinFriend = (m: Friend) => {
    const session = joinSession(state, m, mix);
    setNow(session.startedAt);
    haptic("medium");
    save({ ...state, sessions: [...state.sessions, session] });
  };

  const amount = pomodoro ? state.rounds : state.minutes;
  const unit = pomodoro ? (amount === 1 ? "round" : "rounds") : "minutes";

  return (
    <div>
      <div ref={setStage} className="focus-stage absolute inset-x-0 top-0">
        {screen.w > 0 && space && base && (
          <FocusPoster id="focus-plan" className="absolute left-0 top-0" w={screen.w} h={screen.h} pad={100}
            mid={mid} span={short ? space.right - space.left + 36 : 2 * Math.min(mid, screen.w - mid)}
            top={space.top} horizon={space.bottom} shore={short ? screen.h - 34 : base.bottom + 26} text={[String(amount)]}
            rays={rays.count} lit={1} bloom={0.34} grow={Math.min(1, (pomodoro ? pomodoroTotalMin(pomodoro) : state.minutes) / 110)} />
        )}
      </div>

      <section ref={setPlan} className="focus-plan relative z-10 mx-auto flex max-w-md flex-col text-center short:max-w-none short:justify-center short:pb-4" aria-label="Plan a focus session">
        {due && !due.schedule.auto && (
          <DueFocusBanner due={due} onStart={startScheduled}
            onSkip={() => save({ ...state, skipped: skipKey(due.schedule.id, clockNow) })} />
        )}
        <h1 className="sr-only">Focus</h1>

        <div className="rise seg relative flex w-full rounded-full p-1" role="tablist" aria-label="Focus style"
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

        {/* The numbers themselves are painted behind this. */}
        <p className="sr-only" aria-live="polite">{amount} {unit}</p>
        <div ref={setRoom4} className="focus-room mt-4 min-h-24 flex-1" />

        <div className="focus-controls pt-[clamp(48px,9svh,84px)] short:pt-3">
          <button type="button" onClick={() => setSheet("class")} disabled={p.courses.length === 0}
            className="press group mx-auto flex min-h-11 max-w-full items-center text-[17px] font-semibold leading-snug tracking-[-0.01em] text-ink">
            <span className="whole text-balance">
              {unit} {names.length > 1 && mixName(names).endsWith(" classes") ? "across" : "of"} <span key={mixName(names)} className="swap-in">{names.length > 1 || parts[0].courseId ? mixName(names) : "focus"}</span>
              {p.courses.length > 0 && <>{"\u00a0"}<ChevronDown aria-hidden className="inline size-4 align-[-2px] opacity-80 transition-transform duration-200 group-hover:translate-y-0.5" /></>}
            </span>
          </button>
          {names.length > 1 && <MixLine parts={parts} hues={hues} className="pop-in mx-auto mt-1 max-w-64" />}

          <div className="mt-2 flex items-center justify-between gap-1.5">
            <Step dir={-1} label={pomodoro ? "One round less" : "5 minutes less"} onClick={() => bump(-1)} />
            {pomodoro ? (
              <p className="min-w-0 flex-1 text-[15px] leading-snug">
                {POMODORO_WORK} on, {POMODORO_REST} off.<br /><AnimatedDuration minutes={pomodoroTotalMin(pomodoro)} className="font-semibold" /> in all
              </p>
            ) : PRESETS.map((m) => (
              <button key={m} type="button" onClick={() => save({ ...state, minutes: m })} aria-pressed={state.minutes === m} aria-label={`${m} minutes`}
                className={cx("press poster focus-dot rounded-full text-[25px] leading-none transition-colors",
                  state.minutes === m ? "bg-[#fffaf0] text-[#15110f]" : "focus-chip")}>
                {m}
              </button>
            ))}
            <Step dir={1} label={pomodoro ? "One round more" : "5 minutes more"} onClick={() => bump(1)} />
          </div>

          <button ref={setDock} type="button" onClick={start} aria-label={`Start ${amount} ${pomodoro ? unit : "minute"}${pomodoro ? "" : " focus"}`}
            className="press sun-button poster mt-3.5 flex h-[66px] w-full items-center justify-center rounded-full text-[32px] leading-none">
            Lock in
          </button>
        </div>
      </section>

      <div className="relative z-10 mx-auto max-w-md pt-16 text-center">
      {(todayMin > 0 || streak > 0) && (
        <p className="reveal mb-7">
          <span className="poster block text-[44px] leading-[0.9]"><AnimatedNumber value={todayMin} decimals={0} /> min today</span>
          {streak > 0 && <span className="mt-1.5 block text-[17px] font-semibold tracking-[-0.01em]"><AnimatedNumber value={streak} decimals={0} /> {streak === 1 ? "day" : "days"} in a row</span>}
        </p>
      )}

      {room.code && (
        <section ref={friendsRef} className="reveal mb-7" aria-label="Studying with friends">
          <FriendsRow room={room} mine={mine} now={tick} onInvite={() => setSheet("friends")} />
          {joinable && (
            <button type="button" onClick={() => joinFriend(joinable)} className="pop-in press mt-4 h-12 w-full rounded-full bg-card text-[16px] font-semibold ring-1 ring-line hover:bg-line-soft">
              Join {joinable.name}, {minutesLeft(joinable, tick)} min left
            </button>
          )}
        </section>
      )}

      <div className="reveal divide-y-2 divide-line border-y-2 border-line">
        <Row label="Blocking" value={blockingLine(state, Boolean(iphone))} onClick={() => setSheet("blocking")} />
        <Row label="Schedule" value={scheduleLine(state.schedules, clockNow)} onClick={() => setSheet("schedule")} />
        <Row label="With friends" value={!room.code ? "Just me" : room.friends.length ? room.friends.map((m) => m.name).join(", ") : "Waiting for them"} onClick={() => setSheet("friends")} />
      </div>
      {room.error && !sheet && <p role="alert" className="mt-3 text-[14px] text-bad">{room.error}</p>}

      </div>

      {sheet &&
        createPortal(
          <>
            {sheet === "class" && (
              <ClassMixSheet courses={p.courses} mix={mix} parts={parts} pomodoro={Boolean(pomodoro)}
                onMix={(m) => save({ ...state, mix: { ...m, day } })} onClose={() => setSheet(null)} />
            )}
            {sheet === "blocking" && <BlockingSheet state={state} save={save} iphone={iphone} onClose={() => setSheet(null)} />}
            {sheet === "schedule" && <ScheduleSheet state={state} save={save} onClose={() => setSheet(null)} />}
            {sheet === "friends" && <FriendsSheet room={room} mine={mine} onClose={() => setSheet(null)} />}
          </>,
          document.body,
        )}
      {room.invite && !active && createPortal(<InviteSheet key={room.invite} code={room.invite} room={room} onJoined={showFriends} />, document.body)}

      {(active || finished) &&
        createPortal(
          <FocusOverlay
            session={active ?? finished!}
            now={now}
            done={!active}
            nameOf={(id) => p.courses.find((c) => c.id === id)?.name}
            hues={hues}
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

/** A round − or + at the end of the row. */
function Step({ dir, label, onClick }: { dir: 1 | -1; label: string; onClick: () => void }) {
  const Icon = dir < 0 ? Minus : Plus;
  return (
    <button type="button" onClick={onClick} aria-label={label}
      className="press focus-dot focus-chip grid place-items-center rounded-full">
      <Icon className="size-5" strokeWidth={2.6} />
    </button>
  );
}

/** Where an element sits inside another, measured again whenever either changes size. */
interface Place { top: number; bottom: number; left: number; right: number }
function usePlace(el: HTMLElement | null, inside: HTMLElement | null, watch: HTMLElement | null): Place | null {
  const [at, setAt] = useState<Place | null>(null);
  useLayoutEffect(() => {
    if (!el || !inside) return;
    const read = () => {
      const [a, b] = [el.getBoundingClientRect(), inside.getBoundingClientRect()];
      const zoom = b.width / Math.max(1, inside.offsetWidth);
      const next = { top: (a.top - b.top) / zoom, bottom: (a.bottom - b.top) / zoom, left: (a.left - b.left) / zoom, right: (a.right - b.left) / zoom };
      setAt((p) => (p && (Object.keys(next) as (keyof Place)[]).every((k) => Math.abs(p[k] - next[k]) < 0.5) ? p : next));
    };
    read();
    const ro = new ResizeObserver(read);
    for (const x of [el, inside, watch]) if (x) ro.observe(x);
    return () => ro.disconnect();
  }, [el, inside, watch]);
  return at;
}

/** One setting on one line: what it is, what it's set to. Tapping opens it. */
function Row({ label, value, onClick }: { label: string; value: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="press group flex min-h-14 w-full items-center gap-3 text-left text-[17px]">
      <span className="shrink-0 font-semibold tracking-[-0.01em]">{label}</span>
      <span key={value} className="swap-in whole min-w-0 flex-1 py-2 text-right leading-snug text-ink-soft">{value}</span>
      <ChevronRight aria-hidden className="size-4 shrink-0 text-ink-faint transition-transform duration-200 group-hover:translate-x-0.5" />
    </button>
  );
}

function blockingLine(s: FocusState, iphone: boolean): string {
  const level = STRICTNESS.find((x) => x.value === s.strictness)!.label;
  if (iphone) return level;
  return s.blocked.length === 0 ? "Nothing" : `${s.blocked.length} ${s.blocked.length === 1 ? "app" : "apps"}, ${level.toLowerCase()}`;
}

function FocusOverlay({ session, now, done, nameOf, hues, room, mine, together, onEnd, onClose }: {
  session: FocusSession;
  now: number;
  done: boolean;
  nameOf: (courseId: string | null) => string | undefined;
  hues: Map<string, number>;
  room: StudyRoomState;
  mine: MyFocus;
  /** Friends who were focusing when this session ended. */
  together: string[];
  onEnd: () => void;
  onClose: () => void;
}) {
  const total = session.plannedMin * 60_000;
  const phase = session.pomodoro && !done ? pomodoroPhase(session.pomodoro, now - session.startedAt) : null;
  // Several classes: the clock is for the one you're on.
  const turn = done ? null : partNow(session, now - session.startedAt);
  const left = done ? Math.max(0, total - ((session.endedAt ?? now) - session.startedAt))
    : phase ? phase.phaseLeftMs : turn ? turn.leftMs : remainingMs(session, now);
  const stretch = phase ? phase.phaseTotalMs : turn ? turn.totalMs : total;
  const progress = 1 - left / stretch;
  const rule = endRule(session.strictness);
  const label = STRICTNESS.find((s) => s.value === session.strictness)!.label;
  const minutes = session.endedAt ? Math.round(sessionFocusMinutes(session)) : 0;
  // Each stretch of focus or break gets its own sun; the flowers climb over the whole session.
  const span = raysFor(done ? session.plannedMin : stretch / 60_000);
  const whole = Math.min(1, ((done ? (session.endedAt ?? now) : now) - session.startedAt) / total);
  const [win, setWin] = useState({ w: 0, h: 0, top: 0, left: 0, right: 0 });
  const edges = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    // Large text zooms the page, so measure in the page's own pixels.
    const zoom = () => parseFloat(getComputedStyle(document.body).zoom) || 1;
    const read = () => {
      const e = getComputedStyle(edges.current!);
      const [top, right, left] = [e.paddingTop, e.paddingRight, e.paddingLeft].map(parseFloat);
      setWin({ w: window.innerWidth / zoom(), h: window.innerHeight / zoom(), top, right, left });
    };
    read();
    // Watched here, not by the window's "resize": that comes too early when an iPhone Duo unfolds.
    const ro = new ResizeObserver(read);
    ro.observe(edges.current!.parentElement!);
    ro.observe(edges.current!, { box: "border-box" });
    return () => ro.disconnect();
  }, []);
  const courseName = nameOf(turn ? turn.part.courseId : session.courseId);
  const studied = session.parts && done ? studiedByClass(session) : [];
  const parts = session.parts;
  const focused = parts && (done ? studied.reduce((sum, x) => sum + x.minutes, 0)
    : parts.slice(0, turn!.index).reduce((sum, x) => sum + x.minutes, 0) + (turn!.totalMs - turn!.leftMs) / 60_000);
  const after = turn?.next && (nameOf(turn.next.courseId) ?? "anything");
  const title = done ? (session.completed ? (together.length ? `You and ${together.join(" and ")} did it` : "You did it") : "Session ended")
    : phase?.phase === "break" ? "Break time"
    : courseName ?? "Focus";
  const line = done
    ? [parts && studied.length ? `${studied.map((x) => `${x.minutes} min of ${nameOf(x.courseId) ?? "anything"}`).join(", ")}.`
        : `${minutes} ${minutes === 1 ? "minute" : "minutes"} of ${courseName ?? "focus"}.`,
      !session.completed && "What you did still counts."].filter(Boolean).join(" ")
    : phase?.phase === "break" ? `${phase.round} of ${session.pomodoro!.rounds} done${parts ? `, ${courseName ?? "anything"} next` : ""}`
    : [phase ? `Round ${phase.round} of ${session.pomodoro!.rounds}` : !after && `${label} focus`, after && `${phase ? "then" : "Then"} ${after}`].filter(Boolean).join(", ");
  const friends = room.friends.length > 0;
  const [panel, setPanel] = useState<HTMLElement | null>(null);
  const foot = useSize(panel).h;
  // One line when the screen is wider than it is tall, so the numbers can be bigger.
  const oneLine = useShort() !== null;
  const total_ = Math.max(0, Math.ceil(left / 1000));
  const pad2 = (v: number) => String(v).padStart(2, "0");
  // The numbers end where the water starts, a little above the words.
  const horizon = Math.round(win.h - foot - Math.min(118, win.h * 0.12));

  useEffect(() => {
    const unlock = lockScroll();
    return () => {
      unlock();
    };
  }, []);

  return (
    <div className="focus-overlay fixed inset-0 z-[60] overflow-hidden" role="dialog" aria-modal="true" aria-label="Focus session">
      <span ref={edges} aria-hidden className="invisible absolute pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] pt-[env(safe-area-inset-top)]" />
      {win.w > 0 && foot > 0 && (
        <FocusPoster id={`focus-${session.id}`} className="absolute left-0 top-0" w={win.w} h={win.h}
          mid={(win.left + win.w - win.right) / 2} span={win.w - win.left - win.right} top={win.top + 22} horizon={horizon} shore={win.h + 90}
          text={done ? [`+${minutes}`] : oneLine ? [`${pad2(Math.floor(total_ / 60))}:${pad2(total_ % 60)}`] : [pad2(Math.floor(total_ / 60)), pad2(total_ % 60)]}
          rays={span.count} lit={done ? (session.completed ? 1 : whole) : progress}
          bloom={done && session.completed ? 1 : mix(0.16, 1, whole)} grow={done && session.completed ? 1 : mix(0.08, 1, whole)}
          sunUp={done ? 1 : mix(0.12, 1, Math.min(1, whole * 1.5))} />
      )}
      <div ref={setPanel} className="on-sea absolute bottom-0 left-[env(safe-area-inset-left)] right-[env(safe-area-inset-right)] mx-auto flex max-w-md flex-col items-center px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-center text-ink">
        {!done && <span role="timer" className="sr-only">{Math.floor(total_ / 60)} minutes {total_ % 60} seconds left</span>}
        <p key={title} aria-live="polite" className="swap-in poster whole max-w-full text-balance text-[36px] leading-[1.02]">{title}</p>
        <p className="whole mt-1 text-balance text-[15px] font-medium">{line}</p>
        {parts && <MixLine parts={parts} hues={hues} at={focused} className="mt-3 max-w-72" />}

        {friends && <div className="mt-3 w-full"><FriendsRow room={room} mine={mine} now={now} small /></div>}

        <div className="mt-4 w-full short:mt-2.5">
          {done ? (
            <button type="button" onClick={onClose} className="press sun-button poster h-[62px] w-full rounded-full text-[28px] leading-none">
              Done
            </button>
          ) : rule.kind === "tap" ? (
            <button type="button" onClick={onEnd} className="press h-14 w-full rounded-full bg-[#fffaf0] text-[17px] font-semibold text-[#15110f]">
              End session
            </button>
          ) : rule.kind === "hold" ? (
            <HoldButton ms={rule.ms} onDone={onEnd} label="Hold to end early" />
          ) : (
            <div>
              <p className="mb-2.5 text-[14px]">Locked until the timer ends.</p>
              <HoldButton ms={rule.emergencyHoldMs} onDone={onEnd} label="Emergency unlock (hold 10s)" quiet />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t;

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
        quiet ? "bg-white/18 text-[#fffaf0]" : "bg-[#fffaf0] text-[#15110f]",
      )}
      style={{ "--hold": `${ms}ms` } as CSSProperties}
      data-holding={holding}
    >
      <span aria-hidden className="hold-fill absolute inset-0 bg-accent" />
      <span className="relative">{label}</span>
    </button>
  );
}
