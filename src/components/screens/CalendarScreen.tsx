"use client";

import { CalendarPlus, ChevronLeft, ChevronRight, Moon, MoreHorizontal, Palette, Plus, Share2, Sparkles, Timer, Upload } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import {
  addDays, addMonths, dateKey, formatTime, itemsByDay, lateNights, monthGrid, parseKey, planStudyBlocks, planTestPrep,
  toMinutes, toTime, weekDays, weekStart, type CalItem,
} from "@/lib/calendar";
import { dayType } from "@/lib/school";
import { settingsOf } from "@/lib/types";
import { useStore } from "@/lib/store";
import { formatMinutes } from "@/lib/insights";
import { dayRays, isTestTitle, weekHeadline } from "@/lib/weekRays";
import { Agenda, MonthList, MonthView, TimeGrid } from "../calendar/CalendarViews";
import { ColorsModal, EventModal, ImportModal, PlanModal, StudyModal, SyncModal } from "../calendar/CalendarModals";
import { useCalendarDrag, type DropTarget } from "../calendar/useCalendarDrag";
import { FitTitle } from "../scene/HomeScene";
import { SkyBand } from "../scene/SkyBand";
import { useSize } from "../scene/useLive";
import { WeekSun, sunHeight } from "../scene/WeekSun";
import { useStudied } from "../StudyTimer";
import { Menu, cx } from "../ui";
import type { ScreenProps } from "./types";

type View = "rays" | "month" | "week" | "day";
const VIEWS: { id: View; label: string }[] = [
  { id: "rays", label: "Rays" },
  { id: "month", label: "Month" },
  { id: "week", label: "Week" },
  { id: "day", label: "Day" },
];
const VIEW_KEY = "gradepace:calendar";

type CalModal =
  | { kind: "none" }
  | { kind: "event"; id: string | null; date: string; start?: number }
  | { kind: "study"; id: string | null; date: string; start?: number }
  | { kind: "plan" }
  | { kind: "colors" }
  | { kind: "sync" }
  | { kind: "import" };

/** The clock, updated every minute (for "today" and the now line). */
function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(id);
  }, []);
  return now;
}

