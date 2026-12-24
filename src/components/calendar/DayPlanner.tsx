"use client";

import { ChevronDown, Moon, Plus } from "lucide-react";
import { useState, type CSSProperties, type ReactNode } from "react";
import { formatTime, isMovable, toTime, type CalItem, type TimedItem } from "@/lib/calendar";
import { bedMinute, dayLine, minutesFor, todosFor, type ClassItem, type Slot, type Todo } from "@/lib/dayPlan";
import { parseFocusState, scheduleWindow } from "@/lib/focus";
import { formatMinutes } from "@/lib/insights";
import type { Course } from "@/lib/types";
import { FOCUS_KEY } from "../ScheduledFocus";
import { RaysIcon } from "../symbols";
import { TodoRow } from "../Todo";
import { Collapse, Modal, cx } from "../ui";
import type { useCalendarDrag } from "./useCalendarDrag";

type Drag = ReturnType<typeof useCalendarDrag>;

/** "7 PM", "7:25 AM": no ":00" to read past. */
const short = (m: number) => formatTime(toTime(Math.min(m, 24 * 60 - 1))).replace(/:00(?=\s|$)/, "");
const minuteOf = (t: number) => {
  const d = new Date(t);
  return d.getHours() * 60 + d.getMinutes();
};

/** Focus times that repeat, on this day. */
function focusOn(day: Date): { id: string; start: number; end: number }[] {
  if (typeof window === "undefined") return [];
  return parseFocusState(localStorage.getItem(FOCUS_KEY)).schedules.filter((s) => s.on).flatMap((s) => {
    const w = scheduleWindow(s, day);
    return w ? [{ id: s.id, start: minuteOf(w.startsAt), end: minuteOf(w.endsAt) }] : [];
  });
}

/**
 * One day, planned like a student would: first what has to get done, then the day
 * from top to bottom, with school as one block and the free time in between
 * waiting to be used.
 */
