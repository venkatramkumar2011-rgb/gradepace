"use client";

import { ChevronDown, FlaskConical, PenLine, Plus, Settings2 } from "lucide-react";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { settingsOf, type Course } from "@/lib/types";
import { useStore } from "@/lib/store";
import { classHue } from "@/lib/classCards";
import { ClassCarousel } from "../ClassCarousel";
import { ClassGlowCard } from "../ClassGlowCard";
import { GradeMoment } from "../GradeMoment";
import { GradedList, UpcomingRow, WhatIfPanel, headline } from "../CourseCard";
import { StudyPanel } from "../StudyTimer";
import { Button, Collapse, IconButton, cx } from "../ui";
import type { ScreenProps } from "./types";

/** One class at a time. Swipe the glass carousel of class cards to switch classes. */
export function CourseScreen(p: ScreenProps & { course: Course; onSeen: (id: string) => void }) {
  const { course, courses, requirements, upcoming, plan, onSeen } = p;
  const req = requirements.get(course.id)!;
  const items = upcoming.get(course.id) ?? [];
  const hours = plan.allocations.find((a) => a.courseId === course.id)?.hours ?? 0;
  const [whatIf, setWhatIf] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [showGraded, setShowGraded] = useState(false);
  const [logTarget, setLogTarget] = useState<{ id: string; n: number } | null>(null);
  const listRef = useRef<HTMLUListElement>(null);
  // "Just use Canvas": grades for Canvas classes only come from Canvas.
  const fromCanvas = settingsOf(useStore().state).gradeEntry === "canvas" && course.source?.kind === "canvas";

  useEffect(() => onSeen(course.id), [course.id, onSeen]);

  // Switching class on the carousel keeps you on this screen; reset the per-class panels.
  const select = (id: string) => {
    if (id === course.id) return;
    setWhatIf(false);
    setShowAll(false);
    setShowGraded(false);
    setLogTarget(null);
    p.navigate({ screen: "course", courseId: id }, { replace: true });
  };

  const logNext = () => {
    const first = items[0];
    if (!first) return p.openModal({ kind: "assignment", courseId: course.id, assignment: null });
    setLogTarget((t) => ({ id: first.assignment.id, n: (t?.n ?? 0) + 1 }));
    requestAnimationFrame(() => listRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }));
  };

  const cards = courses.map((c, i) => ({ id: c.id, name: c.name, hue: classHue(i), req: requirements.get(c.id)! }));
  const shown = showAll ? items : items.slice(0, 3);
  const graded = course.assignments.filter((a) => a.status === "completed").length;

  return (
    <div className="pt-2 sm:pt-6">
      <ClassCarousel cards={cards} selectedId={course.id} onSelect={select} />
      <GradeMoment course={course} onSeePlan={() => p.navigate({ screen: "week" })} />

      <section className="rise mx-auto mt-6 max-w-3xl" style={{ "--i": 1 } as CSSProperties}>
        <ClassGlowCard key={course.id} hue={classHue(Math.max(0, courses.findIndex((c) => c.id === course.id)))}>
        <div className="p-5 sm:p-6">
          <p className="max-w-[60ch] text-pretty text-lg leading-snug text-ink-soft sm:text-xl">{headline(req)}</p>
          <div className="mt-4 flex items-center gap-2">
            {fromCanvas ? (
              <span className="text-sm text-ink-soft">Grades update from Canvas on their own.</span>
            ) : (
              <>
                <Button variant="primary" onClick={logNext}>
                  {items[0] ? <PenLine className="size-4" /> : <Plus className="size-4" />}
                  {items[0] ? "Log a grade" : "Add an assignment"}
                </Button>
                {items[0] && <span className="min-w-0 truncate text-sm text-ink-faint">for {items[0].assignment.title}</span>}
              </>
            )}
            <IconButton label="Edit course" className="ml-auto" onClick={() => p.openModal({ kind: "course", course })}>
              <Settings2 className="size-4" />
            </IconButton>
          </div>
          {course.source?.kind === "canvas" && !fromCanvas && <p className="mt-3 text-xs text-ink-faint">Synced from Canvas</p>}
        </div>
        </ClassGlowCard>
      </section>

      <section className="mx-auto mt-8 max-w-3xl">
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
            {!fromCanvas && (
              <Button size="sm" variant="secondary" onClick={() => p.openModal({ kind: "assignment", courseId: course.id, assignment: null })}>
                <Plus className="size-3.5" />
                Add
              </Button>
            )}
          </div>
        </div>

        <div className="-mx-5 sm:mx-0">
          <Collapse open={whatIf}>
            <WhatIfPanel key={course.id} course={course} req={req} upcoming={items} />
          </Collapse>
        </div>

        {items.length === 0 ? (
          <p className="rounded-2xl bg-card px-5 py-6 text-sm text-ink-soft ring-1 ring-line">
            {fromCanvas ? "Nothing coming up in Canvas." : "Nothing left on the list. Add an assignment to plan for it."}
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
                  onEdit={fromCanvas ? undefined : () => p.openModal({ kind: "assignment", courseId: course.id, assignment: u.assignment })}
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

        <div className="mt-8">
          <StudyPanel course={course} plannedHours={hours} />
        </div>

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
                onEditAssignment={fromCanvas ? undefined : (assignment) => p.openModal({ kind: "assignment", courseId: course.id, assignment })}
              />
            </div>
          </Collapse>
        </div>
      </section>
    </div>
  );
}
