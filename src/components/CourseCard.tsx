"use client";

import { Pencil, X } from "lucide-react";
import { useState, type CSSProperties } from "react";
import {
  assignmentPercent, describeDue, percentToGpa, projectFinalGrade, type TargetRequirements,
  type UpcomingWeight,
} from "@/lib/gradeEngine";
import { parseScore } from "@/lib/score";
import { useStore } from "@/lib/store";
import type { Assignment, Course } from "@/lib/types";
import { AnimatedNumber, Button, IconButton, Input, cx, formatPct } from "./ui";

// Points or percent: whichever they used last, until the app closes.
let typesPercent = false;

/** Graded work for one course, with category scores and dropped scores struck through. */
export function GradedList({
  course, req, onEditAssignment,
}: {
  course: Course;
  req: TargetRequirements;
  /** Left out when grades can't be edited here (they come from Canvas). */
  onEditAssignment?: (a: Assignment) => void;
}) {
  // Waiting for a grade first, then the newest grades.
  const graded = course.assignments
    .filter((a) => a.status === "completed")
    .sort((a, b) => Number(a.pointsEarned !== null) - Number(b.pointsEarned !== null) || (b.dueDate ?? "").localeCompare(a.dueDate ?? ""));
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
                <span className={cx("whole block leading-snug", dropped.has(a.id) && "text-ink-faint line-through")}>
                  {a.title}
                </span>
                <span className="text-xs text-ink-faint">
                  {categoryName(a.categoryId)}
                  {dropped.has(a.id) && ", dropped (lowest)"}
                </span>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {a.pointsEarned === null ? (
                  <span className="text-ink-faint">No grade yet</span>
                ) : (
                  <>
                    <span className="tabular text-ink-faint">
                      {a.pointsEarned}/{a.pointsPossible}
                    </span>
                    <span className="pv tabular w-14 text-right font-medium">{formatPct(assignmentPercent(a))}</span>
                  </>
                )}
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
  // A phone's number keyboard has no % or /, so the unit is a switch.
  const [percent, setPercent] = useState(typesPercent);
  const parsed = parseScore(value, a.pointsPossible, percent);
  const worth = parsed ? Math.round((parsed.earned / (parsed.possible ?? a.pointsPossible)) * 1000) / 10 : null;
  const soon = item.daysUntil !== null && item.daysUntil <= 7;
  const overdue = item.daysUntil !== null && item.daysUntil < 0;

  const submit = () => {
    if (parsed === null) return;
    logGrade(courseId, a.id, parsed.earned, parsed.possible);
    setValue("");
    setLogging(false);
  };

  return (
    <li className="py-3.5">
      <div className="flex items-baseline justify-between gap-3">
        <span className="whole min-w-0 text-[17px] font-semibold leading-snug tracking-[-0.01em]">{a.title}</span>
        <span className="poster shrink-0 text-[26px] leading-none" title="Share of your final grade">{Number(item.weight.toFixed(1))}%</span>
      </div>
      {/* How much it moves your grade: the longer the bar, the more it's worth. */}
      <span aria-hidden className="weight-bar mt-2 block h-2.5 rounded-full" style={{ width: `${Math.max(4, Math.min(100, item.weight * 3.4))}%` }} />
      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-2">
      <div className="flex min-h-8 min-w-0 flex-1 flex-wrap items-center gap-x-2 text-[14px] text-ink-soft">
        <span className={cx(overdue ? "font-semibold text-bad" : soon && "font-semibold text-bloom")}>{describeDue(item.daysUntil)}</span>
        <span>{item.categoryName}</span>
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
            placeholder={percent ? "90" : "Points"}
            aria-label={`Score for ${a.title}`}
            className="h-10 flex-1 text-right sm:w-24 sm:flex-none"
          />
          <span role="radiogroup" aria-label="Typed as" className="seg relative grid h-10 shrink-0 grid-cols-2 rounded-full p-1" style={{ "--i": percent ? 1 : 0, "--n": 2 } as CSSProperties}>
            <span aria-hidden className="seg-pill" />
            {[false, true].map((p) => (
              <button key={String(p)} type="button" role="radio" aria-checked={percent === p} aria-label={p ? "Percent" : `Points out of ${a.pointsPossible}`}
                onClick={() => setPercent((typesPercent = p))}
                className={cx("tabular relative z-10 h-8 min-w-11 whitespace-nowrap rounded-full px-2 text-[14px] font-semibold transition-colors duration-200", percent === p ? "text-ink" : "text-ink-soft")}>
                {p ? "%" : `/ ${a.pointsPossible}`}
              </button>
            ))}
          </span>
          <Button size="sm" variant="primary" type="submit" className="!h-10 min-w-[76px] !rounded-full" disabled={parsed === null}>
            {worth === null ? "Save" : `Save ${worth}%`}
          </Button>
          <IconButton label="Cancel" className="!size-10" onClick={() => setLogging(false)}>
            <X className="size-4" />
          </IconButton>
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
      </div>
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
    <div className="mb-4 mt-2 rounded-[22px] bg-accent-soft p-5">
      <div>
        <div className="text-xs text-ink-soft">Projected final grade</div>
        <div className="mt-0.5 flex flex-wrap items-baseline gap-x-2 gap-y-1">
          <span className="poster text-[44px] leading-none">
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
        <span className={cx("whole min-w-0", strong ? "font-semibold" : "font-medium")}>{label}</span>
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
