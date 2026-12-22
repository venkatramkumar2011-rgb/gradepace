"use client";

import { BookOpen, Check, Plus } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import {
  formatTime, isMovable, isTimed, layoutDay, monthGrid, parseKey, toTime, type CalItem,
} from "@/lib/calendar";
import { isTestTitle } from "@/lib/weekRays";
import { FlowerIcon } from "../symbols";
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

/** What the month shows: class times repeat every school day and countdowns repeat their test, so they stay out. */
export const monthItems = (items: CalItem[] | undefined) => (items ?? []).filter((i) => i.kind !== "class" && i.kind !== "prep");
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

/** One thing on a day: an arch in the class color, what it is, and when or how much it counts. */
function ItemRow({ item: it, drag, onOpen }: { item: CalItem; drag: Drag; onOpen: Open }) {
  const done = isDone(it);
  return (
    <button
      type="button"
      {...handleFor(drag, it)}
      aria-label={`${label(it)}, ${parseKey(it.date).toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" })}, ${itemDetail(it)}`}
      onClick={() => !drag.justDragged() && onOpen(it)}
      className={cx("cal-tint flex w-full items-center gap-3.5 py-3 text-left", draggable)}
      style={tint(it.hue)}
    >
      <span aria-hidden className="h-8 w-3.5 shrink-0 rounded-t-full" style={{ background: "var(--cal-dot)" }} />
      <span className="min-w-0 flex-1">
        <span className={cx("block truncate text-[17px] font-semibold leading-snug tracking-[-0.01em]", done && "line-through opacity-60")}>{it.kind === "prep" ? it.title : label(it)}</span>
        <span className="block truncate text-[14px] text-ink-soft">{rowDetail(it)}</span>
      </span>
      {done ? (
        <Check aria-hidden className="size-5 shrink-0 text-ok" />
      ) : it.kind === "due" && it.weight !== null ? (
        <span className="poster shrink-0 text-[24px] leading-none" title="Share of your final grade">{it.weight < 1 ? it.weight.toFixed(1) : Math.round(it.weight * 10) / 10}%</span>
      ) : isTimed(it) ? (
        <span className="shrink-0 text-[15px] font-semibold text-ink-soft">{formatTime(toTime(it.start))}</span>
      ) : null}
    </button>
  );
}

/** The second line of a row, without what's already on its right side. */
function rowDetail(i: CalItem): string {
  if (i.kind === "due") return i.done ? `${i.courseName}, done` : i.courseName;
  if (i.kind === "study") return `${i.prepFor ? `Prep for ${i.prepFor}, ` : ""}${i.end - i.start} min`;
  if (i.kind === "event" && isTimed(i)) return `Until ${formatTime(toTime(i.end))}${i.repeating ? ", repeats" : ""}`;
  if (i.kind === "class") return `Until ${formatTime(toTime(i.end))}${i.room ? `, room ${i.room}` : ""}${i.dayType ? `, ${i.dayType} day` : ""}`;
  return itemDetail(i).replace(" · ", ", ");
}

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
          {items.map((it) => <li key={`${it.kind}-${it.id}`}><ItemRow item={it} drag={drag} onOpen={onOpen} /></li>)}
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
              {items.map((it) => <li key={`${it.kind}-${it.id}`}><ItemRow item={it} drag={drag} onOpen={onOpen} /></li>)}
            </ul>
          </li>
        ))}
      </ul>
    </section>
  );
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
                        isToday ? "cal-today" : "text-ink",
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
