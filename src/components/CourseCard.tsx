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
import { AnimatedNumber, Button, Collapse, IconButton, Input, StatusBadge, cx, formatPct } from "./ui";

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
  const [showAll, setShowAll] = useState(false);
  const graded = course.assignments.filter((a) => a.status === "completed");
  const dropped = new Set(req.categories.flatMap((c) => c.droppedIds));
  const categoryName = (id: string) => course.categories.find((c) => c.id === id)?.name ?? "";
  // Round down so the adjusted target is guaranteed reachable.
  const reachableTarget = Math.floor(req.maxAchievable * 10) / 10;
  const FIRST = 3;
  const first = upcoming.slice(0, FIRST);
  const rest = upcoming.slice(FIRST);
  const row = (u: UpcomingWeight) => (
    <UpcomingRow
      key={u.assignment.id}
      courseId={course.id}
      item={u}
      onEdit={() => onEditAssignment(u.assignment)}
    />
  );

  return (
    <article className="surface overflow-hidden">
      <div className="flex items-start justify-between gap-3 px-5 pt-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <h3 className="text-[17px] font-semibold tracking-[-0.015em]">{course.name}</h3>
            <StatusBadge status={req.status} />
          </div>
          <p className="mt-0.5 text-[13px] text-ink-soft">
            <AnimatedNumber value={hours} className="font-medium text-ink" /> hrs this week
            {course.source?.kind === "canvas" && " · from Canvas"}
          </p>
        </div>
        <div className="-mr-2 flex items-center">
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

      <dl className="mt-4 grid grid-cols-3 gap-3 px-5">
        <Stat label="Now">
          <AnimatedNumber value={req.currentGrade} suffix="%" />
        </Stat>
        <Stat
          label="Needed"
          tone={req.status === "IMPOSSIBLE" ? "bad" : req.status === "STRETCH" ? "warn" : "ok"}
        >
          <AnimatedNumber value={req.requiredAverage} suffix="%" />
        </Stat>
        <Stat label="Target">
          <AnimatedNumber value={course.targetGrade} suffix="%" />
        </Stat>
      </dl>

      <div className="px-5 pt-4">
        <Runway req={req} />
        <p className="mt-3 text-sm leading-relaxed text-ink-soft">{headline(req)}</p>
      </div>

      {req.status === "IMPOSSIBLE" && (
        <div className="mx-5 mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-bad-soft px-4 py-3">
          <div className="flex items-start gap-2.5 text-sm text-bad">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            <span>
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

      <div className="mt-4 border-t border-line-soft">
        <div className="flex items-center justify-between px-5 pt-2.5">
          <h4 className="text-[13px] font-medium text-ink-soft">
            Upcoming <span className="tabular text-ink-faint">{upcoming.length}</span>
          </h4>
          <div className="-mr-2 flex items-center">
            {upcoming.length > 0 && (
              <Button
                size="sm"
                variant="ghost"
                aria-expanded={showWhatIf}
                onClick={() => setShowWhatIf((v) => !v)}
                className={cx(showWhatIf && "bg-accent-soft text-accent-strong hover:bg-accent-soft")}
              >
                <FlaskConical className="size-3.5" />
                What if
              </Button>
            )}
            <Button size="sm" variant="ghost" onClick={onAddAssignment}>
              <Plus className="size-3.5" />
              Add
            </Button>
          </div>
        </div>
        {upcoming.length > 0 && (
          <Collapse open={showWhatIf}>
            <WhatIfPanel course={course} req={req} upcoming={upcoming} />
          </Collapse>
        )}
        {upcoming.length === 0 ? (
          <p className="px-5 pb-3 pt-1 text-sm text-ink-faint">Nothing upcoming listed.</p>
        ) : (
          <>
            <ul>{first.map(row)}</ul>
            {rest.length > 0 && (
              <>
                <Collapse open={showAll}>
                  <ul>{rest.map(row)}</ul>
                </Collapse>
                <button
                  type="button"
                  onClick={() => setShowAll((v) => !v)}
                  aria-expanded={showAll}
                  className="press mx-3 mb-1 rounded-md px-2 py-1.5 text-[13px] font-medium text-accent hover:bg-accent-soft"
                >
                  {showAll ? "Show less" : `Show ${rest.length} more`}
                </button>
              </>
            )}
          </>
        )}
      </div>

      <div className="mt-1 border-t border-line-soft">
        <button
          type="button"
          onClick={() => setShowGraded((v) => !v)}
          aria-expanded={showGraded}
          className="flex w-full items-center justify-between px-5 py-3 text-[13px] font-medium text-ink-soft transition-colors hover:bg-line-soft/60"
        >
          <span>
            Graded <span className="tabular text-ink-faint">{graded.length}</span>
          </span>
          <ChevronDown
            className={cx("size-4 transition-transform duration-200", showGraded && "rotate-180")}
          />
        </button>
        <Collapse open={showGraded}>
          <div className="px-5 pb-4">
            <div className="mb-2 flex flex-wrap gap-1.5">
              {req.categories.map((c) => (
                <span key={c.categoryId} className="tabular rounded-md bg-line-soft px-2 py-1 text-xs text-ink-soft">
                  {c.name} {c.weight}%{" "}
                  <b className="font-semibold text-ink">{formatPct(c.currentScore)}</b>
                </span>
              ))}
            </div>
            {graded.length === 0 ? (
              <p className="text-sm text-ink-faint">Nothing graded yet.</p>
            ) : (
              <ul>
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
        </Collapse>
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
  label: string;
  tone?: "ok" | "warn" | "bad";
  children: React.ReactNode;
}) {
  return (
    <div className="min-w-0">
      <dd
        className={cx(
          "text-[26px] font-semibold leading-none tracking-[-0.035em] sm:text-[30px]",
          tone === "ok" && "text-ok",
          tone === "warn" && "text-warn",
          tone === "bad" && "text-bad",
        )}
      >
        {children}
      </dd>
      <dt className="mt-1.5 text-xs text-ink-soft">{label}</dt>
    </div>
  );
}

/** Locked-in points, points still in play, and where the target sits. */
function Runway({ req }: { req: TargetRequirements }) {
  const earned = Math.min(100, req.minAchievable);
  const max = Math.min(100, req.maxAchievable);
  const target = Math.min(100, Math.max(0, req.targetGrade));
  const glide = "transition-[width,left] duration-500 [transition-timing-function:var(--ease-out)]";
  return (
    <div>
      <div className="relative h-1.5 rounded-full bg-line-soft">
        <div
          className={cx("absolute inset-y-0 left-0 rounded-full bg-accent/20", glide)}
          style={{ width: `${max}%` }}
        />
        <div
          className={cx("absolute inset-y-0 left-0 rounded-full bg-accent", glide)}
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

function UpcomingRow({
  courseId, item, onEdit,
}: {
  courseId: string;
  item: UpcomingWeight;
  onEdit: () => void;
}) {
  const { logGrade } = useStore();
  const { assignment: a } = item;
  const [logging, setLogging] = useState(false);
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
      ) : (
        <div className="-mr-2 flex shrink-0 items-center">
          <Button size="sm" variant="ghost" className="!text-accent hover:!bg-accent-soft" onClick={() => setLogging(true)}>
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
