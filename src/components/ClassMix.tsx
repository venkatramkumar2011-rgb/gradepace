"use client";

import { Check, Plus } from "lucide-react";
import { useRef, useState, type CSSProperties } from "react";
import { addDays, courseHues, dateKey, parseKey } from "@/lib/calendar";
import { todosBetween } from "@/lib/dayPlan";
import { MAX_MIX, type FocusMix, type FocusPart } from "@/lib/focus";
import { haptic } from "@/lib/haptics";
import type { Course } from "@/lib/types";
import { Modal, cx } from "./ui";

type Mix = Pick<FocusMix, "picks" | "rounds">;

const tint = (hue: number | undefined) => (hue === undefined ? undefined : ({ "--h": hue } as CSSProperties));

/** Different classes in these parts, in order. */
export const classesIn = (parts: FocusPart[]) => [...new Set(parts.map((x) => x.courseId))];

/** "Biology", "Biology and Calculus", or "3 classes" when the names wouldn't fit on a line or two. */
export function mixName(names: string[]): string {
  if (names.length <= 1) return names[0] ?? "";
  const both = names.join(" and ");
  return names.length === 2 && both.length <= 38 ? both : `${names.length} classes`;
}

/** The session as one slim line, a color for each class. It fills as time goes by. */
export function MixLine({ parts, hues, at, className }: {
  parts: FocusPart[];
  hues: Map<string, number>;
  /** Minutes of focus done. Leave out for a plan: every part is drawn full. */
  at?: number;
  className?: string;
}) {
  return (
    <span aria-hidden className={cx("mix-line flex h-2 w-full gap-1", className)}>
      {parts.map((x, i) => {
        const before = parts.slice(0, i).reduce((sum, y) => sum + y.minutes, 0);
        const full = at === undefined ? 1 : Math.min(1, Math.max(0, (at - before) / x.minutes));
        return (
          <span key={i} className={cx("mix-part relative min-w-1.5 overflow-hidden rounded-full", x.courseId && "cal-tint")}
            style={{ ...tint(x.courseId ? hues.get(x.courseId) : undefined), flexGrow: x.minutes }}>
            <span className="mix-fill absolute inset-0 rounded-full" style={{ transform: `translateX(${(full - 1) * 100}%)` }} />
          </span>
        );
      })}
    </span>
  );
}

