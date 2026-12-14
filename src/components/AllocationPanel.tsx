"use client";

import { ChevronDown } from "lucide-react";
import { useState } from "react";
import { PRIORITY_WEIGHTS, UPCOMING_WINDOW_DAYS, type StudyPlan } from "@/lib/gradeEngine";
import { AnimatedNumber, Collapse, cx, statusDot } from "./ui";

/** Hours per course this week; the reasoning sits one tap away. */
export function AllocationPanel({ plan }: { plan: StudyPlan }) {
  const rows = [...plan.allocations].sort((a, b) => b.hours - a.hours);
  const maxHours = Math.max(...rows.map((r) => r.hours), 0.5);
  const [open, setOpen] = useState<string | null>(null);
  const [showHow, setShowHow] = useState(false);

  return (
    <div className="surface overflow-hidden">
      <div className="flex items-baseline justify-between gap-3 px-5 pb-1 pt-4">
        <span className="text-[13px] text-ink-soft">Planned</span>
        <span className="tabular text-sm text-ink-soft">
          <AnimatedNumber value={plan.totalAllocated} className="font-semibold text-ink" /> of{" "}
          {plan.budget} hrs
        </span>
      </div>

      {rows.length === 0 ? (
        <p className="px-5 pb-6 pt-4 text-sm text-ink-soft">
          Add a course to see where your hours should go.
        </p>
      ) : (
        <ul className="pb-1">
          {rows.map((row) => {
            const [, ...rest] = row.explanation.split(" — ");
            const isOpen = open === row.courseId;
            return (
              <li key={row.courseId}>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpen(isOpen ? null : row.courseId)}
                  className="group w-full px-5 py-3 text-left transition-colors hover:bg-line-soft/60"
                >
                  <span className="flex items-baseline justify-between gap-3">
                    <span className="flex min-w-0 items-center gap-2">
                      <span className={cx("size-1.5 shrink-0 rounded-full", statusDot(row.status))} />
                      <span className="truncate text-sm font-medium">{row.courseName}</span>
                    </span>
                    <span className="flex shrink-0 items-baseline gap-1">
                      <AnimatedNumber
                        value={row.hours}
                        className="text-xl font-semibold tracking-[-0.03em]"
                      />
                      <span className="text-xs text-ink-soft">hrs</span>
                      <ChevronDown
                        className={cx(
                          "ml-1 size-3.5 self-center text-ink-faint transition-transform duration-200",
                          isOpen && "rotate-180",
                        )}
                      />
                    </span>
                  </span>
                  <span className="mt-2 block h-1 overflow-hidden rounded-full bg-line-soft">
                    <span
                      className="block h-full rounded-full bg-accent transition-[width] duration-500 [transition-timing-function:var(--ease-out)]"
                      style={{ width: `${(row.hours / maxHours) * 100}%` }}
                    />
                  </span>
                </button>
                <Collapse open={isOpen}>
                  <div className="px-5 pb-3">
                    <p className="text-[13px] leading-relaxed text-ink-soft">{rest.join(" — ")}</p>
                    <div className="mt-2 flex flex-wrap gap-1.5 text-xs text-ink-soft">
                      <Chip>
                        Gap <b>+{row.factors.gradeGap.toFixed(1)}</b> pts
                      </Chip>
                      <Chip>
                        <b>{row.factors.upcomingWeight.toFixed(1)}%</b> due in {UPCOMING_WINDOW_DAYS} days
                      </Chip>
                      <Chip>
                        Difficulty <b>×{row.factors.difficultyMultiplier.toFixed(2)}</b>
                      </Chip>
                    </div>
                  </div>
                </Collapse>
              </li>
            );
          })}
        </ul>
      )}

      <div className="border-t border-line-soft">
        <button
          type="button"
          aria-expanded={showHow}
          onClick={() => setShowHow((v) => !v)}
          className="flex w-full items-center justify-between px-5 py-2.5 text-xs text-ink-faint transition-colors hover:text-ink-soft"
        >
          How hours are split
          <ChevronDown className={cx("size-3.5 transition-transform duration-200", showHow && "rotate-180")} />
        </button>
        <Collapse open={showHow}>
          <p className="px-5 pb-3 text-xs leading-relaxed text-ink-faint">
            Priority = ({PRIORITY_WEIGHTS.base} + {PRIORITY_WEIGHTS.gradeGap} × grade gap +{" "}
            {PRIORITY_WEIGHTS.upcomingWeight} × weight due soon) × difficulty. Hours follow each
            course&apos;s share of total priority, rounded to the half hour.
          </p>
        </Collapse>
      </div>
    </div>
  );
}

function Chip({ children }: { children: React.ReactNode }) {
  return (
    <span className="tabular rounded-md bg-line-soft px-2 py-1 [&>b]:font-semibold [&>b]:text-ink">
      {children}
    </span>
  );
}
