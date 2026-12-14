"use client";

import { X } from "lucide-react";
import {
  useEffect, useRef, useState,
  type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode,
} from "react";
import type { CourseStatus } from "@/lib/gradeEngine";

export const cx = (...parts: (string | false | null | undefined)[]) =>
  parts.filter(Boolean).join(" ");

export function formatPct(value: number | null, decimals = 1): string {
  return value === null ? "—" : `${value.toFixed(decimals)}%`;
}

/** Tweens to a new value and flashes when it changes. */
export function AnimatedNumber({
  value, decimals = 1, suffix = "", className,
}: {
  value: number | null;
  decimals?: number;
  suffix?: string;
  className?: string;
}) {
  const [shown, setShown] = useState(value);
  const [flashKey, setFlashKey] = useState(0);
  const from = useRef(value);

  useEffect(() => {
    const start = from.current;
    if (value === null || start === null || start === value) {
      from.current = value;
      const id = requestAnimationFrame(() => setShown(value));
      return () => cancelAnimationFrame(id);
    }
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const duration = reduce ? 0 : 650;
    const t0 = performance.now();
    let raf = requestAnimationFrame(function tick(t) {
      const p = duration === 0 ? 1 : Math.min(1, (t - t0) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      const current = start + (value - start) * eased;
      from.current = current;
      setShown(current);
      if (p < 1) raf = requestAnimationFrame(tick);
    });
    setFlashKey((k) => k + 1);
    return () => cancelAnimationFrame(raf);
  }, [value]);

  return (
    <span key={flashKey} className={cx("tabular", flashKey > 0 && "value-flash", className)}>
      {shown === null ? "—" : `${shown.toFixed(decimals)}${suffix}`}
    </span>
  );
}

const STATUS_META: Record<CourseStatus, { label: string; chip: string; dot: string }> = {
  ON_TRACK: { label: "On track", chip: "bg-ok-soft text-ok", dot: "bg-ok" },
  STRETCH: { label: "Stretch", chip: "bg-warn-soft text-warn", dot: "bg-warn" },
  IMPOSSIBLE: { label: "Out of reach", chip: "bg-bad-soft text-bad", dot: "bg-bad" },
};

export function StatusBadge({ status }: { status: CourseStatus }) {
  const m = STATUS_META[status];
  return (
    <span
      className={cx(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium",
        m.chip,
      )}
    >
      <span className={cx("size-1.5 rounded-full", m.dot)} />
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
        "inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg font-medium transition-colors",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
        "disabled:cursor-not-allowed disabled:opacity-50",
        size === "sm" ? "h-8 px-2.5 text-[13px]" : "h-10 px-4 text-sm",
        variant === "primary" && "bg-accent text-on-accent hover:bg-accent-strong",
        variant === "secondary" && "border border-line bg-card text-ink hover:bg-line-soft",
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
        "inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-ink-faint transition-colors",
        "hover:bg-line-soft hover:text-ink focus-visible:outline-2 focus-visible:outline-accent",
        className,
      )}
    >
      {children}
    </button>
  );
}

export const inputClass =
  "h-9 w-full min-w-0 rounded-lg border border-line bg-field px-2.5 text-sm text-ink placeholder:text-ink-faint " +
  "focus:border-accent focus:outline-2 focus:outline-accent/25 disabled:bg-line-soft";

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
      <span className="mb-1 block text-xs font-medium text-ink-soft">{label}</span>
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
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-scrim p-0 backdrop-blur-[2px] sm:items-center sm:p-6"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={cx(
          "modal-in flex max-h-[92dvh] w-full flex-col rounded-t-2xl border border-line bg-card shadow-xl sm:rounded-2xl",
          wide ? "sm:max-w-3xl" : "sm:max-w-lg",
        )}
      >
        <div className="flex items-start justify-between gap-4 border-b border-line-soft px-5 py-4">
          <div className="min-w-0">
            <h2 className="font-serif text-xl font-semibold text-ink">{title}</h2>
            {subtitle && <p className="mt-0.5 text-sm text-ink-soft">{subtitle}</p>}
          </div>
          <IconButton label="Close" onClick={onClose}>
            <X className="size-4" />
          </IconButton>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer && (
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line-soft px-5 py-3">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
