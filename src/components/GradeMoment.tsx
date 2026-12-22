"use client";

import { Sparkles, Target, Wind, X } from "lucide-react";
import { useStore } from "@/lib/store";
import type { Course } from "@/lib/types";
import { Button, IconButton, cx, formatPct } from "./ui";

/**
 * A short, kind note right after a grade is logged: a cheer for a great one,
 * the new bar after a rough one, and a way forward when the target slips away.
 */
export function GradeMoment({ course, onSeePlan }: { course: Course; onSeePlan: () => void }) {
  const { lastGrade: g, dismissGrade, updateCourse } = useStore();
  if (!g || g.courseId !== course.id) return null;

  const pct = formatPct(g.percent, 0);
  const need = g.after.requiredAverage;
  const best = Math.floor(g.after.maxAchievable);

  const tone =
    g.mood === "great" ? "bg-ok-soft text-ok ring-ok/25"
    : g.mood === "steady" ? "bg-card text-ink-soft ring-line"
    : "bg-accent-soft text-accent-ink ring-accent/30";
  const Icon = g.mood === "great" ? Sparkles : g.mood === "out-of-reach" ? Target : Wind;

  let title: string;
  let body: string;
  if (g.mood === "great") {
    title = `Nice, ${pct} on ${g.assignmentTitle}!`;
    body = need === null ? "That wraps up the graded work in this class." : `That lowers the bar: ${formatPct(need)} on the rest now does it.`;
  } else if (g.mood === "steady") {
    title = `${pct} on ${g.assignmentTitle}, right on pace.`;
    body = need === null ? "That wraps up the graded work in this class." : `Keep averaging ${formatPct(need)} on what's left.`;
  } else if (g.mood === "rough") {
    title = "That one stung, and that's okay.";
    body = `${g.assignmentTitle} came in at ${pct}. One grade doesn't decide the class: ${
      need === null ? "nothing else is graded, so this is your final." : `${formatPct(need)} on what's left still gets you to ${formatPct(course.targetGrade, 0)}, and your week plan just moved more hours here.`
    }`;
  } else {
    title = "That one hurt. Let's reset the goal.";
    body = `${formatPct(course.targetGrade, 0)} isn't reachable anymore, but you can still finish as high as ${formatPct(g.after.maxAchievable)}. A new target keeps the plan honest.`;
  }

  return (
    <div role="status" className={cx("rise mx-auto mt-5 max-w-3xl rounded-2xl px-5 py-4 ring-1", tone)}>
      <div className="flex items-start gap-3">
        <Icon className="mt-0.5 size-5 shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-ink">{title}</p>
          <p className="mt-1 text-pretty text-sm leading-relaxed text-ink-soft">{body}</p>
          {(g.mood === "rough" || g.mood === "out-of-reach") && (
            <div className="mt-3 flex flex-wrap gap-2">
              {g.mood === "out-of-reach" && best > 0 && (
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => {
                    updateCourse(course.id, { targetGrade: best });
                    dismissGrade();
                  }}
                >
                  Aim for {best}%
                </Button>
              )}
              {g.mood === "rough" && need !== null && (
                <Button size="sm" variant="secondary" onClick={onSeePlan}>
                  Plan study time
                </Button>
              )}
            </div>
          )}
        </div>
        <IconButton label="Dismiss" className="-mr-2 -mt-1" onClick={dismissGrade}>
          <X className="size-4" />
        </IconButton>
      </div>
    </div>
  );
}
