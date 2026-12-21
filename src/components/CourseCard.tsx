"use client";

import { Check, Pencil } from "lucide-react";
import { useState, type CSSProperties } from "react";
import {
  assignmentPercent, describeDue, percentToGpa, projectFinalGrade, type TargetRequirements,
  type UpcomingWeight,
} from "@/lib/gradeEngine";
import { useStore } from "@/lib/store";
import type { Assignment, Course } from "@/lib/types";
import { AnimatedNumber, Button, IconButton, Input, cx, formatPct } from "./ui";

/** Accepts "45" (points) or "90%" (percent of points possible). */
export function parseScoreInput(raw: string, possible: number): number | null {
  const s = raw.trim();
  if (!s) return null;
  const pct = /^(\d+(?:\.\d+)?)\s*%$/.exec(s);
  const n = pct ? (Number(pct[1]) / 100) * possible : Number(s);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : null;
}

/** Graded work for one course, with category scores and dropped scores struck through. */
export function GradedList({
  course, req, onEditAssignment,
}: {
  course: Course;
  req: TargetRequirements;
  /** Left out when grades can't be edited here (they come from Canvas). */
  onEditAssignment?: (a: Assignment) => void;
}) {
  const graded = course.assignments.filter((a) => a.status === "completed");
  const dropped = new Set(req.categories.flatMap((c) => c.droppedIds));
  const categoryName = (id: string) => course.categories.find((c) => c.id === id)?.name ?? "";
  return (
    <div>
      <div className="mb-2 flex flex-wrap gap-1.5">
        {req.categories.map((c) => (
          <span key={c.categoryId} className="tabular rounded-md bg-line-soft px-2 py-1 text-xs text-ink-soft">
            {c.name} {c.weight}%{" "}
            <b className="pv font-semibold text-ink">{formatPct(c.currentScore)}</b>
          </span>
        ))}
      </div>
      {graded.length === 0 ? (
        <p className="text-sm text-ink-faint">Nothing graded yet.</p>
      ) : (
        <ul className="arrive">
          {graded.map((a) => (
            <li key={a.id} className="flex items-center justify-between gap-3 py-1.5 text-sm">
              <div className="min-w-0">
                <span className={cx("block truncate", dropped.has(a.id) && "text-ink-faint line-through")}>
                  {a.title}
                </span>
                <span className="text-xs text-ink-faint">
                  {categoryName(a.categoryId)}
                  {dropped.has(a.id) && ", dropped (lowest)"}
                </span>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <span className="tabular text-ink-faint">
                  {a.pointsEarned}/{a.pointsPossible}
                </span>
                <span className="pv tabular w-14 text-right font-medium">{formatPct(assignmentPercent(a))}</span>
                {onEditAssignment && (
                  <IconButton label={`Edit ${a.title}`} onClick={() => onEditAssignment(a)}>
                    <Pencil className="size-3.5" />
                  </IconButton>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function headline(req: TargetRequirements): string {
  const target = formatPct(req.targetGrade);
  if (req.requiredAverage === null) {
    return req.currentGrade === null
      ? "Add assignments to start tracking this course."
      : `All listed work is graded. Final grade: ${formatPct(req.maxAchievable)}.`;
  }
  const left = `the remaining ${req.remainingWeight.toFixed(0)}% of the course`;
  if (req.targetSecured) return `Your ${target} target is secured, whatever happens on ${left}.`;
  if (req.status === "IMPOSSIBLE") {
    return `Hitting ${target} would take ${formatPct(req.requiredAverage)} on ${left}. The best you can still finish with is ${formatPct(req.maxAchievable)}, so every point you add from here counts.`;
  }
  if (req.status === "STRETCH") {
    return `You need to average ${formatPct(req.requiredAverage)} on ${left}, which is ${req.gradeGap.toFixed(1)} points above your current pace.`;
  }
  return `Average ${formatPct(req.requiredAverage)} on ${left} and you finish at ${target}.`;
}

/** Locked-in points, points still in play, and where the target sits. */
export function Runway({ req }: { req: TargetRequirements }) {
  const earned = Math.min(100, req.minAchievable);
  const max = Math.min(100, req.maxAchievable);
  const target = Math.min(100, Math.max(0, req.targetGrade));
  const glide = "transition-[width,left] duration-500 [transition-timing-function:var(--ease-out)]";
  return (
    <div>
      <div className="relative h-1.5 rounded-full bg-track">
        <div
          className={cx("grow-in absolute inset-y-0 left-0 rounded-full bg-accent-mark/20", glide)}
          style={{ width: `${max}%` }}
        />
        <div
          className={cx("grow-in absolute inset-y-0 left-0 rounded-full bg-accent-mark", glide)}
          style={{ width: `${earned}%` }}
        />
        <div
          className={cx("absolute -inset-y-1.5 w-[2px] rounded-full bg-ink", glide)}
          style={{ left: `calc(${target}% - 1px)` }}
          title={`Target ${formatPct(req.targetGrade)}`}
        />
      </div>
      <div className="tabular mt-2 flex justify-between gap-x-3 whitespace-nowrap text-xs text-ink-faint">
        <span>{earned.toFixed(1)} pts locked in</span>
        <span>up to {req.maxAchievable.toFixed(1)}% possible</span>
      </div>
    </div>
  );
}

export function UpcomingRow({
  courseId, item, onEdit, autoLog = false,
}: {
  courseId: string;
  item: UpcomingWeight;
  /** Left out when grades can't be logged or edited here (they come from Canvas). */
  onEdit?: () => void;
  /** Open with the score box showing (the course screen's Log grade button). */
  autoLog?: boolean;
}) {
  const { logGrade } = useStore();
  const { assignment: a } = item;
  const [logging, setLogging] = useState(autoLog);
  const [value, setValue] = useState("");
  const parsed = parseScoreInput(value, a.pointsPossible);
  const soon = item.daysUntil !== null && item.daysUntil <= 7;
  const overdue = item.daysUntil !== null && item.daysUntil < 0;

  const submit = () => {
    if (parsed === null) return;
    logGrade(courseId, a.id, parsed);
    setValue("");
    setLogging(false);
  };

  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 px-5 py-2.5">
      <div className="min-w-0 flex-1 basis-40">
        <div className="truncate text-sm font-medium">{a.title}</div>
        <div className="mt-0.5 flex flex-wrap gap-x-2 text-xs text-ink-faint">
          <span>{item.categoryName}</span>
          <span className="tabular text-ink-soft">{item.weight.toFixed(1)}% of grade</span>
          <span className={cx(overdue ? "text-bad" : soon ? "font-medium text-warn" : "")}>
            {describeDue(item.daysUntil)}
          </span>
        </div>
      </div>
      {logging ? (
        <form
          className="flex w-full items-center gap-1.5 sm:w-auto"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
          onKeyDown={(e) => e.key === "Escape" && setLogging(false)}
        >
          <Input
            autoFocus
            value={value}
            onChange={(e) => setValue(e.target.value)}
            inputMode="decimal"
            placeholder="pts or %"
            aria-label={`Score for ${a.title}`}
            className="h-8 flex-1 text-right sm:w-24 sm:flex-none"
          />
          <span className="tabular shrink-0 whitespace-nowrap text-sm text-ink-faint">/ {a.pointsPossible}</span>
          <Button size="sm" variant="primary" type="submit" disabled={parsed === null}>
            <Check className="size-3.5" />
            Save
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setLogging(false)}>
            Cancel
          </Button>
        </form>
      ) : onEdit && (
        <div className="-mr-2 flex shrink-0 items-center">
          <Button size="sm" variant="ghost" className="!text-accent-ink hover:!bg-accent-soft" onClick={() => setLogging(true)}>
            Log grade
          </Button>
          <IconButton label={`Edit ${a.title}`} onClick={onEdit}>
            <Pencil className="size-3.5" />
          </IconButton>
        </div>
      )}
    </li>
  );
}

/** Drag hypothetical scores and see the projected final grade. Nothing is saved. */
export function WhatIfPanel({
  course, req, upcoming,
}: {
  course: Course;
  req: TargetRequirements;
  upcoming: UpcomingWeight[];
}) {
  // Start at exactly the required average, so the first projection lands on the target.
  const start = Math.min(100, Math.max(0, Math.round((req.requiredAverage ?? req.currentGrade ?? 85) * 10) / 10));
  const [all, setAll] = useState(start);
  const [scores, setScores] = useState<Record<string, number>>({});
  const final = projectFinalGrade(course, scores, all);
  const diff = final - course.targetGrade;
  const { letter } = percentToGpa(final);

  return (
    <div className="mx-5 mb-2 mt-2 rounded-xl bg-accent-soft p-4">
      <div>
        <div className="text-xs text-ink-soft">Projected final grade</div>
        <div className="mt-0.5 flex flex-wrap items-baseline gap-x-2 gap-y-1">
          <span className="text-[28px] font-semibold tracking-[-0.03em]">
            <AnimatedNumber value={final} suffix="%" />
          </span>
          <span className="text-sm font-medium text-ink-soft">{letter}</span>
        <span
          className={cx(
            "tabular ml-auto self-center whitespace-nowrap rounded-md px-2 py-1 text-xs font-medium",
            diff >= 0 ? "bg-ok-soft text-ok" : "bg-bad-soft text-bad",
          )}
        >
          {diff >= 0 ? "+" : "-"}
          {Math.abs(diff).toFixed(1)} vs {formatPct(course.targetGrade)} target
        </span>
        </div>
      </div>

      <WhatIfSlider
        label="Everything left"
        hint="Sets every assignment below at once"
        value={all}
        onChange={(v) => {
          setAll(v);
          setScores({});
        }}
        strong
      />
      <div className="mt-1 divide-y divide-accent/15">
        {upcoming.map((u) => (
          <WhatIfSlider
            key={u.assignment.id}
            label={u.assignment.title}
            hint={`${u.weight.toFixed(1)}% of grade`}
            value={scores[u.assignment.id] ?? all}
            onChange={(v) => setScores((s) => ({ ...s, [u.assignment.id]: v }))}
          />
        ))}
      </div>
      <p className="mt-2 max-w-[60ch] text-xs text-ink-faint">
        Just a preview, nothing is saved. Unlisted work counts as &ldquo;Everything left&rdquo;.
      </p>
    </div>
  );
}

function WhatIfSlider({
  label, hint, value, onChange, strong,
}: {
  label: string;
  hint: string;
  value: number;
  onChange: (v: number) => void;
  strong?: boolean;
}) {
  return (
    <label className="block py-2.5">
      <span className="flex items-baseline justify-between gap-3 text-sm">
        <span className={cx("min-w-0 truncate", strong ? "font-semibold" : "font-medium")}>{label}</span>
        <AnimatedNumber value={value} decimals={value % 1 ? 1 : 0} suffix="%" className="shrink-0 font-semibold" />
      </span>
      <span className="block text-xs text-ink-faint">{hint}</span>
      <input
        type="range"
        min={0}
        max={100}
        step={0.5}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="budget mt-1 w-full"
        style={{ "--p": value / 100 } as CSSProperties}
        aria-label={`${label} score`}
      />
    </label>
  );
}
