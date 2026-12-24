"use client";

import { CalendarPlus, ChevronLeft, ChevronRight, Moon, MoreHorizontal, Palette, Plus, Share2, Sparkles, Upload } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import {
  addDays, addMonths, dateKey, formatTime, itemsByDay, lateNights, monthGrid, parseKey, planStudyBlocks, planTestPrep,
  toMinutes, toTime, weekDays, weekStart, type CalItem,
} from "@/lib/calendar";
import { fitTodos, todosFor, type Todo } from "@/lib/dayPlan";
import { dayType } from "@/lib/school";
import { settingsOf } from "@/lib/types";
import { useAccount } from "@/lib/account";
import { useExternalCalendar } from "@/lib/externalCalendar";
import { useStore } from "@/lib/store";
import { useShort } from "@/lib/useShort";
import { formatMinutes } from "@/lib/insights";
import { dayRays, isTestTitle, weekHeadline } from "@/lib/weekRays";
import { Agenda, MonthList, MonthView } from "../calendar/CalendarViews";
import { ColorsModal, EventModal, ExternalEventModal, ImportModal, PlanModal, StudyModal, SyncModal } from "../calendar/CalendarModals";
import { DayPlanner, FreeTimeSheet } from "../calendar/DayPlanner";
import { useCalendarDrag, type DropTarget } from "../calendar/useCalendarDrag";
import { FitTitle } from "../scene/HomeScene";
import { SkyBand } from "../scene/SkyBand";
import { useSize } from "../scene/useLive";
import { WeekSun, sunHeight } from "../scene/WeekSun";
import { useStudied } from "../StudyTimer";
import { Menu, cx } from "../ui";
import type { ScreenProps } from "./types";

type View = "rays" | "month" | "day";
const VIEWS: { id: View; label: string }[] = [
  { id: "rays", label: "Week" },
  { id: "month", label: "Month" },
  { id: "day", label: "Day" },
];
const VIEW_KEY = "gradepace:calendar";

