"use client";

import { CircleAlert } from "lucide-react";
import type { CSSProperties } from "react";
import { parseKey } from "@/lib/calendar";
import { missingQuestions } from "@/lib/gradeEngine";
import { useStore } from "@/lib/store";
import type { Course } from "@/lib/types";
import { offerUndo } from "./UndoNote";

const HANDED_IN: Record<string, string> = {
  paper: "it's handed in on paper",
  none: "there's nothing to hand in on Canvas",
  external: "it's handed in outside Canvas",
};

/**
 * "Is this really missing?" Late work that would drag a grade down, but only
 * after a yes: Canvas's automatic missing grade on something you can't hand
 * in on Canvas, or past-due work with no grade (with "count missing work as
 * 0" on). Until you answer, it doesn't count.
 */
export function MissingCheck({ courses }: { courses: Course[] }) {
  const { updateAssignment } = useStore();
  const questions = missingQuestions(courses);
  if (questions.length === 0) return null;

  const answer = (courseId: string, id: string, title: string, value: "yes" | "no") => {
    updateAssignment(courseId, id, { missing: value });
    offerUndo(value === "yes" ? `${title} counts as missing.` : `${title} won't count until it's graded.`, () =>
      updateAssignment(courseId, id, { missing: undefined }),
    );
  };

  return (
    <section className="rise mx-auto mt-6 max-w-2xl rounded-[26px] bg-card p-5 shadow-[var(--shadow-pop)] rail:mx-0" style={{ "--i": 1 } as CSSProperties} aria-label="Really missing?">
      <h2 className="flex items-center gap-2 text-[19px] font-semibold tracking-[-0.01em]">
        <CircleAlert className="size-5 text-bad" />
        Really missing?
      </h2>
      <p className="mt-1 text-[14px] text-ink-soft">
        {questions.length === 1 ? "This doesn't" : "These don't"} count toward your grade until you say so.
      </p>
      <ul className="mt-3 divide-y-2 divide-line">
        {questions.map(({ courseId, courseName, assignment: a, reason }) => {
          const due = a.dueDate ? parseKey(a.dueDate).toLocaleDateString(undefined, { month: "short", day: "numeric" }) : null;
          const why = reason === "canvas-grade"
            ? `Canvas gave it ${a.pointsEarned ?? 0}/${a.pointsPossible} for missing work, but ${HANDED_IN[a.submit ?? "none"] ?? HANDED_IN.none}.`
            : "It's past due and has no grade yet.";
          return (
            <li key={`${courseId}-${a.id}`} className="py-3">
              <p className="text-[16px] font-semibold leading-snug">{a.title}</p>
              <p className="text-[14px] text-ink-soft">{courseName}{due ? `, due ${due}` : ""}</p>
              <p className="mt-1 text-[14px] text-ink-soft">{why}</p>
              <div className="mt-2.5 flex flex-wrap gap-2">
                <button type="button" onClick={() => answer(courseId, a.id, a.title, "yes")}
                  className="press h-10 rounded-full bg-bad-soft px-4 text-[15px] font-semibold text-bad">
                  {reason === "canvas-grade" ? "Yes, it's missing" : "Yes, count it as 0"}
                </button>
                <button type="button" onClick={() => answer(courseId, a.id, a.title, "no")}
                  className="press h-10 rounded-full bg-paper px-4 text-[15px] font-semibold text-ink ring-1 ring-line">
                  No, it&apos;s not
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
