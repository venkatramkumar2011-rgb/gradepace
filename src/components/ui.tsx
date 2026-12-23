"use client";

import { formatTime } from "@/lib/calendar";
import { prefs } from "@/lib/prefs";
import NumberFlow, { NumberFlowGroup } from "@number-flow/react";

import { CircleCheck, CircleX, TriangleAlert, X } from "lucide-react";
import {
  useEffect, useLayoutEffect, useRef, useState,
  type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import type { CourseStatus } from "@/lib/gradeEngine";
import { RAIL } from "@/lib/screen";
import { lockScroll } from "@/lib/lockScroll";
import { useKeyboardRoom } from "@/lib/useKeyboardRoom";
import { coverScreen, lessMotion } from "./scene/useLive";
import { offScreen, useSheetDrag } from "@/lib/useSheetDrag";

export const cx = (...parts: (string | false | null | undefined)[]) => {
  const out = parts.filter(Boolean).join(" ");
  // A width passed after a base class (e.g. cx(inputClass, "w-32")) replaces its w-full;
  // otherwise CSS order, not class order, would pick the winner.
  const i = out.indexOf("w-full");
  return i >= 0 && /(^|\s)w-(?!full\b)\S+/.test(out.slice(i + 6)) ? out.replace(/(^|\s)w-full(?=\s|$)/, "") : out;
};

export function formatPct(value: number | null, decimals = prefs().gradeDecimals ?? 1): string {
  return value === null ? "—" : `${value.toFixed(decimals)}%`;
}

/** Rolls smoothly to a new value. */
// Rolling digits (NumberFlow, MIT): each digit slides up or down to its new value,
// like an odometer. It follows prefers-reduced-motion on its own.
const ROLL = { duration: 720, easing: "cubic-bezier(0.32, 0.72, 0, 1)" } as const;
const FADE = { duration: 380, easing: "ease-out" } as const;

interface NumberProps {
  value: number | null;
  decimals?: number;
  suffix?: string;
  prefix?: string;
  className?: string;
  /** Force a roll direction: 1 always up, -1 always down. Default follows the value. */
  trend?: 1 | -1;
  /** Max value per digit position (e.g. seconds' tens digit is 0–5). */
  digits?: Record<number, { max?: number }>;
}

/**
 * Any number that can change: digits roll up when it grows and down when it shrinks.
 * It's plain text until the first change. Rolling digits are a stack of ten for every place,
 * and a screenful of them is slow to make in Safari when nothing is even rolling.
 */
export function AnimatedNumber({ decimals = prefs().gradeDecimals ?? 1, ...n }: NumberProps) {
  const { value, prefix = "", suffix = "", className } = n;
  const [first, setFirst] = useState(value);
  const [rolls, setRolls] = useState(false);
  if (first === null && value !== null) setFirst(value);
  else if (value !== null && value !== first && !rolls) setRolls(true);
  if (value === null) return <span className={cx("tabular", className)}>—</span>;
  const text = `${prefix}${value.toFixed(decimals)}${suffix}`;
  if (!rolls || first === null) return <span className={cx("num-still tabular", className)}>{text}</span>;
  // The rolling digits are drawn in a shadow tree screen readers skip, so the plain
  // value rides along as hidden text.
  return (
    <>
      <span className="sr-only">{text}</span>
      <RollingNumber {...n} value={value} from={first} decimals={decimals} />
    </>
  );
}

function RollingNumber({ value, from, decimals, prefix, suffix, trend, digits, className }: NumberProps & { value: number; from: number; decimals: number }) {
  // Starts at the old number, so its first change rolls too.
  const [shown, setShown] = useState(from);
  useEffect(() => {
    const id = requestAnimationFrame(() => setShown(value));
    return () => cancelAnimationFrame(id);
  }, [value]);
  return (
    <NumberFlow
      aria-hidden
      value={shown}
      prefix={prefix || undefined}
      suffix={suffix || undefined}
      trend={trend}
      digits={digits}
      format={{ minimumFractionDigits: decimals, maximumFractionDigits: decimals, useGrouping: false }}
      transformTiming={ROLL}
      spinTiming={ROLL}
      opacityTiming={FADE}
      willChange
      className={cx("num-flow tabular", className)}
    />
  );
}

/** "2 hr 15 min" with rolling numbers; parts appear and leave as the value crosses an hour. */
export function AnimatedDuration({ minutes, className }: { minutes: number; className?: string }) {
  const m = Math.max(0, Math.round(minutes));
  const h = Math.floor(m / 60);
  const rest = m % 60;
  return (
    <span className={cx("inline-flex flex-wrap items-baseline gap-x-[0.28em]", className)}>
      <NumberFlowGroup>
        {h > 0 && <AnimatedNumber value={h} decimals={0} suffix=" hr" />}
        {(h === 0 || rest > 0) && <AnimatedNumber value={rest} decimals={0} suffix=" min" />}
      </NumberFlowGroup>
    </span>
  );
}

// Each status has its own icon as well as its color, so it reads without seeing color.
const STATUS_META: Record<CourseStatus, { label: string; chip: string; dot: string; Icon: typeof CircleCheck }> = {
  ON_TRACK: { label: "On track", chip: "bg-ok-soft text-ok", dot: "bg-ok", Icon: CircleCheck },
  STRETCH: { label: "Tight", chip: "bg-warn-soft text-warn", dot: "bg-warn", Icon: TriangleAlert },
  IMPOSSIBLE: { label: "Out of reach", chip: "bg-bad-soft text-bad", dot: "bg-bad", Icon: CircleX },
};

export function StatusBadge({ status }: { status: CourseStatus }) {
  const m = STATUS_META[status];
  return (
    <span
      className={cx(
        "inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium",
        m.chip,
      )}
    >
      <m.Icon className="size-3 shrink-0" aria-hidden strokeWidth={2.4} />
      {m.label}
    </span>
  );
}

export const statusDot = (s: CourseStatus) => STATUS_META[s].dot;

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "sm" | "md";
};

