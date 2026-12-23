"use client";

import { ChevronDown, FlaskConical, PenLine, Plus, Settings2, GraduationCap } from "lucide-react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { settingsOf, type Course } from "@/lib/types";
import { useStore } from "@/lib/store";
import { ClassCarousel } from "../ClassCarousel";
import { GradeMoment } from "../GradeMoment";
import { GradedList, UpcomingRow, WhatIfPanel } from "../CourseCard";
import { COURSE_SEA, CourseScene } from "../scene/CourseScene";
import { FitTitle } from "../scene/HomeScene";
import { StudyPanel } from "../StudyTimer";
import { ClassInfoSection } from "../ClassInfo";
import { AnimatedNumber, Button, Collapse, IconButton, Menu, cx, formatPct } from "../ui";
import { dateKey } from "@/lib/calendar";
import { cardsFor } from "@/lib/classCards";
import { gradeHistory } from "@/lib/gradeHistory";
import { percentToGpa, type TargetRequirements } from "@/lib/gradeEngine";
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
  const { state, now } = useStore();
  const settings = settingsOf(state);
  const fromCanvas = settings.gradeEntry === "canvas" && course.source?.kind === "canvas";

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

  // What's most likely back first: handed in and waiting for a grade, then the next thing due.
  const waiting = course.assignments.filter((a) => a.status === "completed" && a.pointsEarned === null).sort((a, b) => (a.dueDate ?? "").localeCompare(b.dueDate ?? ""))[0];
  const logTitle = waiting?.title ?? items[0]?.assignment.title;
  const logNext = () => {
    if (waiting) return p.openModal({ kind: "assignment", courseId: course.id, assignment: waiting, grading: true });
    const first = items[0];
    if (!first) return p.openModal({ kind: "assignment", courseId: course.id, assignment: null });
    setLogTarget((t) => ({ id: first.assignment.id, n: (t?.n ?? 0) + 1 }));
    requestAnimationFrame(() => listRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }));
  };

  const cards = cardsFor(courses, requirements);
  const shown = showAll ? items : items.slice(0, 3);
  const graded = course.assignments.filter((a) => a.status === "completed").length;

  const today = dateKey(now);
  const history = useMemo(() => gradeHistory(course, today), [course, today]);
  const [column, setColumn] = useState<HTMLElement | null>(null);
  const top = useRef<HTMLDivElement>(null);
  const [horizon, setHorizon] = useState(0);
  useLayoutEffect(() => {
    const el = top.current;
    if (!el) return;
    const read = () => setHorizon(el.offsetHeight);
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const say = needed(req, settings.gradeDecimals ?? 1);
  const letters = settings.gradeDisplay === "letter";
  const short = (v: number, d: number) => (letters ? percentToGpa(v).letter : `${Number(v.toFixed(d))}%`);

  return (
    <div>
      <CourseScene
        horizon={horizon} history={history} req={req} today={today} hidden={Boolean(settings.hideGrades)} column={column}
        goal={`goal ${short(req.targetGrade, 1)}`} now={req.currentGrade === null ? "" : short(req.currentGrade, settings.gradeDecimals ?? 1)}
      />
      <div ref={top} className="relative z-10 pb-3 pt-1 sm:pt-4">
        <ClassCarousel
          cards={cards} selectedId={course.id} onSelect={select}
          action={
            <Menu
              label="Add a class" items={p.addItems}
              trigger={({ open, toggle }) => (
                <IconButton label="Add a class" aria-expanded={open} className="!size-11 !rounded-full bg-card !text-ink" onClick={toggle}>
                  <Plus className="size-5" />
                </IconButton>
              )}
            />
          }
        />
      </div>
      <div ref={setColumn} aria-hidden className="mx-auto max-w-3xl" style={{ height: COURSE_SEA - 12 }} />
      <GradeMoment course={course} onSeePlan={() => p.navigate({ screen: "calendar" })} />

      <section key={course.id} className="rise relative z-10 mx-auto max-w-3xl" style={{ "--i": 1 } as CSSProperties}>
        <h1>
          <span className={cx("block", say.isGrade && "pv")}><FitTitle text={say.big} max={128} maxHeight={116} /></span>
          <span className="mt-2 block max-w-[34ch] text-pretty text-[21px] font-semibold leading-[1.22] tracking-[-0.02em] sm:text-[24px]">{say.rest}</span>
        </h1>
        {req.currentGrade !== null && req.remainingWeight > 0 && (
          <p className="mt-2 text-[15px] text-ink-soft">
            You can still finish anywhere from <span className="pv">{Math.max(0, req.minAchievable).toFixed(0)}%</span> to <span className="pv">{Math.min(100, req.maxAchievable).toFixed(0)}%</span>.
          </p>
        )}
        <div className="mt-5 flex items-center gap-2">
          {fromCanvas ? (
            <span className="text-sm text-ink-soft">Grades update from Canvas on their own.</span>
          ) : (
            <button type="button" onClick={logNext} className="sun-button press flex min-h-[60px] min-w-0 flex-1 items-center gap-3 rounded-[30px] py-2.5 pl-6 pr-4 text-left text-[18px] font-bold tracking-[-0.02em] sm:flex-none sm:pr-8">
              {logTitle ? <PenLine className="size-[18px] shrink-0" /> : <Plus className="size-[18px] shrink-0" />}
              {/* A very long title is left to the list right below. */}
              <span className={cx("whole min-w-0 leading-[1.18]", logTitle && logTitle.length > 20 && logTitle.length <= 42 && "text-[16px]")}>{!logTitle ? "Add an assignment" : logTitle.length > 42 ? "Log your next grade" : `Log ${logTitle}`}</span>
            </button>
          )}
          <IconButton label="What do I need on the final?" className="ml-auto !size-12 shrink-0 bg-card" onClick={() => p.openModal({ kind: "finals", courseId: course.id })}>
            <GraduationCap className="size-5" />
          </IconButton>
          <IconButton label="Edit course" className="!size-12 shrink-0 bg-card" onClick={() => p.openModal({ kind: "course", course })}>
            <Settings2 className="size-5" />
          </IconButton>
        </div>
        {course.source?.kind === "canvas" && !fromCanvas && <p className="mt-3 text-xs text-ink-faint">Synced from Canvas</p>}
      </section>

      <section className="reveal mx-auto mt-10 max-w-3xl">
        <div className="mb-2 flex items-center justify-between gap-3">
          <h2 className="display text-[30px] leading-none">
            Up <span className="display-em text-accent-ink">next</span> <AnimatedNumber value={items.length} decimals={0} className="text-ink-faint" />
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

        <div>
          <Collapse open={whatIf}>
            <WhatIfPanel key={course.id} course={course} req={req} upcoming={items} />
          </Collapse>
        </div>

        {items.length === 0 ? (
          <p className="border-t-2 border-line py-5 text-[15px] text-ink-soft">
            {fromCanvas ? "Nothing coming up in Canvas." : "Nothing left on the list. Add an assignment to plan for it."}
          </p>
        ) : (
          <ul ref={listRef} className="arrive divide-y-2 divide-line border-y-2 border-line">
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
            className="tap mt-2 flex items-center gap-1 text-sm font-medium text-accent-ink hover:underline"
          >
            {showAll ? "Show less" : `Show ${items.length - 3} more`}
          </button>
        )}

        <div className="mt-8">
          <StudyPanel course={course} plannedHours={hours} />
        </div>

        <ClassInfoSection course={course}
          onEdit={() => p.openModal({ kind: "schedule", courseId: course.id })}
          onShare={() => p.openModal({ kind: "share", courseId: course.id })} />

        <div className="reveal mt-10 border-t border-line pt-5">
          <button
            type="button"
            aria-expanded={showGraded}
            onClick={() => setShowGraded((v) => !v)}
            className="flex w-full items-center justify-between text-left"
          >
            <span className="display text-[30px] leading-none">
              Graded <AnimatedNumber value={graded} decimals={0} className="text-ink-faint" />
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

/** The number that matters for this class right now, and the rest of its sentence. */
function needed(req: TargetRequirements, d: number): { big: string; rest: string; isGrade?: boolean } {
  const goal = `${Number(req.targetGrade.toFixed(1))}%`;
  if (req.requiredAverage === null) {
    return req.currentGrade === null
      ? { big: "Nothing yet", rest: "Add an assignment or log a grade to start tracking this class." }
      : { big: `${req.maxAchievable.toFixed(d)}%`, rest: "is your final grade. Everything listed is graded.", isGrade: true };
  }
  if (req.targetSecured) return { big: "Locked in", rest: `You finish with ${goal} or better, whatever happens from here.` };
  if (req.status === "IMPOSSIBLE")
    return { big: `${req.maxAchievable.toFixed(d)}%`, rest: `is the best you can still finish with. ${goal} would take ${formatPct(req.requiredAverage)} on everything left, so every point counts now.`, isGrade: true };
  return { big: `${req.requiredAverage.toFixed(d)}%`, rest: `is what you need to average from here to finish with ${goal}.`, isGrade: true };
}
