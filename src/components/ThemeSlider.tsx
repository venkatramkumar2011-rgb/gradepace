"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import type { ThemePreference } from "@/lib/theme";
import { setThemePreference, useThemePreference } from "./ThemeToggle";
import { cx } from "./ui";

/** How long the thumb glides before the new theme spreads out from it. */
const GLIDE_MS = 340;

const OPTIONS: { value: ThemePreference; label: string; Icon: typeof Sun }[] = [
  { value: "light", label: "Light", Icon: Sun },
  { value: "system", label: "System", Icon: Monitor },
  { value: "dark", label: "Dark", Icon: Moon },
];

/**
 * Light / System / Dark as a three-stop glass slider. Tap a stop, drag the glass
 * thumb, or use the arrow keys. A radio group underneath, so screen readers get it.
 */
export function ThemeSlider() {
  const pref = useThemePreference();
  const index = OPTIONS.findIndex((o) => o.value === pref);
  const track = useRef<HTMLDivElement>(null);
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const [drag, setDrag] = useState<number | null>(null); // thumb position 0..2 while dragging
  // The stop the thumb is gliding to. The theme changes once it lands: changing
  // it at once would freeze the page (and the thumb) mid-glide for the color morph.
  const [pending, setPending] = useState<number | null>(null);
  const timer = useRef<number | undefined>(undefined);

  const choose = (i: number) => {
    const clamped = Math.max(0, Math.min(OPTIONS.length - 1, i));
    window.clearTimeout(timer.current);
    if (OPTIONS[clamped].value === pref) {
      setPending(null);
      return;
    }
    setPending(clamped);
    const calm =
      window.matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.hasAttribute("data-reduce-motion");
    timer.current = window.setTimeout(() => {
      const b = buttons.current[clamped]?.getBoundingClientRect();
      setThemePreference(OPTIONS[clamped].value, b ? { x: b.left + b.width / 2, y: b.top + b.height / 2 } : undefined);
      setPending(null);
    }, calm ? 0 : GLIDE_MS);
  };

  const posFromPointer = (e: PointerEvent) => {
    const r = track.current!.getBoundingClientRect();
    const third = r.width / OPTIONS.length;
    return Math.max(0, Math.min(OPTIONS.length - 1, (e.clientX - r.left - third / 2) / third));
  };

  const onKeyDown = (e: KeyboardEvent) => {
    const step = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = Math.max(0, Math.min(OPTIONS.length - 1, (pending ?? index) + step));
    choose(next);
    buttons.current[next]?.focus();
  };

  const shown = pending ?? index;
  const pos = drag ?? shown;

  return (
    <div
      ref={track}
      role="radiogroup"
      aria-label="Appearance"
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
      className="theme-slider relative grid touch-none select-none grid-cols-3 rounded-full p-1"
    >
      {/* Glass thumb */}
      <span
        aria-hidden
        className={cx("theme-slider-thumb absolute inset-y-1 left-1", drag === null && "is-settled")}
        style={{ width: `calc((100% - 0.5rem) / 3)`, transform: `translateX(${pos * 100}%)` }}
      />
      {OPTIONS.map(({ value, label, Icon }, i) => {
        const on = i === shown;
        return (
          <button
            key={value}
            ref={(el) => { buttons.current[i] = el; }}
            type="button"
            role="radio"
            aria-checked={on}
            tabIndex={on ? 0 : -1}
            onClick={() => choose(i)}
            className={cx(
              "relative z-10 flex h-10 items-center justify-center gap-1.5 rounded-full text-sm font-medium transition-colors",
              on ? "text-ink" : "text-ink-soft hover:text-ink",
            )}
          >
            <Icon className="size-4" />
            {label}
          </button>
        );
      })}
    </div>
  );
}
