"use client";

import {
  AlertTriangle, Check, ChevronDown, FlaskConical, Pencil, Plus, RefreshCw, Settings2,
} from "lucide-react";
import { useState, type CSSProperties } from "react";
import {
  assignmentPercent, describeDue, percentToGpa, projectFinalGrade, type TargetRequirements,
  type UpcomingWeight,
} from "@/lib/gradeEngine";
import { useStore } from "@/lib/store";
import type { Assignment, Course } from "@/lib/types";
import { AnimatedNumber, Button, IconButton, Input, StatusBadge, cx, formatPct } from "./ui";

/** Accepts "45" (points) or "90%" (percent of points possible). */
export function parseScoreInput(raw: string, possible: number): number | null {
  const s = raw.trim();
  if (!s) return null;
  const pct = /^(\d+(?:\.\d+)?)\s*%$/.exec(s);
  const n = pct ? (Number(pct[1]) / 100) * possible : Number(s);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : null;
}

export function CourseCard({
  course, requirements: req, upcoming, hours, onEditCourse, onSync, onAddAssignment,
  onEditAssignment,
}: {
  course: Course;
  requirements: TargetRequirements;
  upcoming: UpcomingWeight[];
  hours: number;
  onEditCourse: () => void;
  onSync: () => void;
  onAddAssignment: () => void;
  onEditAssignment: (a: Assignment) => void;
}) {
  const { updateCourse } = useStore();
  const [showGraded, setShowGraded] = useState(false);
  const [showWhatIf, setShowWhatIf] = useState(false);
  const graded = course.assignments.filter((a) => a.status === "completed");
  const dropped = new Set(req.categories.flatMap((c) => c.droppedIds));
  const categoryName = (id: string) => course.categories.find((c) => c.id === id)?.name ?? "";
  // Round down so the adjusted target is guaranteed reachable.
  const reachableTarget = Math.floor(req.maxAchievable * 10) / 10;

  return (
    <article className="rounded-2xl border border-line bg-card">
      <div className="flex flex-wrap items-start justify-between gap-3 px-5 pt-5">
        <div className="min-w-0">
          <h3 className="font-serif text-xl font-semibold tracking-tight">{course.name}</h3>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-soft">
            <span className="flex items-center gap-1.5" title={`Difficulty ${course.difficulty} of 5`}>
              Difficulty
              <span className="flex gap-0.5" aria-hidden>
                {[1, 2, 3, 4, 5].map((i) => (
                  <span
                    key={i}
                    className={cx("size-1.5 rounded-full", i <= course.difficulty ? "bg-ink-soft" : "bg-line")}
                  />
                ))}
              </span>
            </span>
            <span className="text-ink-faint">·</span>
            <span>
              <AnimatedNumber value={hours} className="font-semibold text-ink" /> hrs this week
            </span>
            {course.source?.kind === "canvas" && (
              <>
                <span className="text-ink-faint">·</span>
                <span>From Canvas</span>
              </>
            )}
          </div>
        </div>
        <div className="flex items-center gap-1">
          <StatusBadge status={req.status} />
          {course.source?.kind === "canvas" && (
            <IconButton
              label={`Sync with Canvas (last synced ${new Date(course.source.syncedAt).toLocaleString()})`}
              onClick={onSync}
            >
              <RefreshCw className="size-4" />
            </IconButton>
          )}
          <IconButton label="Edit course" onClick={onEditCourse}>
            <Settings2 className="size-4" />
          </IconButton>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-3 gap-px overflow-hidden border-y border-line-soft bg-line-soft">
        <Stat
          label={
            <>
              <span className="sm:hidden">Current</span>
              <span className="hidden sm:inline">Current grade</span>
            </>
          }
        >
          <AnimatedNumber value={req.currentGrade} suffix="%" />
        </Stat>
        <Stat
          label={
            <>
              <span className="sm:hidden">Needed</span>
              <span className="hidden sm:inline">Required on remaining</span>
            </>
          }
          tone={req.status === "IMPOSSIBLE" ? "bad" : req.status === "STRETCH" ? "warn" : "ok"}
        >
          <AnimatedNumber value={req.requiredAverage} suffix="%" />
        </Stat>
        <Stat label="Target">
          <AnimatedNumber value={course.targetGrade} suffix="%" />
        </Stat>
      </div>

      <div className="px-5 pt-4">
        <Runway req={req} />
        <p className="mt-2 text-sm text-ink-soft">{headline(req)}</p>
      </div>

      {req.status === "IMPOSSIBLE" && (
        <div className="mx-5 mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-bad/20 bg-bad-soft px-4 py-3">
          <div className="flex items-start gap-2.5 text-sm text-bad">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            <span>
              A {formatPct(course.targetGrade)} final grade is no longer mathematically possible.
              The most you can finish with is{" "}
              <b className="font-semibold">{formatPct(req.maxAchievable)}</b>.
            </span>
          </div>
          <Button
            size="sm"
            variant="danger"
            onClick={() => updateCourse(course.id, { targetGrade: reachableTarget })}
          >
            Set target to {formatPct(reachableTarget)}
          </Button>
        </div>
      )}

      <div className="mt-4 px-5">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-ink-faint">
            Upcoming · {upcoming.length}
          </h4>
          <div className="flex items-center">
            {upcoming.length > 0 && (
              <Button
                size="sm"
                variant="ghost"
                aria-expanded={showWhatIf}
                onClick={() => setShowWhatIf((v) => !v)}
                className={cx(showWhatIf && "bg-accent-soft text-accent-strong")}
              >
                <FlaskConical className="size-3.5" />
                What if
              </Button>
            )}
            <Button size="sm" variant="ghost" onClick={onAddAssignment}>
              <Plus className="size-3.5" />
              Add<span className="hidden min-[400px]:inline"> assignment</span>
            </Button>
          </div>
        </div>
        {showWhatIf && upcoming.length > 0 && (
          <WhatIfPanel course={course} req={req} upcoming={upcoming} />
        )}
        {upcoming.length === 0 ? (
          <p className="py-3 text-sm text-ink-faint">No upcoming assignments listed.</p>
        ) : (
          <ul className="mt-1 divide-y divide-line-soft">
            {upcoming.map((u) => (
              <UpcomingRow
                key={u.assignment.id}
                courseId={course.id}
                item={u}
                onEdit={() => onEditAssignment(u.assignment)}
              />
            ))}
          </ul>
        )}
      </div>

      <div className="mt-2 border-t border-line-soft">
        <button
          type="button"
          onClick={() => setShowGraded((v) => !v)}
          aria-expanded={showGraded}
          className="flex w-full items-center justify-between rounded-b-2xl px-5 py-3 text-sm text-ink-soft hover:bg-line-soft/60"
        >
          <span>
            Graded work · {graded.length}
          </span>
          <ChevronDown className={cx("size-4 transition-transform", showGraded && "rotate-180")} />
        </button>
        {showGraded && (
          <div className="px-5 pb-4">
            <div className="mb-3 flex flex-wrap gap-1.5">
              {req.categories.map((c) => (
                <span key={c.categoryId} className="tabular rounded-md bg-line-soft px-2 py-1 text-xs text-ink-soft">
                  {c.name} {c.weight}% ·{" "}
                  <b className="font-semibold text-ink">{formatPct(c.currentScore)}</b>
                </span>
              ))}
            </div>
            {graded.length === 0 ? (
              <p className="text-sm text-ink-faint">Nothing graded yet.</p>
            ) : (
              <ul className="divide-y divide-line-soft">
                {graded.map((a) => (
                  <li key={a.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                    <div className="min-w-0">
                      <span className={cx("block truncate", dropped.has(a.id) && "text-ink-faint line-through")}>
                        {a.title}
                      </span>
                      <span className="text-xs text-ink-faint">
                        {categoryName(a.categoryId)}
                        {dropped.has(a.id) && " · dropped (lowest)"}
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className="tabular text-ink-soft">
                        {a.pointsEarned} / {a.pointsPossible}
                      </span>
                      <span className="tabular w-14 text-right font-medium">
                        {formatPct(assignmentPercent(a))}
                      </span>
                      <IconButton label={`Edit ${a.title}`} onClick={() => onEditAssignment(a)}>
                        <Pencil className="size-3.5" />
                      </IconButton>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </article>
  );
}

function headline(req: TargetRequirements): string {
  const target = formatPct(req.targetGrade);
  if (req.requiredAverage === null) {
    return req.currentGrade === null
      ? "Add assignments to start tracking this course."
      : `All listed work is graded. Final grade: ${formatPct(req.maxAchievable)}.`;
  }
  const left = `the remaining ${req.remainingWeight.toFixed(0)}% of the course`;
  if (req.targetSecured) return `Your ${target} target is secured, whatever happens on ${left}.`;
  if (req.status === "IMPOSSIBLE") {
    return `Hitting ${target} would take ${formatPct(req.requiredAverage)} on ${left}.`;
  }
  if (req.status === "STRETCH") {
    return `You need to average ${formatPct(req.requiredAverage)} on ${left}, which is ${req.gradeGap.toFixed(1)} points above your current pace.`;
  }
  return `Average ${formatPct(req.requiredAverage)} on ${left} and you finish at ${target}.`;
}

function Stat({
  label, tone, children,
}: {
  label: React.ReactNode;
  tone?: "ok" | "warn" | "bad";
  children: React.ReactNode;
}) {
  return (
    <div className="bg-card px-3 py-3 sm:px-5">
      <div className="truncate text-xs text-ink-soft">{label}</div>
      <div
        className={cx(
          "mt-1 font-serif text-2xl font-semibold tracking-tight sm:text-3xl",
          tone === "ok" && "text-ok",
          tone === "warn" && "text-warn",
          tone === "bad" && "text-bad",
        )}
      >
        {children}
      </div>
    </div>
  );
}

/** Locked-in points, points still in play, and where the target sits. */
function Runway({ req }: { req: TargetRequirements }) {
  const earned = Math.min(100, req.minAchievable);
  const max = Math.min(100, req.maxAchievable);
  const target = Math.min(100, Math.max(0, req.targetGrade));
  return (
    <div>
      <div className="relative h-2.5 rounded-full bg-line-soft">
        <div
          className="absolute inset-y-0 left-0 rounded-full bg-accent/25 transition-[width] duration-500 ease-out"
          style={{ width: `${max}%` }}
        />
        <div
          className="absolute inset-y-0 left-0 rounded-full bg-accent transition-[width] duration-500 ease-out"
          style={{ width: `${earned}%` }}
        />
        <div
          className="absolute -inset-y-1 w-0.5 rounded bg-ink transition-[left] duration-500 ease-out"
          style={{ left: `calc(${target}% - 1px)` }}
          title={`Target ${formatPct(req.targetGrade)}`}
        />
      </div>
      <div className="tabular mt-1.5 flex justify-between gap-x-3 whitespace-nowrap text-xs text-ink-faint">
        <span>
          <i className="mr-1 inline-block size-2 rounded-full bg-accent align-middle" />
          {earned.toFixed(1)} <span className="hidden min-[360px]:inline">pts </span>locked in
        </span>
        <span>
          <i className="mr-1 inline-block size-2 rounded-full bg-accent/25 align-middle" />
          up to {req.maxAchievable.toFixed(1)}%<span className="hidden min-[360px]:inline"> possible</span>
        </span>
      </div>
    </div>
  );
}

function UpcomingRow({
  courseId, item, onEdit,
}: {
  courseId: string;
  item: UpcomingWeight;
  onEdit: () => void;
}) {
  const { logGrade } = useStore();
  const { assignment: a } = item;
  const [value, setValue] = useState("");
  const parsed = parseScoreInput(value, a.pointsPossible);
  const soon = item.daysUntil !== null && item.daysUntil <= 7;
  const overdue = item.daysUntil !== null && item.daysUntil < 0;

  const submit = () => {
    if (parsed === null) return;
    logGrade(courseId, a.id, parsed);
    setValue("");
  };

  return (
    <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-2.5">
      <div className="min-w-0 flex-1 basis-48">
        <div className="truncate text-sm font-medium">{a.title}</div>
        <div className="mt-0.5 flex flex-wrap gap-x-2 text-xs text-ink-soft">
          <span>{item.categoryName}</span>
          <span className="tabular font-medium text-ink">{item.weight.toFixed(1)}% of grade</span>
          <span className={cx(overdue ? "text-bad" : soon ? "text-warn" : "text-ink-faint")}>
            {describeDue(item.daysUntil)}
          </span>
        </div>
      </div>
      <form
        className="flex w-full items-center gap-1.5 sm:w-auto"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <Input
          value={value}
          onChange={(e) => setValue(e.target.value)}
          inputMode="decimal"
          placeholder="pts or %"
          aria-label={`Score for ${a.title}`}
          className="h-8 flex-1 text-right sm:w-[5.5rem] sm:flex-none"
        />
        <span className="tabular w-12 shrink-0 whitespace-nowrap text-sm text-ink-faint">
          / {a.pointsPossible}
        </span>
        <Button size="sm" variant="primary" type="submit" disabled={parsed === null}>
          <Check className="size-3.5" />
          Log
        </Button>
        <IconButton label={`Edit ${a.title}`} onClick={onEdit}>
          <Pencil className="size-3.5" />
        </IconButton>
      </form>
    </li>
  );
}

/** Drag hypothetical scores and see the projected final grade. Nothing is saved. */
function WhatIfPanel({
  course, req, upcoming,
}: {
  course: Course;
  req: TargetRequirements;
  upcoming: UpcomingWeight[];
}) {
  // Start at the required average (rounded up to the slider's half-point step).
  const start = Math.min(100, Math.max(0, Math.ceil((req.requiredAverage ?? req.currentGrade ?? 85) * 2) / 2));
  const [all, setAll] = useState(start);
  const [scores, setScores] = useState<Record<string, number>>({});
  const final = projectFinalGrade(course, scores, all);
  const diff = final - course.targetGrade;
  const { letter } = percentToGpa(final);

  return (
    <div className="mt-2 rounded-xl border border-accent/20 bg-accent-soft/60 p-4">
      <div>
        <div className="text-xs text-ink-soft">Projected final grade</div>
        <div className="mt-0.5 flex flex-wrap items-baseline gap-x-2 gap-y-1">
          <span className="font-serif text-3xl font-semibold tracking-tight">
            <AnimatedNumber value={final} suffix="%" />
          </span>
          <span className="text-sm font-medium text-ink-soft">{letter}</span>
        <span
          className={cx(
            "tabular ml-auto self-center whitespace-nowrap rounded-md px-2 py-1 text-xs font-medium",
            diff >= 0 ? "bg-ok-soft text-ok" : "bg-bad-soft text-bad",
          )}
        >
          {diff >= 0 ? "+" : "−"}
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
      <div className="mt-1 divide-y divide-accent/10">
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
      <p className="mt-2 text-xs text-ink-faint">
        Just a preview. Nothing is saved. Categories with nothing listed yet are assumed to match
        &ldquo;Everything left&rdquo;.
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
        <span className="tabular shrink-0 font-semibold">{value % 1 ? value.toFixed(1) : value}%</span>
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
