"use client";

import type { CSSProperties, KeyboardEvent } from "react";
import { arcPath, gradeToAngle, labelAngles, pointAt } from "@/lib/dial";
import { AnimatedNumber, cx } from "./ui";

/**
 * The half-circle grade dial (Piemaker reference): the inner arc fills to the
 * current grade with a tick at the target; course names ride the outer ring,
 * with the selected one at the top. Choosing another course swings the ring.
 */

// SVG geometry (viewBox 400 x 228). Label radius is mirrored in CSS as a
// percentage of the container width so the HTML labels line up with the SVG.
const W = 400;
const H = 228;
const CX = 200;
const CY = 214;
const R_GRADE = 140;
const R_RING = 168;
const LABEL_R_PCT = (186 / W) * 100;

export interface DialCourse {
  id: string;
  name: string;
}

export function GradeDial({
  courses, selectedId, current, target, needed, onSelect, compact = false,
}: {
  courses: DialCourse[];
  selectedId: string;
  current: number | null;
  target: number;
  needed: number | null;
  onSelect: (id: string) => void;
  compact?: boolean;
}) {
  const selected = Math.max(0, courses.findIndex((c) => c.id === selectedId));
  const angles = labelAngles(courses.length, selected, compact ? 34 : 40);
  const currentAngle = gradeToAngle(current ?? 0);
  const targetAngle = gradeToAngle(target);
  const [tx1, ty1] = pointAt(CX, CY, R_GRADE - 14, targetAngle);
  const [tx2, ty2] = pointAt(CX, CY, R_GRADE + 14, targetAngle);

  const onKey = (e: KeyboardEvent) => {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!step || courses.length < 2) return;
    e.preventDefault();
    const next = courses[(selected + step + courses.length) % courses.length];
    onSelect(next.id);
    requestAnimationFrame(() =>
      document.querySelector<HTMLButtonElement>(`[data-dial-id="${CSS.escape(next.id)}"]`)?.focus(),
    );
  };

  return (
    <div
      className="relative mx-auto w-full max-w-[560px] select-none [container-type:inline-size]"
      style={{ aspectRatio: `${W} / ${H}` }}
    >
      <svg viewBox={`0 0 ${W} ${H}`} className="absolute inset-0 size-full overflow-visible" aria-hidden>
        {/* Outer ring the course names sit on, and the marker for the selected one. */}
        <defs>
          <linearGradient id="dial-sun" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#ff5a2e" />
            <stop offset="100%" stopColor="#ffc91f" />
          </linearGradient>
        </defs>
        <path d={arcPath(CX, CY, R_RING, -90, 90)} fill="none" className="stroke-line" strokeWidth={1} />
        <circle cx={CX} cy={CY - R_RING} r={4.5} className="fill-ink" />
        {/* Grade track, current grade, target tick. */}
        <path d={arcPath(CX, CY, R_GRADE, -90, 90)} fill="none" className="stroke-track" strokeWidth={20} strokeLinecap="round" />
        <path
          d={arcPath(CX, CY, R_GRADE, -90, 90)}
          fill="none"
          stroke="url(#dial-sun)"
          className="dial-fill"
          strokeWidth={20}
          strokeLinecap="round"
          pathLength={180}
          style={{ strokeDasharray: 180, strokeDashoffset: 180 - (currentAngle + 90) } as CSSProperties}
        />
        <line
          x1={tx1}
          y1={ty1}
          x2={tx2}
          y2={ty2}
          className="stroke-ink dial-tick"
          strokeWidth={2.5}
          strokeLinecap="round"
        />
      </svg>

      {/* Course names along the ring. Zero-size pivots at the dial centre rotate; the label hangs off each. */}
      <div role="tablist" aria-label="Courses. Use the left and right arrow keys to switch." onKeyDown={onKey} className="absolute inset-0">
        {courses.map((c, i) => {
          const isSel = i === selected;
          return (
            <span
              key={c.id}
              className="dial-pivot absolute size-0"
              style={{ left: `${(CX / W) * 100}%`, top: `${(CY / H) * 100}%`, transform: `rotate(${angles[i]}deg)` }}
            >
              <button
                type="button"
                role="tab"
                aria-selected={isSel}
                tabIndex={isSel ? 0 : -1}
                data-dial-id={c.id}
                onClick={() => onSelect(c.id)}
                title={c.name}
                className={cx(
                  "caps absolute left-0 -translate-x-1/2 truncate whitespace-nowrap rounded-full px-2 py-1 transition-[color,max-width] duration-300",
                  compact ? "!text-[9px]" : "",
                  isSel ? "max-w-[64cqw] font-semibold text-ink" : "max-w-[24cqw] text-ink-faint hover:text-ink-soft",
                )}
                style={{ bottom: `calc(${LABEL_R_PCT}cqw - 0.6em)` }}
              >
                {c.name}
              </button>
            </span>
          );
        })}
      </div>

      {/* What the dial shows, for screen readers (the drawing itself is hidden from them). */}
      <p className="sr-only" aria-live="polite">
        {courses[selected]?.name}: {current === null ? "no grades yet" : `currently ${Math.round(current * 10) / 10}%`}, goal {target}%.{" "}
        {needed === null ? "Everything is graded." : `You need ${Math.round(needed * 10) / 10}% on what's left.`}
      </p>

      {/* The answer, in the middle of the dial. */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col items-center text-center">
        <span aria-hidden className={cx("poster leading-none text-ink", compact ? "text-[15cqw]" : "text-[18cqw] sm:text-[92px]")}>
          {needed === null ? "Done" : <AnimatedNumber value={needed} suffix="%" />}
        </span>
        <span aria-hidden className={cx("mt-1.5 text-ink-soft", compact ? "text-[11px]" : "text-[13px]")}>
          {needed === null ? "Everything is graded" : "needed on the rest"}
        </span>
      </div>
    </div>
  );
}
