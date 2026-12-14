"use client";

import { Clock } from "lucide-react";
import { PRIORITY_WEIGHTS, UPCOMING_WINDOW_DAYS, type StudyPlan } from "@/lib/gradeEngine";
import { AnimatedNumber, cx, statusDot } from "./ui";

export function AllocationPanel({ plan }: { plan: StudyPlan }) {
  const rows = [...plan.allocations].sort((a, b) => b.hours - a.hours);
  const maxHours = Math.max(...rows.map((r) => r.hours), 0.5);

  return (
    <div className="rounded-2xl border border-line bg-card">
      <div className="flex items-center justify-between gap-3 border-b border-line-soft px-5 py-4">
        <div className="flex items-center gap-2 text-sm text-ink-soft">
          <Clock className="size-4" />
          Allocated this week
        </div>
        <div className="tabular text-sm">
          <AnimatedNumber value={plan.totalAllocated} className="font-semibold text-ink" />
          <span className="text-ink-faint"> / {plan.budget} hrs</span>
        </div>
      </div>

      {rows.length === 0 ? (
        <p className="px-5 py-8 text-center text-sm text-ink-soft">
          Add a course to see where your hours should go.
        </p>
      ) : (
        <ul className="divide-y divide-line-soft">
          {rows.map((row) => {
            const [, ...rest] = row.explanation.split(" — ");
            return (
              <li key={row.courseId} className="px-5 py-4">
                <div className="flex items-baseline justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className={cx("size-2 shrink-0 rounded-full", statusDot(row.status))} />
                    <span className="truncate font-medium">{row.courseName}</span>
                  </div>
                  <div className="shrink-0">
                    <AnimatedNumber
                      value={row.hours}
                      className="font-serif text-2xl font-semibold tracking-tight"
                    />
                    <span className="ml-1 text-sm text-ink-soft">hrs</span>
                  </div>
                </div>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-line-soft">
                  <div
                    className="h-full rounded-full bg-accent transition-[width] duration-500 ease-out"
                    style={{ width: `${(row.hours / maxHours) * 100}%` }}
                  />
                </div>
                <p className="mt-2.5 text-sm leading-relaxed text-ink-soft">{rest.join(" — ")}</p>
                <div className="mt-2.5 flex flex-wrap gap-1.5 text-xs text-ink-soft">
                  <Chip>
                    Gap <b>+{row.factors.gradeGap.toFixed(1)}</b> pts
                  </Chip>
                  <Chip>
                    <b>{row.factors.upcomingWeight.toFixed(1)}%</b> due ≤ {UPCOMING_WINDOW_DAYS}d
                  </Chip>
                  <Chip>
                    Difficulty <b>×{row.factors.difficultyMultiplier.toFixed(2)}</b>
                  </Chip>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <p className="border-t border-line-soft px-5 py-3 text-xs leading-relaxed text-ink-faint">
        Priority = ({PRIORITY_WEIGHTS.base} + {PRIORITY_WEIGHTS.gradeGap} × grade gap +{" "}
        {PRIORITY_WEIGHTS.upcomingWeight} × weight due soon) × difficulty. Hours follow each
        course&apos;s share of total priority, rounded to the half hour.
      </p>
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