export function Button({ variant = "secondary", size = "md", className, ...props }: ButtonProps) {
  return (
    <button
      type="button"
      {...props}
      className={cx(
        "press inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg font-medium",
        "disabled:cursor-not-allowed disabled:opacity-45",
        size === "sm" ? "tap h-8 px-2.5 text-[13px]" : "h-10 px-4 text-sm",
        variant === "primary" && "bg-accent text-on-accent shadow-[inset_0_1px_0_rgb(255_255_255/0.14)] hover:bg-accent-strong",
        variant === "secondary" && "border border-line bg-card text-ink shadow-[var(--shadow-surface)] hover:bg-line-soft",
        variant === "ghost" && "text-ink-soft hover:bg-line-soft hover:text-ink",
        variant === "danger" && "border border-bad/30 bg-card text-bad hover:bg-bad-soft",
        className,
      )}
    />
  );
}

export function IconButton({
  label, className, children, ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      {...props}
      className={cx(
        "press tap inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-ink-faint",
        "hover:bg-line-soft hover:text-ink",
        className,
      )}
    >
      {children}
    </button>
  );
}

export const inputClass =
  "h-9 w-full min-w-0 rounded-lg border border-line bg-field px-2.5 text-sm text-ink placeholder:text-ink-faint " +
  "transition-[border-color,box-shadow] duration-150 " +
  "focus:border-accent focus:shadow-[0_0_0_3px_color-mix(in_srgb,var(--accent)_18%,transparent)] focus:outline-none " +
  "disabled:bg-line-soft";

export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={cx(inputClass, className)} />;
}

export function Field({
  label, hint, children, className,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={cx("block", className)}>
      <span className="mb-1.5 block text-[13px] font-medium text-ink-soft">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-ink-faint">{hint}</span>}
    </label>
  );
}

/** The open sheets, last one on top. Only that one answers to Escape and Tab. */
const sheets: HTMLElement[] = [];

