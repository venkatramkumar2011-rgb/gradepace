"use client";

import {
  BookOpen, CalendarClock, ClipboardPaste, FileUp, GraduationCap, Link2, Plus, Sparkles, Target,
} from "lucide-react";
import { useMemo, useState, type CSSProperties } from "react";
import {
  allocateWeeklyStudyHours, calculateOverallSummary, calculateTargetRequirements,
  calculateUpcomingWeights, percentToGpa,
} from "@/lib/gradeEngine";
import { useStore } from "@/lib/store";
import type { Assignment, Course } from "@/lib/types";
import { AllocationPanel } from "./AllocationPanel";
import { AccountMenu } from "./AccountMenu";
import { ThemeToggle } from "./ThemeToggle";
import { MoveLocalCourses } from "./MoveLocalCourses";
import { AssignmentFormModal } from "./AssignmentFormModal";
import { BackupModal } from "./BackupModal";
import { CanvasAutoSync } from "./CanvasAutoSync";
import { CanvasImportModal } from "./CanvasImportModal";
import { CourseCard } from "./CourseCard";
import { CourseFormModal } from "./CourseFormModal";
import { ImportSyllabusModal } from "./ImportSyllabusModal";
import { NotificationsModal } from "./NotificationsModal";
import { PasteGradesModal } from "./PasteGradesModal";
import { AnimatedNumber, Button } from "./ui";

type ModalState =
  | { kind: "none" }
  | { kind: "import" }
  | { kind: "canvas" }
  | { kind: "paste" }
  | { kind: "backup" }
  | { kind: "alerts" }
  | { kind: "course"; course: Course | null }
  | { kind: "assignment"; courseId: string; assignment: Assignment | null };

