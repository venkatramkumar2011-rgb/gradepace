"use client";

import { BookOpen, Plus } from "lucide-react";
import { useState, type CSSProperties, type ReactNode } from "react";
import { formatTime, isMovable, isTimed, monthGrid, parseKey, toTime, type CalItem } from "@/lib/calendar";
import { isTestTitle } from "@/lib/weekRays";
import { FlowerIcon } from "../symbols";
import { CheckCircle, Mark, useToggleDone } from "../Todo";
import { cx } from "../ui";
import type { useCalendarDrag } from "./useCalendarDrag";

type Drag = ReturnType<typeof useCalendarDrag>;
type Open = (item: CalItem) => void;

const tint = (hue: number) => ({ "--h": hue }) as CSSProperties;
const draggable = "touch-manipulation select-none [-webkit-touch-callout:none]";

/** One line about an item: when it is and what it's worth. */
export function itemDetail(i: CalItem): string {
  if (i.kind === "due") {
    const worth = i.weight !== null ? `, ${i.weight < 1 ? i.weight.toFixed(1) : Math.round(i.weight * 10) / 10}% of grade` : "";
    return `${i.done ? "Done" : "Due"} · ${i.courseName}${worth}`;
  }
  if (i.kind === "step") return `${i.done ? "Done" : "Step"} · ${i.parentTitle}`;
  const time = isTimed(i) ? `${formatTime(toTime(i.start))} – ${formatTime(toTime(i.end))}` : "All day";
  if (i.kind === "class") return `Class · ${time}${i.room ? ` · Room ${i.room}` : ""}${i.dayType ? ` · ${i.dayType} day` : ""}`;
  if (i.kind === "study") return `Study · ${time}`;
  return `${time}${i.repeating ? " · repeats" : ""}`;
}

const label = (i: CalItem) => (i.kind === "study" ? (i.prepFor ? `Study: ${i.prepFor}` : `Study ${i.title}`) : i.title);
const isDone = (i: CalItem) => (i.kind === "due" || i.kind === "step") && i.done;
/** Drag handlers for things that can move; nothing for class times. */
const handleFor = (drag: Drag, it: CalItem) => (isMovable(it) ? drag.handle(it, label(it)) : {});

// ---------- month ----------

/** What the month shows: class times repeat every school day, so they stay out. */
export const monthItems = (items: CalItem[] | undefined) => (items ?? []).filter((i) => i.kind !== "class");
const hasTest = (items: CalItem[]) => items.some((i) => i.kind === "due" && isTestTitle(i.title));