/** A copy of a sheet that slides away after the real one is gone, so Save and Cancel leave like the X does. */
function slideAway(from: HTMLElement) {
  const phone = window.matchMedia("(max-width: 639px)").matches;
  const room = from.cloneNode(true) as HTMLElement;
  room.inert = true;
  room.setAttribute("aria-hidden", "true");
  room.style.pointerEvents = "none";
  // Its opening, and its fields', has already been seen.
  room.classList.add("sheet-leaving");
  const [scrim, sheet] = room.children as unknown as HTMLElement[];
  sheet.removeAttribute("role");
  const at = from.querySelector(".sheet-body")?.scrollTop ?? 0;
  document.body.append(room);
  const body = room.querySelector(".sheet-body");
  if (body) body.scrollTop = at;
  // The scenes behind stay paused until it's gone.
  const uncover = coverScreen();
  const timing = { duration: phone ? 300 : 160, easing: "cubic-bezier(0.32, 0.72, 0, 1)", fill: "forwards" } as const;
  const leave = () => {
    scrim.animate([{ opacity: 1 }, { opacity: 0 }], timing);
    sheet.animate([{ transform: "none", opacity: 1 }, { transform: phone ? offScreen(sheet) : "translateY(12px) scale(0.97)", opacity: phone ? 1 : 0 }], timing).onfinish = () => {
      room.remove();
      uncover();
    };
  };
  // Safari starts the clock before it has painted the copy, and would skip most of the slide.
  requestAnimationFrame(() => requestAnimationFrame(leave));
}

const FOCUSABLE = "button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex='0']";

