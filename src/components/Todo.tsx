"use client";

import { ChevronRight } from "lucide-react";
import type { CSSProperties, ReactNode } from "react";
import type { Todo } from "@/lib/dayPlan";
import { haptic } from "@/lib/haptics";
import { useStore } from "@/lib/store";
import { FlowerIcon } from "./symbols";
import { cx } from "./ui";

/** Checks a piece of work (or one step of it) off, or back on. A graded one stays checked. */
export function useToggleDone() {
  const store = useStore();
  return (courseId: string, assignmentId: string, stepId?: string) => {
    const a = store.state.courses.find((c) => c.id === courseId)?.assignments.find((x) => x.id === assignmentId);
    if (!a) return;
    if (stepId) {
      const done = !a.steps?.find((s) => s.id === stepId)?.done;
      haptic(done ? "medium" : "light");
      store.updateAssignment(courseId, assignmentId, { steps: a.steps?.map((s) => (s.id === stepId ? { ...s, done } : s)) });
    } else if (a.pointsEarned === null) {
      const done = a.status !== "completed";
      haptic(done ? "medium" : "light");
      store.updateAssignment(courseId, assignmentId, { status: done ? "completed" : "upcoming" });
    }
  };
}

/** The round check: a ring in the class color that fills when it's done. */
export function CheckCircle({ done, hue, label, onToggle, disabled }: {
  done: boolean;
  hue: number;
  label: string;
  onToggle: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={done}
      aria-label={label}
      disabled={disabled}
      onClick={onToggle}
      className="cal-tint check-circle -my-1 -ml-2.5 grid size-11 shrink-0 place-items-center rounded-full"
      style={{ "--h": hue } as CSSProperties}
    >
      <svg viewBox="0 0 28 28" className="size-7" aria-hidden>
        <circle className="ring" cx="14" cy="14" r="11.5" />
        <circle className="fill" cx="14" cy="14" r="12.75" />
        <path className="tick" d="M8.6 14.4l3.7 3.7 7.2-7.7" pathLength={1} />
      </svg>
    </button>
  );
}

/** Stands where the check would: a flower for a test (you study for it, you don't hand it in), or a plain dot. */
export function Mark({ hue, test }: { hue: number; test?: boolean }) {
  return (
    <span aria-hidden className="cal-tint -my-1 -ml-2.5 grid size-11 shrink-0 place-items-center" style={{ "--h": hue } as CSSProperties}>
      {test ? <FlowerIcon className="size-[22px] text-bloom" /> : <span className="size-3 rounded-full" style={{ background: "var(--cal-dot)" }} />}
    </span>
  );
}

/** One line on a list of things to do: check it, or tap the words to open it. */
export function TodoRow({ todo: t, today, when, onOpen, action }: {
  todo: Todo;
  today: string;
  /** What to say on the right, like "Tomorrow". Left out when the list's heading already says it. */
  when?: string;
  onOpen: () => void;
  action?: ReactNode;
}) {
  const toggle = useToggleDone();
  // A test that hasn't happened yet can't be done.
  const ahead = t.test && t.date > today && !t.done;
  return (
    <div className="flex items-center gap-1 py-2.5">
      {ahead ? (
        <Mark hue={t.hue} test />
      ) : (
        <CheckCircle
          done={t.done} hue={t.hue} disabled={t.graded}
          label={t.done ? `${t.title}, done. Tap to undo.` : t.test ? `Mark ${t.title} taken` : `Mark ${t.title} done`}
          onToggle={() => toggle(t.courseId, t.assignmentId, t.stepId)}
        />
      )}
      <button type="button" onClick={onOpen} className="group flex min-w-0 flex-1 items-center gap-3 py-0.5 text-left">
        <span className="min-w-0 flex-1">
          <span className={cx("strike whole block text-[17px] font-semibold leading-snug tracking-[-0.01em]", t.done && "is-done")}>
            <span>{ahead ? `Study for ${t.title}` : t.title}</span>
          </span>
          <span className="whole block text-[14px] leading-snug text-ink-soft">{t.of ? `${t.of}` : t.course}</span>
        </span>
        {when && <span className={cx("shrink-0 text-[14px] font-semibold", when === "Today" && !t.done ? "text-bloom" : "text-ink-soft")}>{when}</span>}
        {!when && !action && <ChevronRight aria-hidden className="size-4 shrink-0 text-ink-faint/70" />}
      </button>
      {action}
    </div>
  );
}