/** The whole month at a glance: every day with what's on it by name, today as a little sun, a flower on test days. */
export function MonthView({ anchor, selected, today, byDay, drag, onSelect, onOpen }: {
  anchor: string;
  selected: string;
  today: string;
  byDay: Map<string, CalItem[]>;
  drag: Drag;
  onSelect: (date: string) => void;
  onOpen: Open;
}) {
  const month = anchor.slice(0, 7);
  const grid = monthGrid(anchor);
  // Six weeks only when the month needs them.
  const days = grid.slice(35).some((d) => d.startsWith(month)) ? grid : grid.slice(0, 35);
  const names = days.slice(0, 7).map((d) => parseKey(d).toLocaleDateString(undefined, { weekday: "short" }));
  return (
    <div className="-mx-3 sm:mx-0">
      <div className="grid grid-cols-7">
        {names.map((n) => (
          <div key={n} className="pb-2 text-center text-[13px] font-semibold text-ink-soft">
            <span className="sm:hidden">{n.slice(0, 1)}</span>
            <span className="hidden sm:inline">{n}</span>
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7">
        {days.map((d) => {
          const items = monthItems(byDay.get(d));
          const inMonth = d.startsWith(month);
          const isToday = d === today;
          const isSel = d === selected;
          return (
            <div
              key={d}
              data-drop-date={d}
              role="button"
              tabIndex={0}
              aria-label={`${parseKey(d).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}, ${items.length ? items.map((i) => i.title).join(", ") : "nothing"}`}
              aria-pressed={isSel}
              onClick={() => onSelect(d)}
              onKeyDown={(e) => e.target === e.currentTarget && (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onSelect(d))}
              className={cx(
                "relative flex min-h-[92px] min-w-0 cursor-pointer flex-col gap-[3px] border-t-2 border-line px-[2px] pb-1.5 pt-1.5 text-left outline-none transition-colors sm:min-h-[124px] sm:px-1.5",
                isSel ? "cal-sel" : "hover:bg-card/60",
                !inMonth && "opacity-45",
                "focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus",
              )}
            >
              <span className="relative mb-0.5 flex h-8 items-center justify-center sm:justify-start sm:pl-1">
                <span className={cx("poster relative flex size-8 items-center justify-center text-[21px] leading-none sm:text-[24px]", isToday ? "cal-today" : d < today && inMonth ? "text-ink-soft" : "text-ink")}>
                  {parseKey(d).getDate()}
                </span>
                {hasTest(items) && <FlowerIcon className="absolute right-0 top-0 size-3.5 text-bloom sm:right-1 sm:top-1.5 sm:size-4" />}
              </span>
              {items.slice(0, 3).map((it, i) => (
                <button
                  key={`${it.kind}-${it.id}`}
                  type="button"
                  tabIndex={-1}
                  {...handleFor(drag, it)}
                  aria-label={`${label(it)}, ${parseKey(it.date).toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" })}, ${itemDetail(it)}`}
                  onClick={(e) => {
                    if (drag.justDragged()) return e.stopPropagation();
                    // On a phone the names are too small to aim for: a tap picks the day, and its list opens below.
                    if (window.matchMedia("(max-width: 639px)").matches) return;
                    e.stopPropagation();
                    onOpen(it);
                  }}
                  className={cx(
                    "cal-tint block w-full min-w-0 overflow-hidden whitespace-nowrap rounded-[5px] px-[3px] py-[2.5px] text-left text-[10px] font-semibold leading-[1.15] tracking-[-0.02em] sm:rounded-md sm:px-1.5 sm:py-[3px] sm:text-[12px] sm:tracking-normal",
                    draggable,
                    isDone(it) && "line-through opacity-60",
                    i === 2 && items.length > 3 && "max-sm:hidden",
                  )}
                  style={{ ...tint(it.hue), background: "var(--cal-bg)", color: "var(--cal-ink)" }}
                  title={`${it.title}: ${itemDetail(it)}`}
                >
                  {isTimed(it) && it.kind === "event" && (
                    <span className="mr-1 hidden opacity-75 sm:inline">{formatTime(toTime(it.start)).replace(/:00|\s/g, "").toLowerCase()}</span>
                  )}
                  {it.kind === "study" && <BookOpen className="mr-1 hidden size-3 align-[-2px] sm:inline" />}
                  {it.title}
                </button>
              ))}
              {items.length > 3 && (
                <span className="px-[3px] text-[10px] font-semibold text-ink-soft sm:px-1.5 sm:text-[12px]">
                  <span className="sm:hidden">+{items.length - 2}</span>
                  <span className="hidden sm:inline">+{items.length - 3} more</span>
                </span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ---------- lists ----------

/** One thing on a day: a check for work, a flower for a test, a dot for the rest; what it is, and when or how much it counts. */
function ItemRow({ item: it, today, drag, onOpen }: { item: CalItem; today: string; drag: Drag; onOpen: Open }) {
  const done = isDone(it);
  const toggle = useToggleDone();
  const test = it.kind === "due" && isTestTitle(it.title);
  return (
    <div className="flex items-center gap-1 py-2.5">
      {(it.kind === "due" || it.kind === "step") && !(test && !done && it.date > today) ? (
        <CheckCircle
          done={done} hue={it.hue} label={`${it.title}, ${done ? "done" : "not done"}`}
          onToggle={() => (it.kind === "step" ? toggle(it.courseId, it.assignmentId, it.id) : toggle(it.courseId, it.id))}
        />
      ) : <Mark hue={it.hue} test={test} />}
      <button
        type="button"
        {...handleFor(drag, it)}
        aria-label={`${label(it)}, ${parseKey(it.date).toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" })}, ${itemDetail(it)}`}
        onClick={() => !drag.justDragged() && onOpen(it)}
        className={cx("flex min-w-0 flex-1 items-center gap-3.5 py-0.5 text-left", draggable)}
      >
        <span className="min-w-0 flex-1">
          <span className={cx("strike block truncate text-[17px] font-semibold leading-snug tracking-[-0.01em]", done && "is-done")}><span>{label(it)}</span></span>
          <span className="block truncate text-[14px] text-ink-soft">{rowDetail(it)}</span>
        </span>
        {it.kind === "due" && it.weight !== null && !done ? (
          <span className="poster shrink-0 text-[24px] leading-none" title="Share of your final grade">{it.weight < 1 ? it.weight.toFixed(1) : Math.round(it.weight * 10) / 10}%</span>
        ) : isTimed(it) ? (
          <span className="shrink-0 text-[15px] font-semibold text-ink-soft">{formatTime(toTime(it.start))}</span>
        ) : null}
      </button>
    </div>
  );
}

/** A day with several classes shows them as one line; the Day page has every period. */
function SchoolRow({ classes, onOpen }: { classes: Extract<CalItem, { kind: "class" }>[]; onOpen?: () => void }) {
  const end = Math.max(...classes.map((c) => c.end));
  return (
    <button type="button" onClick={onOpen} disabled={!onOpen} className="flex w-full items-center gap-1 py-2.5 text-left">
      <span aria-hidden className="-my-1 -ml-2.5 grid size-11 shrink-0 grid-cols-[auto_auto] content-center justify-center gap-[3px]">
        {classes.slice(0, 4).map((c) => <span key={c.id} className="cal-tint size-2 rounded-full" style={{ ...tint(c.hue), background: "var(--cal-dot)" }} />)}
      </span>
      <span className="min-w-0 flex-1 py-0.5">
        <span className="block truncate text-[17px] font-semibold leading-snug tracking-[-0.01em]">School</span>
        <span className="block truncate text-[14px] text-ink-soft">{classes.length} classes, until {formatTime(toTime(end))}</span>
      </span>
      <span className="shrink-0 text-[15px] font-semibold text-ink-soft">{formatTime(toTime(classes[0].start))}</span>
    </button>
  );
}

/** The second line of a row, without what's already on its right side. */
function rowDetail(i: CalItem): string {
  if (i.kind === "due") return i.done ? `${i.courseName}, done` : i.courseName;
  if (i.kind === "study") return `${i.prepFor ? `${i.title}, ` : ""}${i.end - i.start} min`;
  if (i.kind === "event" && isTimed(i)) return `Until ${formatTime(toTime(i.end))}${i.repeating ? ", repeats" : ""}`;
  if (i.kind === "class") return `Until ${formatTime(toTime(i.end))}${i.room ? `, room ${i.room}` : ""}${i.dayType ? `, ${i.dayType} day` : ""}`;
  return itemDetail(i).replace(" · ", ", ");
}

export function Agenda({ date, items, today, drag, onOpen, onAdd, onOpenDay, header }: {
  date: string;
  items: CalItem[];
  today: string;
  drag: Drag;
  onOpen: Open;
  onAdd: () => void;
  onOpenDay?: () => void;
  header?: ReactNode;
}) {
  const classes = items.filter((i) => i.kind === "class");
  const school = classes.length > 2 ? classes : [];
  // School goes where its first class was in the day.
  const rows = items.filter((i) => !school.length || i.kind !== "class" || i === school[0]);
  const day = parseKey(date).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });
  return (
    <section aria-label={`What's on ${day}`} data-drop-date={date}>
      <div className="flex items-end justify-between gap-3">
        <h2 className="poster min-w-0 truncate text-[34px] leading-none">
          {date === today ? "Today" : parseKey(date).toLocaleDateString(undefined, { weekday: "long" })}
          <span className="ml-2 font-sans text-[15px] font-medium text-ink-soft">
            {parseKey(date).toLocaleDateString(undefined, { month: "short", day: "numeric" })}
          </span>
        </h2>
        <div className="flex shrink-0 items-center gap-1">
          {header}
          <button
            type="button"
            onClick={onAdd}
            aria-label={`Add something on ${day}`}
            className="press flex size-10 items-center justify-center rounded-full bg-card text-ink hover:bg-line-soft"
          >
            <Plus className="size-5" />
          </button>
        </div>
      </div>
      {items.length > 0 ? (
        <ul key={date} className="arrive mt-3 divide-y-2 divide-line border-t-2 border-line">
          {rows.map((it) => (
            <li key={`${it.kind}-${it.id}`}>
              {it === school[0] ? <SchoolRow classes={school} onOpen={onOpenDay} /> : <ItemRow item={it} today={today} drag={drag} onOpen={onOpen} />}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 border-t-2 border-line pt-3 text-[16px] text-ink-soft">Nothing planned. Enjoy it, or tap + to add something.</p>
      )}
    </section>
  );
}

/** Everything else in the month, day by day (the picked day has its own list above). This month starts from today, with earlier days a tap away. */
export function MonthList({ anchor, today, byDay, drag, onOpen, onSelect }: {
  /** The picked day, which also says which month. */
  anchor: string;
  today: string;
  byDay: Map<string, CalItem[]>;
  drag: Drag;
  onOpen: Open;
  onSelect: (date: string) => void;
}) {
  const month = anchor.slice(0, 7);
  const [earlier, setEarlier] = useState(false);
  const all = monthGrid(anchor).filter((d) => d.startsWith(month) && d !== anchor).map((d) => ({ d, items: monthItems(byDay.get(d)) })).filter((x) => x.items.length > 0);
  const past = month === today.slice(0, 7) ? all.filter((x) => x.d < today) : [];
  const shown = earlier ? all : all.slice(past.length);
  const name = parseKey(`${month}-01`).toLocaleDateString(undefined, { month: "long" });
  return (
    <section aria-label={`Everything in ${name}`}>
      <div className="flex items-end justify-between gap-3">
        <h2 className="poster text-[34px] leading-none">{`Rest of ${name}`}</h2>
        {past.length > 0 && (
          <button type="button" onClick={() => setEarlier((v) => !v)} className="press -mr-3 h-9 rounded-full px-3 text-[15px] font-semibold text-accent-ink hover:bg-card">
            {earlier ? "Hide earlier" : "Show earlier"}
          </button>
        )}
      </div>
      {shown.length === 0 && <p className="mt-3 border-t-2 border-line pt-3 text-[16px] text-ink-soft">Nothing else {past.length > 0 ? "left " : ""}this month.</p>}
      <ul className="mt-3">
        {shown.map(({ d, items }) => (
          <li key={d} className="flex gap-3 border-t-2 border-line">
            <button type="button" onClick={() => onSelect(d)} className="flex w-11 shrink-0 flex-col items-center self-start pt-3" aria-label={`Pick ${parseKey(d).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}`}>
              <span className={cx("poster flex size-9 items-center justify-center text-[27px] leading-none", d === today && "cal-today !text-[22px]")}>{parseKey(d).getDate()}</span>
              <span className="text-[13px] font-semibold text-ink-soft">{parseKey(d).toLocaleDateString(undefined, { weekday: "short" })}</span>
            </button>
            <ul className="min-w-0 flex-1 divide-y divide-line">
              {items.map((it) => <li key={`${it.kind}-${it.id}`}><ItemRow item={it} today={today} drag={drag} onOpen={onOpen} /></li>)}
            </ul>
          </li>
        ))}
      </ul>
    </section>
  );
}