export function DayPlanner({ day, date, items, courses, today, now, bedtime, drag, onOpen, onOpenTodo, onFree, onFit, canFit }: {
  /** `YYYY-MM-DD` and the same day as a Date. */
  day: string;
  date: Date;
  items: CalItem[];
  courses: Course[];
  today: string;
  now: Date;
  bedtime?: string;
  drag: Drag;
  onOpen: (item: CalItem) => void;
  onOpenTodo: (todo: Todo) => void;
  /** Tapped some free time. */
  onFree: (start: number, end: number) => void;
  /** Puts the list into the free time. */
  onFit: () => void;
  canFit: boolean;
}) {
  const isToday = day === today;
  const nowMin = isToday ? now.getHours() * 60 + now.getMinutes() : undefined;
  const todos = todosFor(courses, day, now);
  const left = todos.filter((t) => !t.done).length;
  const line = dayLine({ items, nowMin, bedtime, focus: focusOn(date) });
  const allDay = items.filter((i) => i.kind === "event" && i.start === null);
  // The sun sits just above the first thing that isn't over yet.
  const nowAt = nowMin === undefined ? -1 : line.findIndex((s) => s.end > nowMin);
  const bed = bedMinute(bedtime);

  return (
    <div className="mx-auto grid max-w-2xl grid-cols-[minmax(0,1fr)] gap-10 rail:max-w-none rail:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] rail:items-start rail:gap-8 lg:gap-14">
      <section aria-label="To do">
        <Heading title="To do" note={todos.length === 0 ? undefined : left === 0 ? "All done" : `${left} left`} />
        {todos.length === 0 ? (
          <p className="mt-3 border-t-2 border-line pt-3.5 text-[16px] text-ink-soft">
            {day < today ? "Nothing was due." : "Nothing due today or tomorrow. The day is yours."}
          </p>
        ) : (
          <ul className="arrive mt-3 divide-y-2 divide-line border-t-2 border-line">
            {todos.map((t) => (
              <li key={t.key}>
                <TodoRow todo={t} today={today} when={t.date === day ? (isToday ? "Today" : "Due") : isToday ? "Tomorrow" : "Next day"} onOpen={() => onOpenTodo(t)} />
              </li>
            ))}
          </ul>
        )}
        {canFit && (
          <button type="button" onClick={onFit} className="press mt-4 h-12 w-full rounded-full bg-card text-[16px] font-semibold text-ink ring-1 ring-line hover:bg-line-soft">
            Fit these into my {isToday ? "evening" : "day"}
          </button>
        )}
      </section>

      <section aria-label="The day, hour by hour" data-drop-date={day}>
        <Heading title={isToday ? "Your day" : "The day"} />
        {allDay.map((i) => (
          <button key={i.id} type="button" onClick={() => onOpen(i)} className="cal-tint whole mt-3 block min-h-11 w-full rounded-2xl px-4 py-2.5 text-left text-[15px] leading-snug font-semibold"
            style={{ "--h": i.hue, background: "var(--cal-bg)", color: "var(--cal-ink)" } as CSSProperties}>
            {i.title}, all day
          </button>
        ))}
        <ol className="day-line arrive relative mt-4">
          {line.map((s, i) => {
            const past = nowMin !== undefined && s.end <= nowMin;
            const on = nowMin !== undefined && s.kind !== "free" && s.start <= nowMin && s.end > nowMin;
            return (
              <li key={s.kind === "item" ? `${s.item.kind}-${s.item.id}` : `${s.kind}-${s.kind === "free" ? i : s.start}`}>
                {i === nowAt && !on && <NowRow minute={nowMin!} />}
                <Row start={s.start} past={past} on={on} quiet={s.kind === "free"}>
                  <SlotBody slot={s} nowMin={on ? nowMin : undefined} day={day} drag={drag} onOpen={onOpen} onFree={onFree} />
                </Row>
              </li>
            );
          })}
          <li>
            {nowMin !== undefined && nowAt < 0 && <NowRow minute={nowMin} />}
            <Row start={bed} quiet>
              <p className="flex h-11 items-center gap-2.5 text-[15px] text-ink-soft">
                <Moon className="size-[18px]" aria-hidden />
                {bedtime ? "Bedtime" : "Wind down"}
              </p>
            </Row>
          </li>
        </ol>
      </section>
    </div>
  );
}

function Heading({ title, note }: { title: string; note?: string }) {
  return (
    <div className="flex items-end justify-between gap-3">
      <h2 className="poster text-[34px] leading-none">{title}</h2>
      {note && <span key={note} className="swap-in text-[15px] font-semibold text-ink-soft">{note}</span>}
    </div>
  );
}

/** A time on the left, the line of the day, and what happens then. */
function Row({ start, past, on, quiet, children }: { start: number; past?: boolean; on?: boolean; quiet?: boolean; children: ReactNode }) {
  const [clock, half] = short(start).split(/\s/);
  return (
    <div className={cx("day-row", past && "is-past", on && "is-on", quiet && "is-quiet")}>
      <span className="pt-[13px] text-right text-[15px] font-semibold leading-none tabular-nums">
        {clock}
        {half && <span className="ml-0.5 text-[11px] font-medium text-ink-soft">{half}</span>}
      </span>
      <span aria-hidden className="day-dot" />
      <div className="min-w-0 pb-2">{children}</div>
    </div>
  );
}

function NowRow({ minute }: { minute: number }) {
  return (
    <div className="day-row is-now" aria-label={`Now, ${short(minute)}`}>
      <span className="text-right text-[13px] font-semibold leading-none text-accent-mark">Now</span>
      <span aria-hidden className="day-sun cal-today" />
      <span className="h-[2px] rounded-full bg-accent-mark/35" />
    </div>
  );
}

/** Longer things are taller, up to a point, so the day keeps its shape without a wall of empty hours. */
const height = (s: Slot) => Math.round(Math.max(s.kind === "free" ? 48 : 58, Math.min(s.kind === "free" ? 78 : 112, 34 + (s.end - s.start) * 0.42)));