export function CalendarScreen(p: ScreenProps) {
  const store = useStore();
  const { state } = store;
  const now = useNow();
  const today = dateKey(now);
  // Only shown after the store loads in the browser, so localStorage is there.
  const [view, setViewState] = useState<View>(() => {
    const fixed = settingsOf(state).calendarView;
    if (fixed) return fixed;
    const saved = typeof window === "undefined" ? null : window.localStorage.getItem(VIEW_KEY);
    return VIEWS.find((v) => v.id === saved)?.id ?? "rays";
  });
  const [selected, setSelected] = useState(today);
  const [modal, setModal] = useState<CalModal>({ kind: "none" });
  const close = useCallback(() => setModal({ kind: "none" }), []);
  const studied = useStudied();

  const setView = (v: View) => {
    setViewState(v);
    window.localStorage.setItem(VIEW_KEY, v);
  };

  // What's shown, and everything on those days.
  const days = view === "month" ? monthGrid(selected) : view === "day" ? [selected] : weekDays(selected);
  const from = days[0];
  const to = days[days.length - 1];
  // The React Compiler memoizes this.
  const allByDay = itemsByDay(state, from, to, now);
  // Class times can be hidden in Settings; they never show on the month grid anyway.
  const byDay = settingsOf(state).showClassTimes === false
    ? new Map([...allByDay].map(([k, items]) => [k, items.filter((i) => i.kind !== "class")]))
    : allByDay;
  const selectedItems = byDay.get(selected) ?? [];

  const step = (dir: 1 | -1) =>
    setSelected((d) => (view === "month" ? keepDay(d, addMonths(d, dir)) : addDays(d, view === "day" ? dir : 7 * dir)));

  // Dragging something to another day or time.
  const onDrop = useCallback(
    (item: CalItem, target: DropTarget) => {
      const timedTarget = target.minutes !== null && (item.kind === "event" || item.kind === "study") && item.start !== null;
      if (target.date === item.date && (!timedTarget || ("start" in item && target.minutes === item.start))) return;
      if (item.kind === "class" || item.kind === "prep") return;
      if (item.kind === "due") store.updateAssignment(item.courseId, item.id, { dueDate: target.date });
      else if (item.kind === "step") {
        const a = state.courses.find((c) => c.id === item.courseId)?.assignments.find((x) => x.id === item.assignmentId);
        if (a) store.updateAssignment(item.courseId, a.id, { steps: a.steps?.map((st) => (st.id === item.id ? { ...st, date: target.date } : st)) });
      }
      else if (item.kind === "event") store.moveEvent(item.id, item.date, target.date, timedTarget ? toTime(target.minutes!) : undefined);
      else store.updateStudyBlock(item.id, { date: target.date, ...(timedTarget ? { start: toTime(target.minutes!) } : {}) });
      setSelected(target.date);
    },
    [store, state.courses],
  );
  const drag = useCalendarDrag(onDrop);

  const open = (item: CalItem) => {
    if (item.kind === "due") {
      const assignment = state.courses.find((c) => c.id === item.courseId)?.assignments.find((a) => a.id === item.id);
      if (assignment) p.openModal({ kind: "assignment", courseId: item.courseId, assignment });
    } else if (item.kind === "step" || item.kind === "prep") {
      const assignment = state.courses.find((c) => c.id === item.courseId)?.assignments.find((a) => a.id === item.assignmentId);
      if (assignment) p.openModal({ kind: "assignment", courseId: item.courseId, assignment });
    } else if (item.kind === "class") p.navigate({ screen: "course", courseId: item.courseId });
    else setModal({ kind: item.kind, id: item.id, date: item.date });
  };

  // Planning: what's left this week, and the blocks a new plan replaces.
  const sunday = addDays(weekStart(today), 6);
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const replaceable = (state.studyBlocks ?? []).filter(
    (b) => b.date <= sunday && (b.date > today || (b.date === today && toMinutes(b.start) > nowMin)),
  );
  const minutesLeft = p.plan.allocations.reduce(
    (sum, a) => sum + Math.max(0, Math.round(a.hours * 60 - (studied.get(a.courseId) ?? 0))),
    0,
  );
  const settings = settingsOf(state);
  const bedtime = settings.bedtime;
  const plan = (window: { start: number; end: number }) => {
    const replacing = new Set(replaceable.map((b) => b.id));
    const busy = itemsByDay(
      { ...state, studyBlocks: (state.studyBlocks ?? []).filter((b) => !replacing.has(b.id)) },
      today,
      sunday,
      now,
    );
    const remaining = new Map(
      p.plan.allocations.map((a) => [a.courseId, Math.max(0, a.hours * 60 - (studied.get(a.courseId) ?? 0))]),
    );
    const blocks = planStudyBlocks({ remaining, now, busy, window, bedtime });
    store.clearPlannedBlocks([...replacing]);
    store.addStudyBlocks(blocks);
    if (view === "month") setView("rays");
    setSelected(today);
    return blocks.length;
  };

  // Test prep: short sessions on the three days before each test in the next two weeks.
  const [prepNote, setPrepNote] = useState<string | null>(null);
  const planPrep = () => {
    const end = addDays(today, 14);
    const busy = itemsByDay(state, today, end, now);
    const blocks = planTestPrep({ courses: state.courses, now, busy, bedtime, existing: state.studyBlocks ?? [] });
    store.addStudyBlocks(blocks);
    setPrepNote(
      blocks.length
        ? `Added ${blocks.length} prep ${blocks.length === 1 ? "session" : "sessions"} before your tests.`
        : "No tests or quizzes in the next two weeks need prep, or they're already planned.",
    );
    if (blocks.length && view === "month") setView("rays");
  };

  // Bedtime: study planned past it on a school night, in what's shown.
  const late = lateNights(byDay, bedtime).filter((l) => l.date >= today);
  const abDay = dayType(selected, settings.rotationAnchor, settings.offDays);

  const rays = dayRays(view === "rays" ? days : [], byDay);
  const title = view === "rays" ? weekHeadline(rays, today) : titleFor(view, selected, days, byDay);
  const spell = spanLabel(view, selected, days);

  // The picture sits behind the heading, so it needs to know how tall the heading is.
  const [head, setHead] = useState<HTMLElement | null>(null);
  const size = useSize(head);
  const horizon = size.h === 0 ? 0 : size.h + (view === "rays" ? sunHeight(size.w) : 24);

  // Swipe the sun sideways for the next or last week.
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const openDay = (
    <button type="button" onClick={() => setView("day")} className="press h-10 rounded-full px-3 text-[15px] font-semibold text-accent-ink hover:bg-card">
      Open day
    </button>
  );
  const event = modal.kind === "event" && modal.id ? state.events?.find((e) => e.id === modal.id) ?? null : null;
  const block = modal.kind === "study" && modal.id ? state.studyBlocks?.find((b) => b.id === modal.id) ?? null : null;

  return (
    <div>
      <div
        onTouchStart={(e) => {
          swipe.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
        }}
        onTouchEnd={(e) => {
          const from_ = swipe.current;
          swipe.current = null;
          if (!from_ || view === "week") return;
          const [dx, dy] = [e.changedTouches[0].clientX - from_.x, e.changedTouches[0].clientY - from_.y];
          if (Math.abs(dx) > 56 && Math.abs(dx) > Math.abs(dy) * 1.8) step(dx < 0 ? 1 : -1);
        }}
      >
        {view === "rays"
          ? <WeekSun rays={rays} today={today} selected={selected} horizon={horizon} column={head} onSelect={setSelected} />
          : <SkyBand horizon={horizon} column={head} />}
      </div>
      {/* The picture stays under the controls: only they take taps here. */}
      <section ref={setHead} className="pointer-events-none relative z-20 [&_button]:pointer-events-auto">
        <div className="rise relative z-20 flex h-11 items-center justify-between gap-2">
          <div className="-ml-2.5 flex min-w-0 items-center">
            <button type="button" aria-label={`Previous ${view === "rays" ? "week" : view}`} onClick={() => step(-1)} className="press flex size-10 shrink-0 items-center justify-center rounded-full text-ink hover:bg-card/60">
              <ChevronLeft className="size-5" />
            </button>
            <span className="truncate text-[15px] font-semibold sm:text-[17px]" aria-live="polite">{spell}</span>
            <button type="button" aria-label={`Next ${view === "rays" ? "week" : view}`} onClick={() => step(1)} className="press flex size-10 shrink-0 items-center justify-center rounded-full text-ink hover:bg-card/60">
              <ChevronRight className="size-5" />
            </button>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => setModal({ kind: "plan" })}
              className="press hidden h-10 items-center gap-1.5 rounded-full bg-card px-4 text-sm font-semibold text-ink hover:bg-line-soft sm:flex"
            >
              <Sparkles className="size-4" />
              Plan study time
            </button>
            <Menu
              label="Add to calendar"
              items={[
                { label: "Event", hint: "Practice, work, plans", icon: <CalendarPlus className="size-4" />, onSelect: () => setModal({ kind: "event", id: null, date: selected }) },
                { label: "Study time", hint: "A block for one class", icon: <Plus className="size-4" />, onSelect: () => setModal({ kind: "study", id: null, date: selected }) },
              ]}
              trigger={({ toggle, open: isOpen }) => (
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={toggle}
                  className="press flex h-10 items-center gap-1.5 rounded-full bg-accent px-4 text-sm font-semibold text-on-accent hover:bg-accent-strong"
                >
                  <Plus className="size-4" />
                  Add
                </button>
              )}
            />
            <Menu
              label="Calendar options"
              items={[
                { label: "Plan study time", hint: "Fill free evenings with this week's hours", icon: <Sparkles className="size-4" />, onSelect: () => setModal({ kind: "plan" }) },
                { label: "Plan test prep", hint: "A little each day before a test, not a cram", icon: <Timer className="size-4" />, onSelect: planPrep },
                { label: "Import a schedule", hint: "Practice, games, work or club (.ics)", icon: <Upload className="size-4" />, onSelect: () => setModal({ kind: "import" }) },
                { label: "Class colors", icon: <Palette className="size-4" />, onSelect: () => setModal({ kind: "colors" }) },
                { label: "Add to Google or Apple Calendar", icon: <Share2 className="size-4" />, onSelect: () => setModal({ kind: "sync" }) },
              ]}
              trigger={({ toggle, open: isOpen }) => (
                <button
                  type="button"
                  aria-label="Calendar options"
                  aria-expanded={isOpen}
                  onClick={toggle}
                  className="press flex size-10 items-center justify-center rounded-full bg-card text-ink hover:bg-line-soft"
                >
                  <MoreHorizontal className="size-4" />
                </button>
              )}
            />
          </div>
        </div>

        <h1 className="rise flex h-[136px] flex-col justify-center sm:h-[164px]">
          <span className="block max-w-3xl"><FitTitle text={title.big} max={size.w >= 640 ? 124 : 100} maxHeight={size.w >= 640 ? 124 : 100} /></span>
          <span className="mt-1.5 block truncate text-[18px] font-semibold leading-tight tracking-[-0.01em] sm:text-[21px]">{title.rest}</span>
        </h1>

        <div className="rise relative flex items-center gap-2" style={{ "--i": 1 } as CSSProperties}>
          <div
            role="tablist"
            aria-label="Calendar view"
            className="seg relative flex min-w-0 flex-1 rounded-full p-1 sm:max-w-[320px]"
            style={{ "--i": VIEWS.findIndex((v) => v.id === view), "--n": VIEWS.length } as CSSProperties}
          >
            <span aria-hidden className="seg-pill" />
            {VIEWS.map((v) => (
              <button
                key={v.id}
                type="button"
                role="tab"
                aria-selected={view === v.id}
                onClick={() => setView(v.id)}
                className={cx(
                  "press relative z-10 h-9 min-w-0 flex-1 rounded-full px-1 text-sm font-medium transition-colors duration-300",
                  view === v.id ? "text-ink" : "text-ink-soft hover:text-ink",
                )}
              >
                {v.label}
              </button>
            ))}
          </div>
          {!(days.includes(today) && (view !== "month" || selected.slice(0, 7) === today.slice(0, 7))) && (
            <button type="button" onClick={() => setSelected(today)} className="pop-in press h-11 shrink-0 rounded-full bg-ink px-4 text-sm font-semibold text-paper">
              Today
            </button>
          )}
        </div>
      </section>

      <div className="rise relative z-10" style={{ "--i": 2, marginTop: view === "rays" ? sunHeight(size.w) + 104 : 104 } as CSSProperties}>
        {(prepNote || late.length > 0 || abDay) && (
          <div className="mb-4 flex flex-wrap items-center gap-2">
            {abDay && (
              <span className="inline-flex h-8 items-center rounded-full bg-accent-soft px-3 text-sm font-semibold text-accent-ink">
                {selected === today ? "Today is" : parseKey(selected).toLocaleDateString(undefined, { weekday: "long" }) + " is"} {abDay === "A" ? "an" : "a"} {abDay} day
              </span>
            )}
            {late.length > 0 && (
              <p role="status" className="inline-flex min-h-8 items-center gap-2 rounded-full bg-warn-soft px-3 py-1 text-sm text-ink">
                <Moon className="size-4 shrink-0" aria-hidden />
                {late.length === 1 ? "1 study session runs" : `${late.length} study sessions run`} past your {formatTime(bedtime!)} bedtime. Drag {late.length === 1 ? "it" : "them"} earlier?
              </p>
            )}
            {prepNote && (
              <p role="status" className="inline-flex min-h-8 items-center gap-2 rounded-full bg-ok-soft px-3 py-1 text-sm text-ink">
                <Timer className="size-4 shrink-0" aria-hidden />{prepNote}
                <button type="button" onClick={() => setPrepNote(null)} className="ml-1 text-ink-soft underline">OK</button>
              </p>
            )}
          </div>
        )}
        {view === "rays" && (
          <div className="mx-auto max-w-2xl">
            <Agenda date={selected} items={selectedItems} today={today} drag={drag} onOpen={open} onAdd={() => setModal({ kind: "event", id: null, date: selected })} header={openDay} />
          </div>
        )}
        {view === "month" && (
          <div className="grid grid-cols-[minmax(0,1fr)] gap-9 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start lg:gap-8">
            <MonthView anchor={selected} selected={selected} today={today} byDay={byDay} drag={drag} onSelect={setSelected} onOpen={open} />
            <div className="space-y-9">
              <Agenda date={selected} items={selectedItems} today={today} drag={drag} onOpen={open} onAdd={() => setModal({ kind: "event", id: null, date: selected })} header={openDay} />
              <MonthList key={selected.slice(0, 7)} anchor={selected} today={today} byDay={byDay} drag={drag} onOpen={open} onSelect={setSelected} />
            </div>
          </div>
        )}
        {view === "week" && (
          <TimeGrid
            days={days}
            byDay={byDay}
            today={today}
            now={now}
            drag={drag}
            onOpen={open}
            onPickSlot={(date, start) => setModal({ kind: "event", id: null, date, start })}
            onOpenDay={(d) => {
              setSelected(d);
              setView("day");
            }}
          />
        )}
        {view === "day" && (
          <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start lg:gap-8">
            <div className="order-2 lg:order-1">
              <TimeGrid
                days={days}
                byDay={byDay}
                today={today}
                now={now}
                drag={drag}
                onOpen={open}
                onPickSlot={(date, start) => setModal({ kind: "event", id: null, date, start })}
              />
            </div>
            <div className="order-1 lg:sticky lg:top-4 lg:order-2">
              <Agenda date={selected} items={selectedItems} today={today} drag={drag} onOpen={open} onAdd={() => setModal({ kind: "event", id: null, date: selected })} />
            </div>
          </div>
        )}
        <p className="mt-6 text-center text-[13px] text-ink-faint">
          {view === "rays" ? "The longer the ray, the busier the day. A tulip means a test. " : ""}
          Drag anything to move it{typeof window !== "undefined" && window.matchMedia?.("(pointer: coarse)").matches ? " (press and hold first)" : ""}.
          {view === "week" || view === "day" ? " Tap an empty time to add an event." : ""}
        </p>
        <button
          type="button"
          onClick={() => setModal({ kind: "plan" })}
          className="press mx-auto mt-4 flex h-12 items-center gap-2 rounded-full bg-card px-6 text-[15px] font-semibold text-ink hover:bg-line-soft sm:hidden"
        >
          <Sparkles className="size-4" />
          Plan my study time
        </button>
      </div>

      {/* The screen is its own layer (for screen transitions), so windows open on the page body, above the tab bar. */}
      {modal.kind !== "none" &&
        createPortal(
          <>
            {modal.kind === "event" && <EventModal event={event} date={modal.date} start={modal.start} onClose={close} />}
            {modal.kind === "study" && <StudyModal block={block} date={modal.date} start={modal.start} onClose={close} />}
            {modal.kind === "plan" && <PlanModal minutesLeft={minutesLeft} replacing={replaceable.length} onPlan={plan} onClose={close} />}
            {modal.kind === "colors" && <ColorsModal onClose={close} />}
            {modal.kind === "sync" && <SyncModal onClose={close} />}
            {modal.kind === "import" && <ImportModal onClose={close} />}
          </>,
          document.body,
        )}
    </div>
  );
}

