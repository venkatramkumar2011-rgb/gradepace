"use client";

import { Lean } from "../Lean";
import { BookOpen, CalendarClock, Check, GraduationCap, ListChecks, Plus, Repeat, Timer } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import {
  formatTime, isMovable, isTimed, layoutDay, monthGrid, parseKey, toTime, type CalItem,
} from "@/lib/calendar";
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
  if (i.kind === "prep") return i.daysLeft === 1 ? "Test tomorrow" : `Test in ${i.daysLeft} days`;
  const time = isTimed(i) ? `${formatTime(toTime(i.start))} – ${formatTime(toTime(i.end))}` : "All day";
  if (i.kind === "class") return `Class · ${time}${i.room ? ` · Room ${i.room}` : ""}${i.dayType ? ` · ${i.dayType} day` : ""}`;
  if (i.kind === "study") return `${i.prepFor ? `Prep for ${i.prepFor}` : "Study"} · ${time}`;
  return `${time}${i.repeating ? " · repeats" : ""}`;
}

const label = (i: CalItem) =>
  i.kind === "study" ? `Study ${i.title}` : i.kind === "prep" ? `${i.title} in ${i.daysLeft} ${i.daysLeft === 1 ? "day" : "days"}` : i.title;
const isDone = (i: CalItem) => (i.kind === "due" || i.kind === "step") && i.done;
/** Drag handlers for things that can move; nothing for class times and countdowns. */
const handleFor = (drag: Drag, it: CalItem) => (isMovable(it) ? drag.handle(it, label(it)) : {});