function SlotBody({ slot: s, nowMin, day, drag, onOpen, onFree }: {
  slot: Slot;
  /** Set while it's happening. */
  nowMin?: number;
  day: string;
  drag: Drag;
  onOpen: (item: CalItem) => void;
  onFree: (start: number, end: number) => void;
}) {
  const left = nowMin === undefined ? null : `${formatMinutes(s.end - nowMin)} left`;
  if (s.kind === "free") {
    return (
      <button
        type="button"
        onClick={() => onFree(s.start, s.end)}
        // Dropping something here gives it the time under your finger.
        data-drop-date={day}
        data-drop-start={s.start}
        data-drop-hours={(s.end - s.start) / 60}
        className="press group flex w-full items-center justify-between gap-3 rounded-[18px] pl-0.5 text-left text-[15px] text-ink-soft"
        style={{ height: height(s) }}
        aria-label={`Free from ${short(s.start)} to ${short(s.end)}. Add something.`}
      >
        <span>Free for {formatMinutes(s.end - s.start)}</span>
        <span className="grid size-9 place-items-center rounded-full bg-card text-ink ring-1 ring-line"><Plus className="size-[18px]" /></span>
      </button>
    );
  }
  if (s.kind === "school") return <School classes={s.classes} start={s.start} end={s.end} nowMin={nowMin} onOpen={onOpen} />;
  if (s.kind === "focus") {
    return (
      <div className="focus-card flex items-center gap-3 rounded-[18px] px-4" style={{ minHeight: height(s) }}>
        <RaysIcon className="size-6 shrink-0 text-accent" />
        <span className="min-w-0">
          <span className="block text-[17px] font-semibold leading-snug">Focus time</span>
          <span className="whole block text-[14px] leading-snug opacity-80">{left ?? `Until ${short(s.end)}, apps blocked`}</span>
        </span>
      </div>
    );
  }
  const it = s.item;
  return (
    <button
      type="button"
      {...(isMovable(it) ? drag.handle(it, it.title) : {})}
      onClick={() => !drag.justDragged() && onOpen(it)}
      className="cal-tint press flex w-full touch-manipulation select-none flex-col justify-center rounded-[18px] px-4 py-2 text-left [-webkit-touch-callout:none]"
      style={{ "--h": it.hue, minHeight: height(s), background: "var(--cal-bg)", color: "var(--cal-ink)" } as CSSProperties}
    >
      <span className="whole block w-full text-[17px] font-semibold leading-snug tracking-[-0.01em]">{titleOf(it)}</span>
      <span className="whole block w-full text-[14px] leading-snug opacity-80">{left ?? detailOf(it)}</span>
    </button>
  );
}

const titleOf = (i: TimedItem) => (i.kind === "study" ? i.prepFor ?? `Study ${i.title}` : i.title);
function detailOf(i: TimedItem): string {
  if (i.kind === "study") return `${i.prepFor ? `Study ${i.title}, ` : ""}${i.end - i.start} min`;
  if (i.kind === "event" && i.external) return `Until ${short(i.end)}, your calendar`;
  return `Until ${short(i.end)}${i.kind === "class" && i.room ? `, ${roomText(i.room)}` : ""}`;
}
const roomText = (room: string) => (/^\d/.test(room) ? `room ${room}` : room);