/** Moving a month keeps the day of the month where it can (Jan 31 → Feb 28). */
function keepDay(from: string, firstOfMonth: string): string {
  const day = Number(from.slice(8, 10));
  const d = parseKey(firstOfMonth);
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  return dateKey(new Date(d.getFullYear(), d.getMonth(), Math.min(day, last)));
}

/** The dates on screen, for the heading's arrows. */
function spanLabel(view: View, selected: string, days: string[]): string {
  const d = parseKey(selected);
  if (view === "month") return String(d.getFullYear());
  if (view === "day") return d.toLocaleDateString(undefined, { month: "long", day: "numeric" });
  const [a, b] = [parseKey(days[0]), parseKey(days[6])];
  return `${a.toLocaleDateString(undefined, { month: "short", day: "numeric" })} to ${b.toLocaleDateString(undefined, a.getMonth() === b.getMonth() ? { day: "numeric" } : { month: "short", day: "numeric" })}`;
}

/** The big words for the month, week and day views, and what they hold. */
function titleFor(view: View, selected: string, days: string[], byDay: Map<string, CalItem[]>): { big: string; rest: string } {
  const d = parseKey(selected);
  const items = days.filter((k) => view !== "month" || k.startsWith(selected.slice(0, 7))).flatMap((k) => byDay.get(k) ?? []);
  const due = items.filter((i) => i.kind === "due" && !i.done);
  const tests = due.filter((i) => isTestTitle(i.title)).length;
  const study = items.reduce((n, i) => n + (i.kind === "study" ? i.end - i.start : 0), 0);
  const parts = [
    due.length ? `${due.length} due` : "Nothing due",
    ...(tests ? [`${tests} ${tests === 1 ? "test" : "tests"}`] : []),
    ...(study ? [`${formatMinutes(study)} of study`] : []),
  ];
  const big = view === "month" ? d.toLocaleDateString(undefined, { month: "long" })
    : view === "day" ? d.toLocaleDateString(undefined, { weekday: "long" })
    : "This week";
  return { big: view === "week" && !days.includes(dateKey(new Date())) ? spanLabel("week", selected, days) : big, rest: parts.join(", ") };
}