type CalModal =
  | { kind: "none" }
  | { kind: "event"; id: string | null; date: string; start?: number }
  | { kind: "study"; id: string | null; date: string; start?: number }
  | { kind: "plan" }
  | { kind: "free"; start: number; end: number }
  | { kind: "colors" }
  | { kind: "sync" }
  | { kind: "import" }
  | { kind: "external"; item: Extract<CalItem, { kind: "event" }> };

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
  const { state: saved } = store;
  // Your Google (or Apple / Outlook) calendar, if connected: shown read-only and planned around.
  const account = useAccount();
  const external = useExternalCalendar(account.mode === "account", account.user?.email);
  const state = external.events.length ? { ...saved, external: external.events } : saved;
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
      if (item.kind === "class" || (item.kind === "event" && item.external)) return;
      if (item.kind === "due") store.updateAssignment(item.courseId, item.id, { dueDate: target.date });
      else if (item.kind === "step") {
        const a = saved.courses.find((c) => c.id === item.courseId)?.assignments.find((x) => x.id === item.assignmentId);
        if (a) store.updateAssignment(item.courseId, a.id, { steps: a.steps?.map((st) => (st.id === item.id ? { ...st, date: target.date } : st)) });
      }
      else if (item.kind === "event") store.moveEvent(item.id, item.date, target.date, timedTarget ? toTime(target.minutes!) : undefined);
      else store.updateStudyBlock(item.id, { date: target.date, ...(timedTarget ? { start: toTime(target.minutes!) } : {}) });
      setSelected(target.date);
    },
    [store, saved.courses],
  );
  const drag = useCalendarDrag(onDrop);

  const open = (item: CalItem) => {
    if (item.kind === "due") {
      const assignment = state.courses.find((c) => c.id === item.courseId)?.assignments.find((a) => a.id === item.id);
      if (assignment) p.openModal({ kind: "assignment", courseId: item.courseId, assignment });
    } else if (item.kind === "step") {
      const assignment = state.courses.find((c) => c.id === item.courseId)?.assignments.find((a) => a.id === item.assignmentId);
      if (assignment) p.openModal({ kind: "assignment", courseId: item.courseId, assignment });
    } else if (item.kind === "class") p.navigate({ screen: "course", courseId: item.courseId });
    else if (item.kind === "event" && item.external) setModal({ kind: "external", item });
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
  const plan = (window: { start: number; end: number }, prep: boolean) => {
    const replacing = new Set(replaceable.map((b) => b.id));
    const kept = (state.studyBlocks ?? []).filter((b) => !replacing.has(b.id));
    const busyWith = (blocks: typeof kept, to: string) => itemsByDay({ ...state, studyBlocks: blocks }, today, to, now);
    // A little before each test first, then the week's hours around it.
    const before = prep ? planTestPrep({ courses: state.courses, now, busy: busyWith(kept, addDays(today, 14)), window, bedtime, existing: kept }) : [];
    const minutes = (id: string) => before.filter((b) => b.courseId === id && b.date <= sunday).reduce((n, b) => n + b.minutes, 0);
    const remaining = new Map(p.plan.allocations.map((a) => [a.courseId, Math.max(0, a.hours * 60 - (studied.get(a.courseId) ?? 0) - minutes(a.courseId))]));
    const busy = busyWith([...kept, ...before.map((b, i) => ({ ...b, id: `prep-${i}` }))], sunday);
    const blocks = [...before, ...planStudyBlocks({ remaining, now, busy, window, bedtime })];
    store.clearPlannedBlocks([...replacing]);
    store.addStudyBlocks(blocks);
    if (view === "month") setView("rays");
    setSelected(today);
    return blocks.length;
  };

  // The day's list, put into its free time.
  const todos = view === "day" ? todosFor(state.courses, selected, now) : [];
  const fits = view === "day" && selected >= today
    ? fitTodos(todos, selected, itemsByDay(state, selected, selected, now), state.studyBlocks ?? [], now, bedtime)
    : [];
  const openTodo = (t: Todo) => {
    const assignment = state.courses.find((c) => c.id === t.courseId)?.assignments.find((a) => a.id === t.assignmentId);
    if (assignment) p.openModal({ kind: "assignment", courseId: t.courseId, assignment });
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
  const short = useShort();
  // Too short to stack the sun under the heading, so it stands beside it.
  const beside = short !== null && view === "rays" ? Math.round(Math.min(size.w * 0.3, short - 192)) : 0;
  const words = beside ? size.w - beside * 2.05 - 10 : undefined;
  const horizon = size.h === 0 ? 0 : beside ? Math.max(size.h + 14, beside + 60) : size.h + (view === "rays" ? sunHeight(size.w) : 24);
  const big = short === null ? (size.w >= 560 ? 124 : 100) : Math.min(124, short * 0.17);

  const touch = typeof window !== "undefined" && window.matchMedia?.("(pointer: coarse)").matches;

  // Swipe the picture sideways for the next or last week, month or day.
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
          if (!from_) return;
          const [dx, dy] = [e.changedTouches[0].clientX - from_.x, e.changedTouches[0].clientY - from_.y];
          if (Math.abs(dx) > 56 && Math.abs(dx) > Math.abs(dy) * 1.8) step(dx < 0 ? 1 : -1);
        }}
      >
        {view === "rays"
          ? <WeekSun rays={rays} today={today} selected={selected} horizon={horizon} column={head} beside={beside} onSelect={setSelected} />
          // On today's page the sun stands where the day is: low on the left in the morning, across by night.
          : <SkyBand horizon={horizon} column={head} sunAt={view === "day" && selected === today ? Math.min(0.9, Math.max(0.1, 0.1 + ((nowMin - 360) / 900) * 0.8)) : undefined} />}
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
                  <span className="max-[350px]:sr-only">Add</span>
                </button>
              )}
            />
            <Menu
              label="Calendar options"
              items={[
                { label: "Import a schedule", hint: "Practice, games, work or club (.ics)", icon: <Upload className="size-4" />, onSelect: () => setModal({ kind: "import" }) },
                { label: "Class colors", icon: <Palette className="size-4" />, onSelect: () => setModal({ kind: "colors" }) },
                { label: "Google & Apple Calendar", hint: external.status === "on" ? "Connected" : "Show yours here, or add GradePace there", icon: <Share2 className="size-4" />, onSelect: () => setModal({ kind: "sync" }) },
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

        <h1 className="rise flex min-h-[136px] flex-col justify-center sm:min-h-[164px] short:min-h-0 short:py-3" style={{ maxWidth: words }}>
          <span className="block max-w-3xl"><FitTitle text={title.big} max={big} maxHeight={big} /></span>
          <span className="whole mt-1.5 block text-[18px] font-semibold leading-tight tracking-[-0.01em] sm:text-[21px] short:text-[17px]">{title.rest}</span>
        </h1>

        <div className="rise relative flex items-center gap-2" style={{ "--i": 1, maxWidth: words } as CSSProperties}>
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

      <div className="rise relative z-10" style={{ "--i": 2, marginTop: beside ? horizon - size.h + 100 : view === "rays" ? sunHeight(size.w) + 104 : 104 } as CSSProperties}>
        {(late.length > 0 || abDay) && (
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
          </div>
        )}
        {view === "rays" && (
          <div className="mx-auto max-w-2xl">
            <Agenda date={selected} items={selectedItems} today={today} drag={drag} onOpen={open} onAdd={() => setModal({ kind: "event", id: null, date: selected })} onOpenDay={() => setView("day")} header={openDay} />
          </div>
        )}
        {view === "month" && (
          <div className="grid grid-cols-[minmax(0,1fr)] gap-9 min-[1100px]:grid-cols-[minmax(0,1fr)_340px] min-[1100px]:items-start min-[1100px]:gap-8">
            <MonthView anchor={selected} selected={selected} today={today} byDay={byDay} drag={drag} onSelect={setSelected} onOpen={open} />
            <div className="space-y-9">
              <Agenda date={selected} items={selectedItems} today={today} drag={drag} onOpen={open} onAdd={() => setModal({ kind: "event", id: null, date: selected })} onOpenDay={() => setView("day")} header={openDay} />
              <MonthList key={selected.slice(0, 7)} anchor={selected} today={today} byDay={byDay} drag={drag} onOpen={open} onSelect={setSelected} />
            </div>
          </div>
        )}
        {view === "day" && (
          <DayPlanner
            key={selected} day={selected} date={parseKey(selected)} items={selectedItems} courses={state.courses} today={today} now={now} bedtime={bedtime} drag={drag}
            onOpen={open} onOpenTodo={openTodo} onFree={(start, end) => setModal({ kind: "free", start, end })}
            canFit={fits.length > 0} onFit={() => store.addStudyBlocks(fits)}
          />
        )}
        {view !== "day" && (
          <button
            type="button"
            onClick={() => setModal({ kind: "plan" })}
            className="press mx-auto mt-8 flex h-12 w-full max-w-md items-center justify-center gap-2 rounded-full bg-card px-6 text-[16px] font-semibold text-ink ring-1 ring-line hover:bg-line-soft"
          >
            <Sparkles className="size-4" />
            Plan my study time
          </button>
        )}
        <p className="mt-5 text-center text-[13px] text-ink-faint">
          {view === "rays" ? "The longer the ray, the busier the day. A tulip means a test." : `${touch ? "Press and hold" : "Drag"} anything to move it.`}
        </p>
      </div>

      {/* The screen is its own layer (for screen transitions), so windows open on the page body, above the tab bar. */}
      {modal.kind !== "none" &&
        createPortal(
          <>
            {modal.kind === "event" && <EventModal event={event} date={modal.date} start={modal.start} onClose={close} />}
            {modal.kind === "study" && <StudyModal block={block} date={modal.date} start={modal.start} onClose={close} />}
            {modal.kind === "plan" && (
              <PlanModal budget={p.budget} setBudget={p.setBudget} allocations={p.plan.allocations} minutesLeft={minutesLeft} replacing={replaceable.length} onPlan={plan} onClose={close} />
            )}
            {modal.kind === "free" && (
              <FreeTimeSheet
                start={modal.start} end={modal.end} todos={todos.filter((t) => !t.done && !(t.test && t.date === selected))} onClose={close}
                onPick={(t, minutes) => {
                  store.addStudyBlocks([{ courseId: t.courseId, date: selected, start: toTime(modal.start), minutes, prepFor: t.assignmentId }]);
                  close();
                }}
                onOther={() => setModal({ kind: "event", id: null, date: selected, start: modal.start })}
              />
            )}
            {modal.kind === "colors" && <ColorsModal onClose={close} />}
            {modal.kind === "sync" && <SyncModal onClose={close} />}
            {modal.kind === "import" && <ImportModal onClose={close} />}
            {modal.kind === "external" && <ExternalEventModal item={modal.item} provider={external.provider} onClose={close} />}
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

/** The big words for the month and day views, and what they hold. */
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
  return { big: d.toLocaleDateString(undefined, view === "month" ? { month: "long" } : { weekday: "long" }), rest: parts.join(", ") };
}
