"use client";

import { ChevronDown, FlaskConical, PenLine, Plus, Settings2 } from "lucide-react";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { Course } from "@/lib/types";
import { GradedList, Runway, UpcomingRow, WhatIfPanel, headline } from "../CourseCard";
import { GradeDial } from "../GradeDial";
import { StudyPanel, useStudied } from "../StudyTimer";
import { Button, Collapse, IconButton, StatusBadge, cx, formatPct } from "../ui";
import { formatHours } from "@/lib/study";
import type { ScreenProps } from "./types";

/** One class at a time, around the grade dial. Swing the dial to switch classes. */
export function CourseScreen(p: ScreenProps & { course: Course; onSeen: (id: string) => void }) {
  const { course, courses, requirements, upcoming, plan, onSeen } = p;
  const req = requirements.get(course.id)!;
  const items = upcoming.get(course.id) ?? [];
  const hours = plan.allocations.find((a) => a.courseId === course.id)?.hours ?? 0;
  const studied = useStudied().get(course.id) ?? 0;
  const [whatIf, setWhatIf] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [showGraded, setShowGraded] = useState(false);
  const [logTarget, setLogTarget] = useState<{ id: string; n: number } | null>(null);
  const listRef = useRef<HTMLUListElement>(null);

  useEffect(() => onSeen(course.id), [course.id, onSeen]);

  // Switching class on the dial keeps you on this screen; reset the per-class panels.
  const select = (id: string) => {
    if (id === course.id) return;
    setWhatIf(false);
    setShowAll(false);
    setShowGraded(false);
    setLogTarget(null);
    p.navigate({ screen: "course", courseId: id });
  };

  const logNext = () => {
    const first = items[0];
    if (!first) return p.openModal({ kind: "assignment", courseId: course.id, assignment: null });
    setLogTarget((t) => ({ id: first.assignment.id, n: (t?.n ?? 0) + 1 }));
    requestAnimationFrame(() => listRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }));
  };

  const shown = showAll ? items : items.slice(0, 3);
  const graded = course.assignments.filter((a) => a.status === "completed").length;

  return (
    <div className="pt-2 sm:pt-6">
      {/* The dial stage: Piemaker's layout, name and numbers up top, the dial rising from the bottom edge. */}
      <section className="relative overflow-hidden rounded-[28px] bg-card px-5 pt-5 ring-1 ring-line sm:px-8 sm:pt-7">
        <div className="relative z-10 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <StatusBadge status={req.status} />
              {course.source?.kind === "canvas" && <span className="text-xs text-ink-faint">from Canvas</span>}
            </div>
            <h1 className="mt-2 text-balance text-[30px] font-semibold leading-[1.05] tracking-[-0.04em] sm:text-[44px]">
              {course.name}
            </h1>
            <dl className="tabular mt-3 flex gap-6 text-sm">
              <div>
                <dt className="text-ink-faint">Now</dt>
                <dd className="text-lg font-semibold">{formatPct(req.currentGrade)}</dd>
              </div>
              <div>
                <dt className="text-ink-faint">Target</dt>
                <dd className="text-lg font-semibold">{formatPct(req.targetGrade)}</dd>
              </div>
              <div>
                <dt className="text-ink-faint">This week</dt>
                <dd className="whitespace-nowrap text-lg font-semibold">
                  {formatHours(studied)}<span className="text-ink-faint">/{hours}</span> hrs
                </dd>
              </div>
            </dl>
          </div>
          <div className="flex shrink-0 flex-col items-end gap-3">
            <IconButton label="Edit course" onClick={() => p.openModal({ kind: "course", course })}>
              <Settings2 className="size-4" />
            </IconButton>
            <button
              type="button"
              onClick={logNext}
              aria-label={items[0] ? `Log a grade for ${items[0].assignment.title}` : "Add an assignment"}
              className="press flex size-14 items-center justify-center rounded-full bg-accent text-on-accent shadow-[var(--glow)] transition-[background-color] hover:bg-accent-strong sm:size-16"
            >
              <PenLine className="size-5" strokeWidth={2.2} />
            </button>
          </div>
        </div>

        <div className="relative mt-6 sm:-mt-6">
          <GradeDial
            courses={courses.map((c) => ({ id: c.id, name: c.name }))}
            selectedId={course.id}
            current={req.currentGrade}
            target={req.targetGrade}
            needed={req.requiredAverage}
            onSelect={select}
          />
        </div>
      </section>

      <section className="rise mx-auto mt-8 max-w-3xl" style={{ "--i": 1 } as CSSProperties}>
        <p className="text-pretty text-lg leading-snug text-ink-soft sm:text-xl">{headline(req)}</p>
        <div className="mt-5">
          <Runway req={req} />
        </div>
        <div className="mt-8">
          <StudyPanel course={course} plannedHours={hours} />
        </div>
      </section>

      <section className="mx-auto mt-10 max-w-3xl">
        <div className="mb-2 flex items-center justify-between gap-3">
          <h2 className="text-[22px] font-semibold tracking-[-0.03em]">
            Up next <span className="tabular text-ink-faint">{items.length}</span>
          </h2>
          <div className="flex items-center gap-1">
            {items.length > 0 && (
              <Button size="sm" variant={whatIf ? "primary" : "ghost"} aria-expanded={whatIf} onClick={() => setWhatIf((v) => !v)}>
                <FlaskConical className="size-3.5" />
                What if
              </Button>
            )}
            <Button size="sm" variant="secondary" onClick={() => p.openModal({ kind: "assignment", courseId: course.id, assignment: null })}>
              <Plus className="size-3.5" />
              Add
            </Button>
          </div>
        </div>

        <div className="-mx-5 sm:mx-0">
          <Collapse open={whatIf}>
            <WhatIfPanel key={course.id} course={course} req={req} upcoming={items} />
          </Collapse>
        </div>

        {items.length === 0 ? (
          <p className="rounded-2xl bg-card px-5 py-6 text-sm text-ink-soft ring-1 ring-line">
            Nothing left on the list. Add an assignment to plan for it.
          </p>
        ) : (
          <ul ref={listRef} className="overflow-hidden rounded-2xl bg-card py-1 ring-1 ring-line">
            {shown.map((u) => {
              const auto = logTarget?.id === u.assignment.id;
              return (
                <UpcomingRow
                  key={auto ? `${u.assignment.id}-${logTarget!.n}` : u.assignment.id}
                  courseId={course.id}
                  item={u}
                  autoLog={auto}
                  onEdit={() => p.openModal({ kind: "assignment", courseId: course.id, assignment: u.assignment })}
                />
              );
            })}
          </ul>
        )}
        {items.length > 3 && (
          <button
            type="button"
            onClick={() => setShowAll((v) => !v)}
            className="mt-2 flex items-center gap-1 text-sm font-medium text-accent-ink hover:underline"
          >
            {showAll ? "Show less" : `Show ${items.length - 3} more`}
          </button>
        )}

        <div className="mt-8 border-t border-line pt-4">
          <button
            type="button"
            aria-expanded={showGraded}
            onClick={() => setShowGraded((v) => !v)}
            className="flex w-full items-center justify-between text-left"
          >
            <span className="text-[22px] font-semibold tracking-[-0.03em]">
              Graded <span className="tabular text-ink-faint">{graded}</span>
            </span>
            <ChevronDown className={cx("size-5 text-ink-faint transition-transform duration-200", showGraded && "rotate-180")} />
          </button>
          <Collapse open={showGraded}>
            <div className="pt-3">
              <GradedList
                course={course}
                req={req}
                onEditAssignment={(assignment) => p.openModal({ kind: "assignment", courseId: course.id, assignment })}
              />
            </div>
          </Collapse>
        </div>
      </section>
    </div>
  );
}