// ---------- month ----------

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
  const days = monthGrid(anchor);
  const names = days.slice(0, 7).map((d) => parseKey(d).toLocaleDateString(undefined, { weekday: "short" }));
  return (
    <div className="overflow-hidden surface">
      <div className="grid grid-cols-7 border-b border-line-soft">
        {names.map((n) => (
          <div key={n} className="py-2 text-center text-[11px] font-medium uppercase tracking-[0.06em] text-ink-faint">
            {n}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7">
        {days.map((d, i) => {
          // Class times repeat every school day: they'd crowd the month out, so they show in week and day.
          const items = (byDay.get(d) ?? []).filter((it) => it.kind !== "class");
          const inMonth = d.startsWith(month);
          const isToday = d === today;
          const isSel = d === selected;
          return (
            <div
              key={d}
              data-drop-date={d}
              role="button"
              tabIndex={0}
              aria-label={`${parseKey(d).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}, ${items.length ? `${items.length} ${items.length === 1 ? "thing" : "things"}` : "nothing"}`}
              aria-pressed={isSel}
              onClick={() => onSelect(d)}
              onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onSelect(d))}
              className={cx(
                "relative flex min-h-[64px] cursor-pointer flex-col gap-0.5 p-1 text-left outline-none transition-colors sm:min-h-[112px] sm:p-1.5",
                i % 7 !== 6 && "border-r border-line-soft",
                i < 35 && "border-b border-line-soft",
                isSel ? "cal-sel" : "hover:bg-line-soft/60",
                "focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent",
              )}
            >
              <span
                className={cx(
                  "tabular flex size-7 items-center justify-center self-center rounded-full text-[13px] sm:self-start",
                  isToday ? "cal-today font-semibold" : inMonth ? "text-ink" : "text-ink-faint/60",
                )}
              >
                {parseKey(d).getDate()}
              </span>
              {/* Phones: dots. Larger screens: the first few, then "+N". */}
              <span className="flex flex-wrap justify-center gap-0.5 sm:hidden">
                {items.slice(0, 4).map((it, j) => (
                  <span key={j} className="cal-tint size-1.5 rounded-full" style={{ ...tint(it.hue), background: "var(--cal-dot)" }} />
                ))}
              </span>
              <span className="hidden min-w-0 flex-col gap-0.5 sm:flex">
                {items.slice(0, 3).map((it) => (
                  <button
                    key={`${it.kind}-${it.id}`}
                    type="button"
                    {...handleFor(drag, it)}
                    aria-label={`${label(it)}, ${parseKey(it.date).toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" })}, ${itemDetail(it)}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (!drag.justDragged()) onOpen(it);
                    }}
                    className={cx(
                      "cal-tint flex min-w-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-left text-[11.5px] font-medium leading-tight",
                      draggable,
                      !inMonth && "opacity-60",
                      isDone(it) && "line-through opacity-60",
                    )}
                    style={{ ...tint(it.hue), background: "var(--cal-bg)", color: "var(--cal-ink)" }}
                    title={`${it.title}: ${itemDetail(it)}`}
                  >
                    {it.kind === "study" && <BookOpen className="size-3 shrink-0" />}
                    {isTimed(it) && it.kind === "event" && (
                      <span className="tabular shrink-0 opacity-75">{formatTime(toTime(it.start)).replace(/:00|\s/g, "").toLowerCase()}</span>
                    )}
                    <span className="truncate">{it.title}</span>
                  </button>
                ))}
                {items.length > 3 && <span className="px-1.5 text-[11px] font-medium text-ink-soft">+{items.length - 3} more</span>}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ---------- agenda for one day ----------

export function Agenda({ date, items, today, drag, onOpen, onAdd, header }: {
  date: string;
  items: CalItem[];
  today: string;
  drag: Drag;
  onOpen: Open;
  onAdd: () => void;
  header?: ReactNode;
}) {
  const day = parseKey(date).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });
  return (
    <section aria-label={`What's on ${day}`} className="surface p-4">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="display truncate text-[24px] leading-tight"><Lean>
            {date === today ? "Today" : parseKey(date).toLocaleDateString(undefined, { weekday: "long" })}
            <span className="ml-2 font-sans text-[14px] font-medium not-italic tracking-normal text-ink-soft">
              {parseKey(date).toLocaleDateString(undefined, { month: "short", day: "numeric" })}
            </span>
          </Lean></h2>
          <p className="text-[13px] text-ink-soft">
            {items.length === 0 ? "Nothing planned" : `${items.length} ${items.length === 1 ? "thing" : "things"}`}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {header}
          <button
            type="button"
            onClick={onAdd}
            aria-label={`Add something on ${day}`}
            className="press flex size-9 items-center justify-center rounded-full bg-accent text-on-accent hover:bg-accent-strong"
          >
            <Plus className="size-4" />
          </button>
        </div>
      </div>
      {items.length > 0 && (
        <ul className="mt-3 space-y-1.5">
          {items.map((it) => (
            <li key={`${it.kind}-${it.id}`}>
              <button
                type="button"
                {...handleFor(drag, it)}
                aria-label={`${label(it)}, ${parseKey(it.date).toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" })}, ${itemDetail(it)}`}
                onClick={() => !drag.justDragged() && onOpen(it)}
                className={cx(
                  "cal-tint flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-[filter] hover:brightness-[0.97]",
                  draggable,
                )}
                style={{ ...tint(it.hue), background: "var(--cal-bg)", color: "var(--cal-ink)" }}
              >
                <span className="h-8 w-1 shrink-0 rounded-full" style={{ background: "var(--cal-bar)" }} />
                <span className="min-w-0 flex-1">
                  <span className={cx("block truncate text-[15px] font-semibold", isDone(it) && "line-through opacity-70")}>
                    {label(it)}
                  </span>
                  <span className="block truncate text-[12.5px] opacity-80">{itemDetail(it)}</span>
                </span>
                <ItemIcon item={it} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function ItemIcon({ item }: { item: CalItem }) {
  const cls = "size-4 shrink-0 opacity-70";
  if (item.kind === "due") return item.done ? <Check className={cls} /> : <CalendarClock className={cls} />;
  if (item.kind === "study") return <BookOpen className={cls} />;
  if (item.kind === "class") return <GraduationCap className={cls} />;
  if (item.kind === "step") return item.done ? <Check className={cls} /> : <ListChecks className={cls} />;
  if (item.kind === "prep") return <Timer className={cls} />;
  return item.repeating ? <Repeat className={cls} /> : null;
}

// ---------- week and day: time grid ----------

const FIRST_HOUR = 6;
const HOURS = 24 - FIRST_HOUR;
/** Rows of all-day things in the week view before "+N", so they never bury the hours. */
const ALL_DAY_MAX = 3;

export function TimeGrid({ days, byDay, today, now, drag, onOpen, onPickSlot, onOpenDay }: {
  days: string[];
  byDay: Map<string, CalItem[]>;
  today: string;
  now: Date;
  drag: Drag;
  onOpen: Open;
  /** Clicked an empty time: start something there. */
  onPickSlot: (date: string, minutes: number) => void;
  onOpenDay?: (date: string) => void;
}) {
  const [hourPx, setHourPx] = useState(52);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 640px)");
    const set = () => setHourPx(mq.matches ? 56 : 48);
    set();
    mq.addEventListener("change", set);
    return () => mq.removeEventListener("change", set);
  }, []);

  const scroller = useRef<HTMLDivElement>(null);
  const firstTimed = Math.min(
    15 * 60,
    ...days.flatMap((d) => (byDay.get(d) ?? []).filter(isTimed).map((i) => i.start)),
  );
  const scrollKey = days[0];
  useLayoutEffect(() => {
    const el = scroller.current;
    if (el) el.scrollTop = Math.max(0, ((firstTimed - 45) / 60 - FIRST_HOUR) * hourPx);
    // Only when the days shown change, not on every edit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scrollKey, hourPx]);

  const wide = days.length > 1;
  const cols = { gridTemplateColumns: `44px repeat(${days.length}, minmax(${wide ? 58 : 0}px, 1fr))` };
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const allDay = days.map((d) => (byDay.get(d) ?? []).filter((i) => !isTimed(i)));
  const hasAllDay = allDay.some((l) => l.length);

  return (
    <div className="overflow-hidden surface">
      <div ref={scroller} className="max-h-[min(70dvh,760px)] overflow-auto overscroll-contain">
        <div className={cx(wide && "min-w-[460px]")}>
          {/* Day names and all-day things stay at the top while scrolling. */}
          <div className="sticky top-0 z-10 border-b border-line-soft bg-card/95 backdrop-blur">
            <div className="grid" style={cols}>
              <div />
              {days.map((d) => {
                const date = parseKey(d);
                const isToday = d === today;
                return (
                  <button
                    key={d}
                    type="button"
                    disabled={!onOpenDay}
                    onClick={() => onOpenDay?.(d)}
                    className="flex flex-col items-center py-2 disabled:cursor-default"
                  >
                    <span className="text-[11px] font-medium uppercase tracking-[0.06em] text-ink-faint">
                      {date.toLocaleDateString(undefined, { weekday: "short" })}
                    </span>
                    <span
                      className={cx(
                        "tabular mt-0.5 flex size-7 items-center justify-center rounded-full text-[15px] font-semibold",
                        isToday ? "bg-accent text-on-accent" : "text-ink",
                      )}
                    >
                      {date.getDate()}
                    </span>
                  </button>
                );
              })}
            </div>
            {hasAllDay && (
              <div className="grid border-t border-line-soft" style={cols}>
                <div className="pr-1 pt-1.5 text-right text-[10px] text-ink-faint">all day</div>
                {allDay.map((list, i) => (
                  <div key={days[i]} data-drop-date={days[i]} className="flex min-w-0 flex-col gap-0.5 border-l border-line-soft p-0.5">
                    {(onOpenDay && list.length > ALL_DAY_MAX ? list.slice(0, ALL_DAY_MAX - 1) : list).map((it) => (
                      <button
                        key={`${it.kind}-${it.id}`}
                        type="button"
                        {...handleFor(drag, it)}
                        aria-label={`${label(it)}, ${parseKey(it.date).toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" })}, ${itemDetail(it)}`}
                        onClick={() => !drag.justDragged() && onOpen(it)}
                        title={`${it.title}: ${itemDetail(it)}`}
                        className={cx(
                          "cal-tint truncate rounded-md px-1.5 py-0.5 text-left text-[11.5px] font-medium",
                          draggable,
                          isDone(it) && "line-through opacity-60",
                        )}
                        style={{ ...tint(it.hue), background: "var(--cal-bg)", color: "var(--cal-ink)" }}
                      >
                        {label(it)}
                      </button>
                    ))}
                    {onOpenDay && list.length > ALL_DAY_MAX && (
                      <button
                        type="button"
                        onClick={() => onOpenDay(days[i])}
                        aria-label={`${list.length - ALL_DAY_MAX + 1} more on ${parseKey(days[i]).toLocaleDateString(undefined, { weekday: "long" })}, open the day`}
                        className="truncate rounded-md px-1.5 py-0.5 text-left text-[11.5px] font-medium text-ink-soft hover:bg-line-soft hover:text-ink"
                      >
                        +{list.length - ALL_DAY_MAX + 1}<span className="hidden sm:inline"> more</span>
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="relative grid" style={cols}>
            <div aria-hidden>
              {Array.from({ length: HOURS }, (_, h) => (
                <div key={h} className="relative text-right" style={{ height: hourPx }}>
                  {h > 0 && (
                    <span className="tabular absolute -top-2 right-1.5 text-[10px] text-ink-faint">
                      {formatTime(toTime((FIRST_HOUR + h) * 60)).replace(":00", "")}
                    </span>
                  )}
                </div>
              ))}
            </div>
            {days.map((d) => {
              const timed = (byDay.get(d) ?? []).filter(isTimed);
              return (
                <div
                  key={d}
                  data-drop-date={d}
                  data-drop-start={FIRST_HOUR * 60}
                  data-drop-hours={HOURS}
                  onClick={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    const m = FIRST_HOUR * 60 + ((e.clientY - rect.top) / (rect.height / HOURS)) * 60;
                    onPickSlot(d, Math.floor(m / 30) * 30);
                  }}
                  className="relative cursor-cell border-l border-line-soft"
                  style={{
                    height: HOURS * hourPx,
                    backgroundImage: `repeating-linear-gradient(to bottom, transparent 0, transparent ${hourPx - 1}px, var(--line-soft) ${hourPx - 1}px, var(--line-soft) ${hourPx}px)`,
                  }}
                >
                  {layoutDay(timed).map(({ item: it, col, cols: n }) => {
                    const top = ((Math.max(it.start, FIRST_HOUR * 60) - FIRST_HOUR * 60) / 60) * hourPx;
                    const height = Math.max(18, ((it.end - Math.max(it.start, FIRST_HOUR * 60)) / 60) * hourPx - 2);
                    return (
                      <button
                        key={`${it.kind}-${it.id}`}
                        type="button"
                        {...handleFor(drag, it)}
                        aria-label={`${label(it)}, ${parseKey(it.date).toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" })}, ${itemDetail(it)}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (!drag.justDragged()) onOpen(it);
                        }}
                        title={`${label(it)}: ${itemDetail(it)}`}
                        className={cx(
                          "cal-tint absolute overflow-hidden rounded-lg border-l-[3px] px-1.5 py-1 text-left leading-tight transition-[filter] hover:brightness-[0.97]",
                          draggable,
                        )}
                        style={{
                          ...tint(it.hue),
                          top: top + 1,
                          height,
                          left: `calc(${(col / n) * 100}% + 2px)`,
                          width: `calc(${100 / n}% - 4px)`,
                          background: "var(--cal-bg)",
                          color: "var(--cal-ink)",
                          borderColor: "var(--cal-bar)",
                        }}
                      >
                        <span className="block truncate text-[11.5px] font-semibold sm:text-[12.5px]">
                          {it.kind === "study" && <BookOpen className="mr-0.5 inline size-3 align-[-2px]" />}
                          {it.title}
                        </span>
                        {height > 34 && (
                          <span className="tabular block truncate text-[10.5px] opacity-80 sm:text-[11px]">
                            {formatTime(toTime(it.start))}
                          </span>
                        )}
                      </button>
                    );
                  })}
                  {d === today && nowMin >= FIRST_HOUR * 60 && (
                    <div
                      aria-hidden
                      className="pointer-events-none absolute inset-x-0 z-[1] h-0.5 bg-accent"
                      style={{ top: ((nowMin - FIRST_HOUR * 60) / 60) * hourPx }}
                    >
                      <span className="absolute -left-1 -top-1 size-2.5 rounded-full bg-accent" />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