/** The school day in one block. It says what's on now, and opens to show every period. */
function School({ classes, start, end, nowMin, onOpen }: { classes: ClassItem[]; start: number; end: number; nowMin?: number; onOpen: (item: CalItem) => void }) {
  const [open, setOpen] = useState(false);
  const cur = nowMin === undefined ? undefined : classes.find((c) => c.start <= nowMin && c.end > nowMin);
  const next = nowMin === undefined ? undefined : classes.find((c) => c.start > nowMin);
  return (
    <div className="surface !rounded-[18px]">
      <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)} className="flex w-full items-center gap-3 px-4 py-3 text-left">
        <span className="min-w-0 flex-1">
          <span className="whole block text-[17px] font-semibold leading-snug tracking-[-0.01em]">{cur ? cur.title : "School"}</span>
          <span className="whole block text-[14px] leading-snug text-ink-soft">
            {cur ? `Until ${short(cur.end)}${next ? `, then ${next.title}` : ""}`
              : next && nowMin !== undefined ? `${next.title} at ${short(next.start)}${next.room ? `, ${roomText(next.room)}` : ""}`
              : `Until ${short(end)}, ${classes.length} ${classes.length === 1 ? "class" : "classes"}`}
          </span>
          {/* The whole school day at a glance, one color per class. */}
          <span aria-hidden className="mt-2.5 flex h-2 gap-[3px]">
            {classes.map((c) => (
              <span key={c.id} className="cal-tint rounded-full" style={{ "--h": c.hue, background: "var(--cal-dot)", flexGrow: Math.max(10, c.end - c.start), opacity: nowMin !== undefined && c.end <= nowMin ? 0.3 : 1 } as CSSProperties} />
            ))}
          </span>
        </span>
        <ChevronDown aria-hidden className={cx("size-5 shrink-0 text-ink-faint transition-transform duration-300", open && "rotate-180")} />
      </button>
      <Collapse open={open}>
        <ul className="px-4 pb-2">
          {classes.map((c) => (
            <li key={c.id} className="border-t border-line">
              <button type="button" onClick={() => onOpen(c)} className="flex w-full items-center gap-3 py-2.5 text-left">
                <span aria-hidden className="cal-tint size-3 shrink-0 rounded-full" style={{ "--h": c.hue, background: "var(--cal-dot)" } as CSSProperties} />
                <span className="min-w-0 flex-1">
                  <span className={cx("whole block text-[16px] leading-snug", c === cur ? "font-semibold" : "font-medium")}>{c.title}</span>
                  <span className="whole block text-[14px] leading-snug text-ink-soft">{short(c.start)}{c.room ? `, ${roomText(c.room)}` : ""}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </Collapse>
      <span className="sr-only">{`School runs from ${short(start)} to ${short(end)}.`}</span>
    </div>
  );
}

/** Tapped some free time: pick something from the list and it gets a study block, or add anything else. */
export function FreeTimeSheet({ start, end, todos, onPick, onOther, onClose }: {
  start: number;
  end: number;
  todos: Todo[];
  onPick: (todo: Todo, minutes: number) => void;
  onOther: () => void;
  onClose: () => void;
}) {
  return (
    <Modal poster title={`Free at ${short(start)}`} subtitle={`You have ${formatMinutes(end - start)}. What do you want to do?`} onClose={onClose}>
      <ul className="divide-y-2 divide-line border-y-2 border-line">
        {todos.map((t) => {
          const minutes = Math.min(minutesFor(t), end - start);
          return (
            <li key={t.key}>
              <button type="button" onClick={() => onPick(t, minutes)} className="press flex w-full items-center gap-3.5 py-3 text-left">
                <span aria-hidden className="cal-tint size-3 shrink-0 rounded-full" style={{ "--h": t.hue, background: "var(--cal-dot)" } as CSSProperties} />
                <span className="min-w-0 flex-1">
                  <span className="whole block text-[17px] font-semibold leading-snug tracking-[-0.01em]">{t.test ? `Study for ${t.title}` : t.title}</span>
                  <span className="whole block text-[14px] leading-snug text-ink-soft">{t.of ?? t.course}</span>
                </span>
                <span className="shrink-0 text-[15px] font-semibold text-ink-soft">{minutes} min</span>
              </button>
            </li>
          );
        })}
        <li>
          <button type="button" onClick={onOther} className="press flex w-full items-center gap-3 py-3.5 text-left text-[17px] font-semibold tracking-[-0.01em]">
            <Plus className="-ml-1 size-5 shrink-0" aria-hidden />
            Something else
          </button>
        </li>
      </ul>
    </Modal>
  );
}