/** What you're studying: one class with a tap, or several sharing the time. */
export function ClassMixSheet({ courses, mix, parts, pomodoro, onMix, onClose }: {
  courses: Course[];
  mix: Mix;
  /** The session as it stands: minutes for each class, or one part per round. */
  parts: FocusPart[];
  pomodoro: boolean;
  onMix: (mix: Mix) => void;
  onClose: () => void;
}) {
  // The round being picked for. None: a tap is for the whole session.
  const [round, setRound] = useState<number | null>(null);
  const now = new Date();
  const today = dateKey(now);
  const hues = courseHues(courses);
  const next = new Map<string, string>();
  for (const t of todosBetween(courses, today, addDays(today, 7), now)) {
    if (t.done || next.has(t.courseId)) continue;
    const when = t.date === today ? "today" : t.date === addDays(today, 1) ? "tomorrow" : parseKey(t.date).toLocaleDateString(undefined, { weekday: "long" });
    next.set(t.courseId, `${t.title}, ${when}`);
  }
  const nameOf = (id: string | null) => courses.find((c) => c.id === id)?.name ?? "Anything";
  const picked = mix.picks.map((x) => x.id);
  const several = picked.length > 1;

  const toggle = (id: string | null) => {
    haptic("light");
    if (!picked.includes(id)) {
      // The newcomer gets an even share next to the ones already there.
      const average = mix.picks.reduce((sum, x) => sum + x.share, 0) / mix.picks.length;
      onMix({ picks: [...mix.picks, { id, share: average }] });
    } else if (several) onMix({ picks: mix.picks.filter((x) => x.id !== id) });
  };
  const tap = (id: string | null) => {
    if (round !== null) {
      haptic("light");
      const rounds = parts.map((x, i) => (i === round ? id : x.courseId));
      onMix({ picks: [...new Set(rounds)].map((x) => ({ id: x, share: 1 })), rounds });
      setRound(round + 1 < parts.length ? round + 1 : null);
    } else if (several) toggle(id);
    else {
      haptic("light");
      onMix({ picks: [{ id, share: 1 }] });
      onClose();
    }
  };

  return (
    <Modal poster title="What are you studying?" onClose={onClose}
      footer={<button type="button" onClick={onClose} className="press sun-button h-12 w-full rounded-full text-[16px] font-semibold">Done</button>}>
      <div className="mix-top sticky -top-1 z-10 -mx-5 px-5 pb-4 pt-1">
        {pomodoro
          ? <RoundBar parts={parts} hues={hues} nameOf={nameOf} round={round} onRound={(i) => { haptic("light"); setRound(i === round ? null : i); }} />
          : <SplitBar parts={parts} hues={hues} nameOf={nameOf} onSplit={(minutes) => onMix({ picks: mix.picks.map((x, i) => ({ id: x.id, share: minutes[i] ?? x.share })) })} />}
      </div>
      <ul className="divide-y-2 divide-line border-y-2 border-line">
        {[...courses.map((c) => ({ id: c.id as string | null, name: c.name, line: next.get(c.id) ?? "Nothing due this week" })), { id: null, name: "Anything", line: "Just the timer" }].map((c) => {
          const on = round !== null ? parts[round]?.courseId === c.id : picked.includes(c.id);
          const mine = parts.filter((x) => x.courseId === c.id);
          const amount = pomodoro ? `${mine.length} ${mine.length === 1 ? "round" : "rounds"}` : `${Math.round(mine.reduce((sum, x) => sum + x.minutes, 0))} min`;
          return (
            <li key={c.id ?? "any"} className="flex items-center">
              <button type="button" aria-pressed={on} onClick={() => tap(c.id)} className="press flex min-w-0 flex-1 items-center gap-3.5 py-3 text-left">
                <span aria-hidden className={cx("size-3 shrink-0 rounded-full", c.id ? "cal-tint" : "bg-track")}
                  style={c.id ? { ...tint(hues.get(c.id)), background: "var(--cal-dot)" } : undefined} />
                <span className="min-w-0 flex-1">
                  <span className="whole block text-[17px] font-semibold leading-snug tracking-[-0.01em]">{c.name}</span>
                  <span className="whole block text-[14px] leading-snug text-ink-soft">{c.line}</span>
                </span>
                {several && mine.length > 0 && <span key={amount} className="swap-in shrink-0 text-[15px] font-semibold tabular-nums">{amount}</span>}
              </button>
              {round !== null || (on && !several) ? (
                <span aria-hidden className="grid size-11 shrink-0 place-items-center">{on && <Check className="pop-in size-5" strokeWidth={2.6} />}</span>
              ) : (
                <button type="button" onClick={() => toggle(c.id)} disabled={!on && picked.length >= MAX_MIX}
                  aria-label={on ? `Take ${c.name} out` : `Add ${c.name}`}
                  className="press grid size-11 shrink-0 place-items-center disabled:opacity-35">
                  <span key={on ? "on" : "off"} className={cx("pop-in grid size-8 place-items-center rounded-full", on ? "bg-ink text-card" : "bg-line-soft text-ink")}>
                    {on ? <Check className="size-4" strokeWidth={3} /> : <Plus className="size-4" strokeWidth={2.6} />}
                  </span>
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </Modal>
  );
}

const piece = "mix-part relative flex h-16 min-w-0 items-center justify-center rounded-[18px]";

/** A block of time, cut between classes. Drag a cut to give one more and its neighbor less. */
function SplitBar({ parts, hues, nameOf, onSplit }: {
  parts: FocusPart[];
  hues: Map<string, number>;
  nameOf: (id: string | null) => string;
  onSplit: (minutes: number[]) => void;
}) {
  const bar = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; from: number } | null>(null);
  const [held, setHeld] = useState<number | null>(null);
  const minutes = parts.map((x) => x.minutes);
  const total = minutes.reduce((a, b) => a + b, 0);
  const step = total % 5 === 0 && minutes.every((m) => m % 5 === 0) ? 5 : 1;

  /** Puts the cut after part `i` so that part has `want` minutes; the next one gets the rest of the two. */
  const cut = (i: number, want: number) => {
    const two = minutes[i] + minutes[i + 1];
    const got = Math.min(two - step, Math.max(step, Math.round(want / step) * step));
    if (got === minutes[i]) return;
    haptic("light");
    onSplit(minutes.map((m, j) => (j === i ? got : j === i + 1 ? two - got : m)));
  };

  return (
    <div ref={bar} className="flex gap-1.5">
      {parts.map((x, i) => (
        <div key={x.courseId ?? "any"} className={cx(piece, "mix-solid", x.courseId && "cal-tint")}
          style={{ ...tint(x.courseId ? hues.get(x.courseId) : undefined), flexGrow: x.minutes, flexBasis: 0 }}>
          <span className="poster overflow-hidden text-[26px] leading-none tabular-nums">{Math.round(x.minutes)}</span>
          {i < parts.length - 1 && (
            <span role="slider" tabIndex={0} aria-label={`Split between ${nameOf(x.courseId)} and ${nameOf(parts[i + 1].courseId)}`}
              aria-valuemin={step} aria-valuemax={x.minutes + parts[i + 1].minutes - step} aria-valuenow={x.minutes}
              aria-valuetext={`${x.minutes} and ${parts[i + 1].minutes} minutes`}
              data-held={held === i}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                drag.current = { x: e.clientX, from: x.minutes };
                setHeld(i);
              }}
              onPointerMove={(e) => {
                if (!drag.current || held !== i) return;
                const wide = bar.current!.getBoundingClientRect().width;
                cut(i, drag.current.from + ((e.clientX - drag.current.x) / wide) * total);
              }}
              onPointerUp={() => { drag.current = null; setHeld(null); }}
              onPointerCancel={() => { drag.current = null; setHeld(null); }}
              onKeyDown={(e) => {
                const by = { ArrowLeft: -step, ArrowDown: -step, ArrowRight: step, ArrowUp: step }[e.key];
                if (!by) return;
                e.preventDefault();
                cut(i, x.minutes + by);
              }}
              className="mix-cut absolute -right-[25px] top-0 z-10 flex h-full w-11 cursor-ew-resize touch-none items-center justify-center outline-none">
              <span aria-hidden className="mix-grip block h-8 w-[7px] rounded-full bg-ink ring-[3px] ring-card" />
            </span>
          )}
        </div>
      ))}
    </div>
  );
}

/** One piece per Pomodoro round. Tap one to choose its class. */
function RoundBar({ parts, hues, nameOf, round, onRound }: {
  parts: FocusPart[];
  hues: Map<string, number>;
  nameOf: (id: string | null) => string;
  round: number | null;
  onRound: (i: number) => void;
}) {
  return (
    <div className="flex gap-1.5" role="group" aria-label="Rounds">
      {parts.map((x, i) => (
        <button key={i} type="button" aria-pressed={round === i} aria-label={`Round ${i + 1}, ${nameOf(x.courseId)}`} onClick={() => onRound(i)}
          className={cx(piece, "mix-solid mix-round press flex-1", x.courseId && "cal-tint")}
          style={tint(x.courseId ? hues.get(x.courseId) : undefined)}>
          <span className="poster text-[26px] leading-none tabular-nums">{i + 1}</span>
        </button>
      ))}
    </div>
  );
}