export function Dashboard() {
  const store = useStore();
  const { state, hydrated, now } = store;
  const [modal, setModal] = useState<ModalState>({ kind: "none" });
  const close = () => setModal({ kind: "none" });

  // Everything below is derived from state on every change, so logging one
  // grade updates every number on the page in the same render.
  const derived = useMemo(() => {
    const requirements = new Map(
      state.courses.map((c) => [c.id, calculateTargetRequirements(c)]),
    );
    const upcoming = new Map(state.courses.map((c) => [c.id, calculateUpcomingWeights(c, now)]));
    return {
      requirements,
      upcoming,
      plan: allocateWeeklyStudyHours(state.courses, state.weeklyStudyBudget, now),
      summary: calculateOverallSummary(state.courses),
    };
  }, [state.courses, state.weeklyStudyBudget, now]);

  const modalCourse =
    modal.kind === "assignment" ? state.courses.find((c) => c.id === modal.courseId) : undefined;

  return (
    <div className="mx-auto w-full max-w-7xl px-4 pb-16 sm:px-6 lg:px-8">
      <header className="flex items-center justify-between gap-4 py-5">
        <div className="flex items-center gap-3">
          <div className="flex size-10 items-center justify-center rounded-xl bg-accent text-on-accent">
            <GraduationCap className="size-5" />
          </div>
          <div>
            <h1 className="font-serif text-2xl font-semibold leading-none tracking-tight">
              GradePace
            </h1>
            <p className="mt-1 hidden text-sm text-ink-soft sm:block">
              The grade you need, and where your study hours should go.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <ThemeToggle />
          <AccountMenu onBackup={() => setModal({ kind: "backup" })} />
        </div>
      </header>

      {!hydrated ? (
        <Skeleton />
      ) : (
        <>
          <MoveLocalCourses />
          <section className="grid gap-4 md:grid-cols-3">
            <OverallCard summary={derived.summary} courseCount={state.courses.length} />
            <BudgetCard
              budget={state.weeklyStudyBudget}
              onChange={store.setBudget}
              allocated={derived.plan.totalAllocated}
            />
            <div className="flex flex-col justify-between gap-4 rounded-2xl border border-accent/20 bg-accent-soft p-5">
              <div>
                <div className="flex items-center gap-2 text-sm font-medium text-accent-strong">
                  <Sparkles className="size-4" />
                  Add your coursework
                </div>
                <p className="mt-2 text-sm text-ink-soft">
                  Connect Canvas, paste your grades from MiStar or another school portal, or
                  import a syllabus.
                </p>
              </div>
              <div className="grid grid-cols-1 gap-2 min-[400px]:grid-cols-2 sm:flex sm:flex-wrap">
                <Button variant="primary" onClick={() => setModal({ kind: "import" })}>
                  <FileUp className="size-4" />
                  Import Syllabus
                </Button>
                <Button onClick={() => setModal({ kind: "canvas" })}>
                  <Link2 className="size-4" />
                  Connect Canvas
                </Button>
                <Button onClick={() => setModal({ kind: "paste" })}>
                  <ClipboardPaste className="size-4" />
                  Paste from MiStar
                </Button>
                <Button
                  variant="ghost"
                  className="hover:bg-accent/10"
                  onClick={() => setModal({ kind: "course", course: null })}
                >
                  <Plus className="size-4" />
                  Add manually
                </Button>
              </div>
            </div>
          </section>

          <div className="mt-6 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
            <section className="min-w-0 space-y-4">
              <div className="flex min-h-7 items-center justify-between gap-3">
                <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-ink-soft">
                  <BookOpen className="size-4" />
                  Courses
                </h2>
                <CanvasAutoSync
                  onReconnect={() => setModal({ kind: "canvas" })}
                  onAlerts={() => setModal({ kind: "alerts" })}
                />
              </div>
              {state.courses.length === 0 && (
                <div className="rounded-2xl border border-dashed border-line bg-card p-10 text-center">
                  <p className="font-serif text-lg">No courses yet</p>
                  <p className="mt-1 text-sm text-ink-soft">
                    Import a syllabus or add a course to see what you need.
                  </p>
                </div>
              )}
              {state.courses.map((course) => (
                <CourseCard
                  key={course.id}
                  course={course}
                  requirements={derived.requirements.get(course.id)!}
                  upcoming={derived.upcoming.get(course.id)!}
                  hours={derived.plan.allocations.find((a) => a.courseId === course.id)?.hours ?? 0}
                  onEditCourse={() => setModal({ kind: "course", course })}
                  onSync={() => setModal({ kind: "canvas" })}
                  onAddAssignment={() =>
                    setModal({ kind: "assignment", courseId: course.id, assignment: null })
                  }
                  onEditAssignment={(assignment) =>
                    setModal({ kind: "assignment", courseId: course.id, assignment })
                  }
                />
              ))}
            </section>

            <aside className="lg:sticky lg:top-6">
              <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-ink-soft">
                <CalendarClock className="size-4" />
                Weekly study allocation
              </h2>
              <AllocationPanel plan={derived.plan} />
            </aside>
          </div>
        </>
      )}

      {modal.kind === "import" && <ImportSyllabusModal onClose={close} />}
      {modal.kind === "canvas" && <CanvasImportModal onClose={close} />}
      {modal.kind === "paste" && <PasteGradesModal onClose={close} />}
      {modal.kind === "backup" && <BackupModal onClose={close} />}
      {modal.kind === "alerts" && <NotificationsModal onClose={close} />}
      {modal.kind === "course" && <CourseFormModal course={modal.course} onClose={close} />}
      {modal.kind === "assignment" && modalCourse && (
        <AssignmentFormModal course={modalCourse} assignment={modal.assignment} onClose={close} />
      )}
    </div>
  );
}

