"use client";

import { X } from "lucide-react";
import {
  useEffect, useRef, useState,
  type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode,
} from "react";
import type { CourseStatus } from "@/lib/gradeEngine";
import { useSheetDrag } from "@/lib/useSheetDrag";

export const cx = (...parts: (string | false | null | undefined)[]) =>
  parts.filter(Boolean).join(" ");

export function formatPct(value: number | null, decimals = 1): string {
  return value === null ? "—" : `${value.toFixed(decimals)}%`;
}

/** Rolls smoothly to a new value. */
export function AnimatedNumber({
  value, decimals = 1, suffix = "", className,
}: {
  value: number | null;
  decimals?: number;
  suffix?: string;
  className?: string;
}) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);

  useEffect(() => {
    const start = from.current;
    if (value === null || start === null || start === value) {
      from.current = value;
      const id = requestAnimationFrame(() => setShown(value));
      return () => cancelAnimationFrame(id);
    }
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const duration = reduce ? 0 : 520;
    const t0 = performance.now();
    let raf = requestAnimationFrame(function tick(t) {
      const p = duration === 0 ? 1 : Math.min(1, (t - t0) / duration);
      const eased = 1 - Math.pow(1 - p, 4);
      const current = start + (value - start) * eased;
      from.current = current;
      setShown(current);
      if (p < 1) raf = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(raf);
  }, [value]);

  return (
    <span className={cx("tabular", className)}>
      {shown === null ? "—" : `${shown.toFixed(decimals)}${suffix}`}
    </span>
  );
}

const STATUS_META: Record<CourseStatus, { label: string; chip: string; dot: string }> = {
  ON_TRACK: { label: "On track", chip: "bg-ok-soft text-ok", dot: "bg-ok" },
  STRETCH: { label: "Tight", chip: "bg-warn-soft text-warn", dot: "bg-warn" },
  IMPOSSIBLE: { label: "Out of reach", chip: "bg-bad-soft text-bad", dot: "bg-bad" },
};

export function StatusBadge({ status }: { status: CourseStatus }) {
  const m = STATUS_META[status];
  return (
    <span
      className={cx(
        "inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium",
        m.chip,
      )}
    >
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

export function Modal({
  title, subtitle, onClose, children, footer, wide,
}: {
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
}) {
  const sheet = useRef<HTMLDivElement>(null);
  const scrim = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const close = useSheetDrag({ sheet, scrim, body, onClose, enabled: true });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [close]);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-6">
      <div
        ref={scrim}
        aria-hidden
        className="scrim-in absolute inset-0 bg-scrim backdrop-blur-[2px]"
        onMouseDown={close}
      />
      <div
        ref={sheet}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={cx(
          "sheet-in sheet-surface relative flex max-h-[92dvh] w-full flex-col rounded-t-[28px] sm:rounded-[28px]",
          wide ? "sm:max-w-3xl" : "sm:max-w-lg",
        )}
      >
        <div className="sheet-grab shrink-0 touch-none">
          <div aria-hidden className="mx-auto mt-2.5 h-[5px] w-10 rounded-full bg-ink/20 sm:hidden" />
          <div className="flex items-start justify-between gap-4 px-5 pb-3 pt-3 sm:pt-5">
            <div className="min-w-0">
              <h2 className="text-lg font-semibold tracking-[-0.01em] text-ink">{title}</h2>
              {subtitle && <p className="mt-0.5 text-sm text-ink-soft">{subtitle}</p>}
            </div>
            <IconButton label="Close" onClick={close} data-no-drag>
              <X className="size-4" />
            </IconButton>
          </div>
        </div>
        <div ref={body} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-5 pt-1">{children}</div>
        {footer && (
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line-soft px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            {footer}
          </div>
        )}
      </div>
    </div>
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

/** A small dropdown anchored to its button. Closes on outside click, Escape or select. */
export function Menu({
  trigger, items, label,
}: {
  trigger: (props: { open: boolean; toggle: () => void }) => ReactNode;
  items: MenuItem[];
  label: string;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !ref.current?.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      {trigger({ open, toggle: () => setOpen((v) => !v) })}
      {open && (
        <div
          role="menu"
          aria-label={label}
          className="pop-in absolute right-0 z-30 mt-1.5 w-64 rounded-xl border border-line bg-card p-1 shadow-[var(--shadow-pop)]"
        >
          {items.map((item) => (
            <button
              key={item.label}
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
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
