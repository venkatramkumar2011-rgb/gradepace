"use client";

import { ClipboardPaste, FileUp, GraduationCap, Link2, Plus } from "lucide-react";
import { useMemo, useState, type CSSProperties } from "react";
import {
  allocateWeeklyStudyHours, calculateOverallSummary, calculateTargetRequirements,
  calculateUpcomingWeights, percentToGpa, type TargetRequirements,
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
import { AnimatedNumber, Button, Menu, formatPct, type MenuItem } from "./ui";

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

  const addItems: MenuItem[] = [
    {
      label: "Connect Canvas",
      hint: "Import courses, weights and grades",
      icon: <Link2 className="size-4" />,
      onSelect: () => setModal({ kind: "canvas" }),
    },
    {
      label: "Paste from MiStar",
      hint: "Or any school portal's grade table",
      icon: <ClipboardPaste className="size-4" />,
      onSelect: () => setModal({ kind: "paste" }),
    },
    {
      label: "Import a syllabus",
      hint: "Paste text or upload a PDF",
      icon: <FileUp className="size-4" />,
      onSelect: () => setModal({ kind: "import" }),
    },
    {
      label: "Add manually",
      hint: "Set up categories yourself",
      icon: <Plus className="size-4" />,
      onSelect: () => setModal({ kind: "course", course: null }),
    },
  ];

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pb-20 sm:px-6 lg:px-8">
      <header className="flex items-center justify-between gap-4 py-4">
        <div className="flex items-center gap-2.5">
          <div className="flex size-8 items-center justify-center rounded-[9px] bg-accent text-on-accent shadow-[inset_0_1px_0_rgb(255_255_255/0.18)]">
            <GraduationCap className="size-[18px]" strokeWidth={2} />
          </div>
          <h1 className="text-[17px] font-semibold tracking-[-0.015em]">GradePace</h1>
        </div>
        <div className="flex items-center gap-0.5">
          <ThemeToggle />
          <AccountMenu onBackup={() => setModal({ kind: "backup" })} />
        </div>
      </header>

      {!hydrated ? (
        <Skeleton />
      ) : (
        <>
          <MoveLocalCourses />
          {state.courses.length === 0 ? (
            <EmptyState items={addItems} />
          ) : (
            <Summary
              courses={state.courses}
              requirements={derived.requirements}
              summary={derived.summary}
              budget={state.weeklyStudyBudget}
              onBudget={store.setBudget}
              allocated={derived.plan.totalAllocated}
            />
          )}

          {state.courses.length > 0 && (
            <div className="mt-10 grid items-start gap-10 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-12">
              <section className="min-w-0">
                <div className="mb-3 flex min-h-8 items-center justify-between gap-3">
                  <h2 className="text-[15px] font-semibold tracking-[-0.01em]">Courses</h2>
                  <div className="flex items-center gap-1">
                    <CanvasAutoSync
                      onReconnect={() => setModal({ kind: "canvas" })}
                      onAlerts={() => setModal({ kind: "alerts" })}
                    />
                    <Menu
                      label="Add coursework"
                      items={addItems}
                      trigger={({ open, toggle }) => (
                        <Button size="sm" variant="secondary" aria-expanded={open} onClick={toggle}>
                          <Plus className="size-3.5" />
                          Add
                        </Button>
                      )}
                    />
                  </div>
                </div>
                <div className="space-y-4">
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
                </div>
              </section>

              <aside className="lg:sticky lg:top-6">
                <h2 className="mb-3 flex min-h-8 items-center text-[15px] font-semibold tracking-[-0.01em]">
                  This week
                </h2>
                <AllocationPanel plan={derived.plan} />
              </aside>
            </div>
          )}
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

/** The page's lead: one plain sentence about where you stand, then GPA and the budget. */
function Summary({
  courses, requirements, summary, budget, onBudget, allocated,
}: {
  courses: Course[];
  requirements: Map<string, TargetRequirements>;
  summary: ReturnType<typeof calculateOverallSummary>;
  budget: number;
  onBudget: (hours: number) => void;
  allocated: number;
}) {
  const avg = summary.averagePercent;
  const letter = avg === null ? null : percentToGpa(avg).letter;

  // The course that most needs attention: out of reach first, then the biggest stretch.
  const rank = { IMPOSSIBLE: 0, STRETCH: 1, ON_TRACK: 2 } as const;
  const focus = courses
    .map((c) => ({ c, r: requirements.get(c.id)! }))
    .filter(({ r }) => r.status !== "ON_TRACK")
    .sort((x, y) => rank[x.r.status] - rank[y.r.status] || y.r.gradeGap - x.r.gradeGap)[0];

  return (
    <section className="pt-6 sm:pt-10">
      <p className="max-w-3xl text-balance text-[27px] font-semibold leading-[1.18] tracking-[-0.028em] sm:text-[34px]">
        {avg === null ? (
          "No grades logged yet."
        ) : (
          <>
            You&apos;re averaging <AnimatedNumber value={avg} suffix="%" />{" "}
            <span className="text-ink-soft">({letter})</span>.
          </>
        )}{" "}
        <span className="text-ink-soft">
          {!focus ? (
            "Every course is on track."
          ) : focus.r.status === "IMPOSSIBLE" ? (
            <>
              {focus.c.name}&apos;s {formatPct(focus.c.targetGrade, 0)} target is{" "}
              <span className="text-bad">out of reach</span>.
            </>
          ) : (
            <>
              {focus.c.name} needs{" "}
              <span className="text-warn">
                <AnimatedNumber value={focus.r.requiredAverage} suffix="%" />
              </span>{" "}
              on what&apos;s left.
            </>
          )}
        </span>
      </p>

      <div className="mt-7 flex flex-col gap-5 sm:flex-row sm:items-center sm:gap-10">
        <div className="flex items-baseline gap-2 text-sm text-ink-soft">
          GPA
          <AnimatedNumber value={summary.gpa} decimals={2} className="text-xl font-semibold tracking-[-0.02em] text-ink" />
        </div>
        <div className="hidden h-8 w-px bg-line sm:block" />
        <Budget budget={budget} onChange={onBudget} allocated={allocated} />
      </div>
    </section>
  );
}

function Budget({
  budget, onChange, allocated,
}: {
  budget: number;
  onChange: (hours: number) => void;
  allocated: number;
}) {
  const fill = (budget - 5) / 35;
  return (
    <div className="w-full sm:max-w-sm">
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <label htmlFor="budget" className="text-ink-soft">
          Study budget
        </label>
        <span className="text-ink-soft">
          <span className="tabular text-xl font-semibold tracking-[-0.02em] text-ink">{budget}</span> hrs a week
        </span>
      </div>
      <input
        id="budget"
        type="range"
        min={5}
        max={40}
        step={1}
        value={budget}
        onChange={(e) => onChange(Number(e.target.value))}
        className="budget mt-1 w-full"
        style={{ "--p": fill } as CSSProperties}
        aria-valuetext={`${budget} hours a week`}
      />
      <p className="text-xs text-ink-faint">
        {allocated > 0 ? `About ${(budget / 7).toFixed(1)} hrs a day` : "Nothing left to study for"}
      </p>
    </div>
  );
}

function EmptyState({ items }: { items: MenuItem[] }) {
  return (
    <section className="pt-8 sm:pt-14">
      <h2 className="text-[27px] font-semibold leading-[1.18] tracking-[-0.028em] sm:text-[34px]">
        Add your first course.
      </h2>
      <p className="mt-2 max-w-md text-ink-soft">
        GradePace works out the average you need on what&apos;s left, and where your study hours
        should go.
      </p>
      <div className="mt-7 grid max-w-2xl gap-2 sm:grid-cols-2">
        {items.map((item) => (
          <button
            key={item.label}
            type="button"
            onClick={item.onSelect}
            className="press surface flex items-start gap-3 p-4 text-left hover:border-accent/40"
          >
            <span className="mt-0.5 text-accent">{item.icon}</span>
            <span>
              <span className="block text-sm font-medium">{item.label}</span>
              <span className="block text-[13px] text-ink-soft">{item.hint}</span>
            </span>
          </button>
        ))}
      </div>
    </section>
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
    <div className="animate-pulse pt-6 sm:pt-10" aria-busy="true" aria-label="Loading">
      <div className="h-8 w-3/4 max-w-xl rounded-lg bg-line-soft" />
      <div className="mt-3 h-8 w-1/2 max-w-sm rounded-lg bg-line-soft" />
      <div className="mt-8 h-10 w-full max-w-sm rounded-lg bg-line-soft" />
      <div className="mt-10 grid gap-10 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-12">
        <div className="h-80 rounded-2xl bg-line-soft" />
        <div className="h-60 rounded-2xl bg-line-soft" />
      </div>
    </div>
    </div>
  );
}