export function Modal({
  title, subtitle, onClose, children, footer, wide, poster,
}: {
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
  /** Title in the big headline type, centered: for sheets that are part of a screen, not a form. */
  poster?: boolean;
}) {
  const room = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const scrim = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const close = useSheetDrag({ sheet, scrim, body, onClose, enabled: true });
  useKeyboardRoom(room);

  // The keyboard goes with the sheet: in when it opens, round inside it, and back where it was after.
  const [back] = useState(() => (typeof document === "undefined" ? null : (document.activeElement as HTMLElement | null)));
  useLayoutEffect(() => {
    const el = room.current!;
    const box = sheet.current!;
    sheets.push(el);
    if (!box.contains(document.activeElement)) box.focus({ preventScroll: true });
    const born = performance.now();
    return () => {
      sheets.splice(sheets.indexOf(el), 1);
      if (back?.isConnected) back.focus({ preventScroll: true });
      // (In development React opens everything twice, the first time for no time at all.)
      if (!box.hasAttribute("data-left") && performance.now() - born > 60 && !lessMotion()) slideAway(el);
    };
  }, [back]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (sheets[sheets.length - 1] !== room.current) return;
      if (e.key === "Escape") close();
      if (e.key !== "Tab") return;
      const all = [...room.current!.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((x) => x.offsetParent && !x.closest("[inert]"));
      const [first, last] = [all[0], all[all.length - 1]];
      const at = document.activeElement;
      if (!first) return;
      const out = !room.current!.contains(at) || at === sheet.current;
      if (e.shiftKey ? out || at === first : at === last) {
        e.preventDefault();
        (e.shiftKey ? last : first).focus();
      }
    };
    document.addEventListener("keydown", onKey);
    const unlock = lockScroll();
    const uncover = coverScreen();
    return () => {
      uncover();
      document.removeEventListener("keydown", onKey);
      unlock();
    };
  }, [close]);

  // On the body, not inside the screen: a screen is its own layer, so the tab bar would sit on top.
  if (typeof document === "undefined") return null;
  return createPortal(
    <div ref={room} className="sheet-room fixed inset-0 z-50 flex items-end justify-center sm:items-center">
      <div
        ref={scrim}
        aria-hidden
        className="scrim-in fixed inset-0 bg-scrim"
        onMouseDown={close}
      />
      <div
        ref={sheet}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={cx(
          "sheet-in sheet-surface relative flex w-full flex-col outline-none rounded-t-[28px] sm:rounded-[28px]",
          wide ? "sm:max-w-3xl" : "sm:max-w-lg",
        )}
      >
        <div className="sheet-grab shrink-0 touch-none">
          <div aria-hidden className="mx-auto mt-2.5 h-[5px] w-10 rounded-full bg-ink/20 sm:hidden" />
          <div className={cx("relative px-5", poster ? "pb-4 pt-5 text-center" : "flex items-start justify-between gap-4 pb-3 pt-3 sm:pt-5")}>
            <div className={cx("min-w-0", poster && "px-9")}>
              <h2 className={poster ? "poster whole text-balance text-[34px] leading-[0.95] text-ink" : "whole text-lg font-semibold tracking-[-0.01em] text-ink"}>{title}</h2>
              {subtitle && <p className={cx("whole text-ink-soft", poster ? "mt-2 text-balance text-[15px] leading-snug" : "mt-0.5 text-sm")}>{subtitle}</p>}
            </div>
            <div className={cx("shrink-0", poster && "absolute right-3 top-3")}>
              <IconButton label="Close" onClick={close} data-no-drag>
                <X className="size-4" />
              </IconButton>
            </div>
          </div>
        </div>
        <div ref={body} className="sheet-body min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-5 pt-1">{children}</div>
        {footer && (
          <div className="sheet-foot flex flex-wrap items-center justify-end gap-2 border-t border-line-soft px-5 py-3">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}

/** A time you tap to change: written like you'd say it ("7 PM"), with the device's own picker behind it. */
export function TimeTap({ label, value, onChange, className }: { label: string; value: string; onChange: (v: string) => void; className?: string }) {
  return (
    <span className={cx("relative inline-block whitespace-nowrap rounded-2xl focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent-ink", className)}>
      <span aria-hidden>{value ? formatTime(value).replace(/:00(?=\s|$)/, "") : "Set"}</span>
      <input type="time" step={900} aria-label={label} value={value} onChange={(e) => e.target.value && onChange(e.target.value)}
        onClick={(e) => {
          try {
            e.currentTarget.showPicker();
          } catch {
            // Older browsers open it themselves.
          }
        }}
        className="absolute inset-0 size-full cursor-pointer opacity-0" />
    </span>
  );
}

/** Height-animated show/hide. Children stay mounted so the close animates too. */
export function Collapse({ open, children }: { open: boolean; children: ReactNode }) {
  return (
    <div className="disclosure" data-open={open} aria-hidden={!open} inert={!open}>
      <div>{children}</div>
    </div>
  );
}

export type MenuItem = {
  label: string;
  icon?: ReactNode;
  hint?: string;
  onSelect: () => void;
};

/** Opens a menu upward when it would run under the phone's tab bar, or off the screen. With too little room either way, it scrolls. */
function placeMenu(menu: HTMLDivElement | null) {
  const at = menu?.parentElement?.getBoundingClientRect();
  if (!menu || !at) return;
  const floor = window.innerHeight - (window.matchMedia(RAIL).matches ? 8 : 116);
  const [below, above] = [floor - at.bottom - 8, at.top - 16];
  const up = menu.offsetHeight > below && above > below;
  menu.toggleAttribute("data-up", up);
  menu.style.maxHeight = `${Math.max(140, up ? above : below)}px`;
}

/** A small dropdown anchored to its button. Closes on outside click, Escape or select. */
export function Menu({
  trigger, items, label,
}: {
  trigger: (props: { open: boolean; toggle: () => void }) => ReactNode;
  items: MenuItem[];
  label: string;
}) {
  const [open, setOpen] = useState(false);
  // While closing, the menu stays up for its fade-out.
  const [leaving, setLeaving] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const dismiss = () => setLeaving(true);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !ref.current?.contains(e.target as Node)) {
        setLeaving(true);
      }
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    // Turning the screen moves the button, so the menu closes, as menus on a phone do.
    let width = 0;
    const turned = new ResizeObserver(([page]) => {
      const now = Math.round(page.contentRect.width);
      if (width && now !== width) setLeaving(true);
      width = now;
    });
    turned.observe(document.documentElement);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
      turned.disconnect();
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      {trigger({
        open: open && !leaving,
        toggle: () => {
          if (open && !leaving) dismiss();
          else {
            setLeaving(false);
            setOpen(true);
          }
        },
      })}
      {open && (
        <div
          ref={placeMenu}
          role="menu"
          aria-label={label}
          onAnimationEnd={(e) => {
            if (leaving && e.target === e.currentTarget) {
              setOpen(false);
              setLeaving(false);
            }
          }}
          className={cx(leaving ? "pop-out" : "pop-in", "menu no-bar absolute right-0 mt-1.5 z-30 w-64 overflow-y-auto overscroll-contain rounded-xl border border-line bg-card p-1 shadow-[var(--shadow-pop)]")}
        >
          {items.map((item) => (
            <button
              key={item.label}
              type="button"
              role="menuitem"
              onClick={() => {
                dismiss();
                item.onSelect();
              }}
              className="flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm text-ink transition-colors hover:bg-line-soft"
            >
              {item.icon && <span className="mt-0.5 text-ink-soft">{item.icon}</span>}
              <span className="min-w-0">
                <span className="block font-medium">{item.label}</span>
                {item.hint && <span className="block text-xs text-ink-faint">{item.hint}</span>}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
