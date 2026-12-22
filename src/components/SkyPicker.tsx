"use client";

import { useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { skyNow, type ThemePreference } from "@/lib/theme";
import { latestThemePick, setThemePreference, useThemePreference } from "./SkyTheme";
import { cx } from "./ui";

const OPTIONS: { value: ThemePreference; label: string }[] = [
  { value: "auto", label: "Auto" },
  { value: "sunrise", label: "Sunrise" },
  { value: "day", label: "Day" },
  { value: "sunset", label: "Sunset" },
  { value: "night", label: "Night" },
];

const NOW = { sunrise: "Sunrise", day: "Daytime", sunset: "Sunset", night: "Night" };

/**
 * A whole day painted from left to right. Leave it on Auto and the sky follows the
 * real one, or tap, drag or arrow to a time of day to stay there. A radio group
 * underneath, so screen readers get it.
 */
export function SkyPicker() {
  const pref = useThemePreference();
  const index = OPTIONS.findIndex((o) => o.value === pref);
  const track = useRef<HTMLDivElement>(null);
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const [drag, setDrag] = useState<number | null>(null); // ring position 0..4 while dragging
  // The stop just picked, so the ring sets off at once, before the sky
  // (which changes a frame later, inside the color morph) catches up.
  const [pending, setPending] = useState<{ to: number; from: ThemePreference } | null>(null);
  const last = OPTIONS.length - 1;

  const choose = (i: number) => {
    const to = Math.max(0, Math.min(last, i));
    if (OPTIONS[to].value === latestThemePick()) return;
    setPending({ to, from: pref });
    const b = buttons.current[to]?.getBoundingClientRect();
    setThemePreference(OPTIONS[to].value, b ? { x: b.left + b.width / 2, y: b.top + b.height / 2 } : undefined);
  };

  const posFromPointer = (e: PointerEvent) => {
    const r = track.current!.getBoundingClientRect();
    const slot = r.width / OPTIONS.length;
    return Math.max(0, Math.min(last, (e.clientX - r.left - slot / 2) / slot));
  };

  const shown = pending && pending.from === pref ? pending.to : index;

  const onKeyDown = (e: KeyboardEvent) => {
    const step = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = Math.max(0, Math.min(last, shown + step));
    choose(next);
    buttons.current[next]?.focus();
  };

  const picked = OPTIONS[shown].value;
  return (
    <div>
      <p className="mb-2 flex items-baseline justify-between gap-3 text-[14px]">
        <span className="font-semibold">Sky</span>
        <span key={picked} className="swap-in text-ink-soft">
          {picked === "auto" ? `Follows the day, now ${NOW[skyNow("auto", new Date()).time].toLowerCase()}` : `Always ${NOW[picked].toLowerCase()}`}
        </span>
      </p>
      <div
        ref={track}
        role="radiogroup"
        aria-label="Sky"
        onKeyDown={onKeyDown}
        onPointerDown={(e) => {
          track.current!.setPointerCapture(e.pointerId);
          setDrag(posFromPointer(e));
        }}
        onPointerMove={(e) => drag !== null && setDrag(posFromPointer(e))}
        onPointerUp={(e) => {
          if (drag === null) return;
          choose(Math.round(posFromPointer(e)));
          setDrag(null);
        }}
        onPointerCancel={() => setDrag(null)}
        className="theme-slider relative grid h-[58px] touch-none select-none grid-cols-5 rounded-full p-1"
      >
        {OPTIONS.map(({ value, label }, i) => (
          <button
            key={value}
            ref={(el) => { buttons.current[i] = el; }}
            type="button"
            role="radio"
            aria-checked={i === shown}
            aria-label={value === "auto" ? "Auto, follows the day" : label}
            tabIndex={i === shown ? 0 : -1}
            onClick={() => choose(i)}
            className="relative grid place-items-center rounded-full"
          >
            <span aria-hidden className={cx("sky-dot", `is-${value}`)} />
          </button>
        ))}
        {/* Glass ring */}
        <span
          aria-hidden
          className={cx("theme-slider-thumb pointer-events-none", drag === null && "is-settled")}
          style={{ "--i": drag ?? shown, "--n": OPTIONS.length } as CSSProperties}
        />
      </div>
      <div aria-hidden className="mt-1.5 grid grid-cols-5 px-1 text-center text-[12.5px] font-medium">
        {OPTIONS.map(({ value, label }, i) => (
          <span key={value} className={cx("transition-colors duration-200", i === shown ? "text-ink" : "text-ink-soft")}>{label}</span>
        ))}
      </div>
    </div>
  );
}
