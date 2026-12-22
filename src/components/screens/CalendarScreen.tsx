"use client";

import { Lean } from "../Lean";
import { CalendarPlus, ChevronLeft, ChevronRight, Moon, MoreHorizontal, Palette, Plus, Share2, Sparkles, Timer, Upload } from "lucide-react";
import { useCallback, useEffect, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import {
  addDays, addMonths, dateKey, formatTime, itemsByDay, lateNights, monthGrid, parseKey, planStudyBlocks, planTestPrep,
  toMinutes, toTime, weekDays, weekStart, type CalItem,
} from "@/lib/calendar";
import { dayType } from "@/lib/school";
import { settingsOf } from "@/lib/types";
import { useStore } from "@/lib/store";
import { Blob } from "../Blob";
import { Agenda, MonthView, TimeGrid } from "../calendar/CalendarViews";
import { ColorsModal, EventModal, ImportModal, PlanModal, StudyModal, SyncModal } from "../calendar/CalendarModals";
import { useCalendarDrag, type DropTarget } from "../calendar/useCalendarDrag";
import { useStudied } from "../StudyTimer";
import { Menu, cx } from "../ui";
import type { ScreenProps } from "./types";

type View = "month" | "week" | "day";
const VIEWS: { id: View; label: string }[] = [
  { id: "month", label: "Month" },
  { id: "week", label: "Week" },
  { id: "day", label: "Day" },
];
const VIEW_KEY = "gradepace:calendar-view";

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
    return saved === "week" || saved === "day" ? saved : "month";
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
  const days = view === "month" ? monthGrid(selected) : view === "week" ? weekDays(selected) : [selected];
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
    setSelected((d) => (view === "month" ? keepDay(d, addMonths(d, dir)) : addDays(d, view === "week" ? 7 * dir : dir)));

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
    if (view !== "day") setView("week");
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
    if (blocks.length && view === "month") setView("week");
  };

  // Bedtime: study planned past it on a school night, in what's shown.
  const late = lateNights(byDay, bedtime).filter((l) => l.date >= today);
  const abDay = dayType(selected, settings.rotationAnchor, settings.offDays);

  const title = titleFor(view, selected, days);
  const event = modal.kind === "event" && modal.id ? state.events?.find((e) => e.id === modal.id) ?? null : null;
  const block = modal.kind === "study" && modal.id ? state.studyBlocks?.find((b) => b.id === modal.id) ?? null : null;

  return (
    <div className="pt-4 sm:pt-10">
      <section className="relative">
        <Blob className="-right-28 -top-6 size-[240px] [--blob-opacity:0.6] sm:-right-10 sm:-top-16 sm:size-[380px] sm:[--blob-opacity:0.8]" />
        <div className="rise relative z-20 flex items-end justify-between gap-3">
          <h1 className="display min-w-0 text-[44px] leading-[1.02] sm:text-[76px]"><Lean>
            {title.main} {title.em && <span className="display-em text-accent-ink">{title.em}</span>}
          </Lean></h1>
          <div className="flex shrink-0 items-center gap-1.5 pb-1">
            <button
              type="button"
              onClick={() => setModal({ kind: "plan" })}
              className="press hidden h-10 items-center gap-1.5 rounded-full border border-line bg-card px-3.5 text-sm font-medium text-ink hover:bg-line-soft sm:flex"
            >
              <Sparkles className="size-4 text-accent-ink" />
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
                  className="press flex size-10 items-center justify-center rounded-full border border-line bg-card text-ink-soft hover:bg-line-soft hover:text-ink"
                >
                  <MoreHorizontal className="size-4" />
                </button>
              )}
            />
          </div>
        </div>

        <div className="rise relative mt-5 flex items-center justify-between gap-2" style={{ "--i": 1 } as CSSProperties}>
          <div className="seg flex shrink-0 items-center rounded-full p-1">
            <button type="button" aria-label={`Previous ${view}`} onClick={() => step(-1)} className="press flex size-9 items-center justify-center rounded-full text-ink-soft hover:bg-line-soft hover:text-ink">
              <ChevronLeft className="size-4" />
            </button>
            <button
              type="button"
              onClick={() => setSelected(today)}
              disabled={days.includes(today) && (view !== "month" || selected === today)}
              className="press h-9 rounded-full px-1.5 text-sm font-medium text-ink min-[380px]:px-3 hover:bg-line-soft disabled:text-ink-faint disabled:hover:bg-transparent"
            >
              Today
            </button>
            <button type="button" aria-label={`Next ${view}`} onClick={() => step(1)} className="press flex size-9 items-center justify-center rounded-full text-ink-soft hover:bg-line-soft hover:text-ink">
              <ChevronRight className="size-4" />
            </button>
          </div>

          <div
            role="tablist"
            aria-label="Calendar view"
            className="seg relative flex min-w-0 flex-1 rounded-full p-1 sm:max-w-[206px]"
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
        </div>
      </section>

      <div className="rise relative mt-6" style={{ "--i": 2 } as CSSProperties}>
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
        {view === "month" && (
          <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
            <MonthView anchor={selected} selected={selected} today={today} byDay={byDay} drag={drag} onSelect={setSelected} onOpen={open} />
            <div className="lg:sticky lg:top-4">
              <Agenda
                date={selected}
                items={selectedItems}
                today={today}
                drag={drag}
                onOpen={open}
                onAdd={() => setModal({ kind: "event", id: null, date: selected })}
                header={
                  <button type="button" onClick={() => setView("day")} className="press h-9 rounded-full px-3 text-sm font-medium text-ink-soft hover:bg-line-soft hover:text-ink">
                    Open day
                  </button>
                }
              />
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
          <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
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
        <p className="mt-3 text-center text-xs text-ink-faint">
          Drag anything to move it{typeof window !== "undefined" && window.matchMedia?.("(pointer: coarse)").matches ? " (press and hold first)" : ""}. Tap an empty time to add an event.
        </p>
        <button
          type="button"
          onClick={() => setModal({ kind: "plan" })}
          className="press mx-auto mt-3 flex h-11 items-center gap-2 rounded-full border border-line bg-card px-5 text-sm font-medium text-ink hover:bg-line-soft sm:hidden"
        >
          <Sparkles className="size-4 text-accent-ink" />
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

function titleFor(view: View, selected: string, days: string[]): { main: string; em?: string } {
  const d = parseKey(selected);
  if (view === "month") return { main: d.toLocaleDateString(undefined, { month: "long" }), em: String(d.getFullYear()) };
  if (view === "day") return { main: d.toLocaleDateString(undefined, { weekday: "long" }), em: d.toLocaleDateString(undefined, { month: "short", day: "numeric" }) };
  const a = parseKey(days[0]);
  const b = parseKey(days[6]);
  const sameMonth = a.getMonth() === b.getMonth();
  return {
    main: a.toLocaleDateString(undefined, { month: "short", day: "numeric" }),
    em: `to ${b.toLocaleDateString(undefined, sameMonth ? { day: "numeric" } : { month: "short", day: "numeric" })}`,
  };
}