function OverallCard({
  summary, courseCount,
}: {
  summary: ReturnType<typeof calculateOverallSummary>;
  courseCount: number;
}) {
  const letter = summary.averagePercent === null ? null : percentToGpa(summary.averagePercent).letter;
  const { counts } = summary;
  return (
    <div className="rounded-2xl border border-line bg-card p-5">
      <div className="flex items-center gap-2 text-sm font-medium text-ink-soft">
        <Target className="size-4" />
        Overall average
      </div>
      <div className="mt-2 flex items-baseline gap-3">
        <AnimatedNumber
          value={summary.averagePercent}
          suffix="%"
          className="font-serif text-4xl font-semibold tracking-tight"
        />
        {letter && <span className="text-lg font-medium text-ink-soft">{letter}</span>}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-ink-soft">
        <span>
          GPA{" "}
          <AnimatedNumber value={summary.gpa} decimals={2} className="font-semibold text-ink" />
        </span>
        <span className="text-ink-faint">·</span>
        <span>
          {courseCount} {courseCount === 1 ? "course" : "courses"}
        </span>
        {counts.STRETCH > 0 && <span className="text-warn">{counts.STRETCH} stretch</span>}
        {counts.IMPOSSIBLE > 0 && <span className="text-bad">{counts.IMPOSSIBLE} out of reach</span>}
      </div>
    </div>
  );
}

function BudgetCard({
  budget, onChange, allocated,
}: {
  budget: number;
  onChange: (hours: number) => void;
  allocated: number;
}) {
  const fill = (budget - 5) / 35;
  return (
    <div className="rounded-2xl border border-line bg-card p-5">
      <label htmlFor="budget" className="flex items-center gap-2 text-sm font-medium text-ink-soft">
        <CalendarClock className="size-4" />
        Weekly study budget
      </label>
      <div className="mt-2 flex items-baseline gap-2">
        <span className="tabular font-serif text-4xl font-semibold tracking-tight">{budget}</span>
        <span className="text-lg font-medium text-ink-soft">hrs / week</span>
      </div>
      <input
        id="budget"
        type="range"
        min={5}
        max={40}
        step={1}
        value={budget}
        onChange={(e) => onChange(Number(e.target.value))}
        className="budget mt-4 w-full"
        style={{ "--p": fill } as CSSProperties}
      />
      <div className="mt-1.5 flex justify-between text-xs text-ink-faint">
        <span>5</span>
        <span>
          {allocated > 0 ? `≈ ${(budget / 7).toFixed(1)} hrs a day` : "Nothing left to study for"}
        </span>
        <span>40</span>
      </div>
    </div>
  );
}

function Skeleton() {
  return (
    <div className="space-y-6">
      {/* Pure CSS: appears after 8s even if the page's JavaScript never starts. */}
      <div className="stuck-hint rounded-2xl border border-warn/30 bg-warn-soft px-5 py-4 text-sm text-warn">
        <p className="font-medium">Still loading? The page&apos;s code didn&apos;t start.</p>
        <ol className="mt-2 list-decimal space-y-1 pl-5">
          <li>
            Make sure the address bar says exactly <code className="font-mono">localhost</code>{" "}
            (for example <code className="font-mono">http://localhost:3000</code>), not a number
            like 127.0.0.1 or 192.168…
          </li>
          <li>
            Stop the app with Ctrl+C, delete the <code className="font-mono">.next</code> folder,
            run <code className="font-mono">npm run dev</code> again and hard-refresh.
          </li>
          <li>
            Still stuck? Run <code className="font-mono">npm run local</code> instead, then open{" "}
            <code className="font-mono">http://localhost:3000</code>.
          </li>
        </ol>
        <p className="mt-2">Your saved courses are not lost; they load once the page starts.</p>
      </div>
    <div className="animate-pulse space-y-6" aria-busy="true" aria-label="Loading">
      <div className="grid gap-4 md:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-40 rounded-2xl border border-line bg-card" />
        ))}
      </div>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="h-96 rounded-2xl border border-line bg-card" />
        <div className="h-72 rounded-2xl border border-line bg-card" />
      </div>
    </div>
    </div>
  );
}
