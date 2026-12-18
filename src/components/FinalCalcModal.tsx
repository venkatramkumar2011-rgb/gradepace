"use client";

import { Check, X } from "lucide-react";
import { useState, type CSSProperties } from "react";
import { finalNeedsByHand, finalNeedsForCourse, pickFinal, type FinalNeed } from "@/lib/finals";
import { calculateTargetRequirements, calculateUpcomingWeights } from "@/lib/gradeEngine";
import { useStore } from "@/lib/store";
import { Lean } from "./Lean";
import { AnimatedNumber, Field, Modal, cx, inputClass } from "./ui";

/** "What do I need on the final?" for a class in the app, or by hand for any class. */
export function FinalCalcModal({ courseId, onClose }: { courseId?: string; onClose: () => void }) {
  const { state, now } = useStore();
  const courses = state.courses;
  const [mode, setMode] = useState<"class" | "hand">(courses.length ? "class" : "hand");
  return (
    <Modal title="What do I need on the final?" subtitle="The score that gets you each grade." onClose={onClose}>
      <div className="seg relative mb-5 flex rounded-full p-1" role="tablist" aria-label="How to work it out"
        style={{ "--i": mode === "class" ? 0 : 1, "--n": 2 } as CSSProperties}>
        <span aria-hidden className="seg-pill" />
        {(["class", "hand"] as const).map((m) => (
          <button key={m} type="button" role="tab" aria-selected={mode === m} onClick={() => setMode(m)}
            className={cx("relative z-10 h-9 flex-1 rounded-full text-sm font-medium transition-colors",
              mode === m ? "text-ink" : "text-ink-faint hover:text-ink")}>
            {m === "class" ? "From a class" : "By hand"}
          </button>
        ))}
      </div>
      {mode === "class" ? <FromClass courses={courses} now={now} initial={courseId} /> : <ByHand />}
    </Modal>
  );
}

function FromClass({ courses, now, initial }: { courses: ReturnType<typeof useStore>["state"]["courses"]; now: Date; initial?: string }) {
  const [courseId, setCourseId] = useState(initial ?? courses[0]?.id ?? "");
  const course = courses.find((c) => c.id === courseId);
  const upcoming = course ? calculateUpcomingWeights(course, now) : [];
  const [picked, setPicked] = useState<Record<string, string>>({});
  const finalId = course ? (picked[course.id] ?? pickFinal(course, now)) : null;
  const current = course ? calculateTargetRequirements(course).currentGrade : null;
  const [restByCourse, setRest] = useState<Record<string, number>>({});
  const rest = course ? (restByCourse[course.id] ?? Math.round(current ?? 90)) : 90;

  if (courses.length === 0) return <p className="text-ink-soft">Add a class first, or work it out by hand.</p>;

  const result = course && finalId ? finalNeedsForCourse(course, finalId, rest) : null;

  return (
    <div className="space-y-4">
      <Field label="Class">
        <select value={courseId} onChange={(e) => setCourseId(e.target.value)} className={inputClass}>
          {courses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </Field>
      {!course || upcoming.length === 0 ? (
        <p className="rounded-xl bg-line-soft/60 p-3 text-sm text-ink-soft">
          Nothing left to grade in this class, so the grade is set. Try “By hand” for a final that isn&apos;t listed.
        </p>
      ) : (
        <>
          <Field label="Which one is the final?">
            <select value={finalId ?? ""} onChange={(e) => setPicked({ ...picked, [course.id]: e.target.value })} className={inputClass}>
              {upcoming.map((u) => (
                <option key={u.assignment.id} value={u.assignment.id}>
                  {u.assignment.title} ({u.weight.toFixed(1)}% of grade)
                </option>
              ))}
            </select>
          </Field>
          {upcoming.length > 1 && (
            <label className="block">
              <span className="flex items-baseline justify-between text-[13px] font-medium text-ink-soft">
                <span>Everything else left lands at</span>
                <span className="text-ink"><AnimatedNumber value={rest} decimals={0} suffix="%" /></span>
              </span>
              <input type="range" min={50} max={100} value={rest}
                onChange={(e) => setRest({ ...restByCourse, [course.id]: Number(e.target.value) })}
                className="budget mt-2 w-full" style={{ "--p": (rest - 50) / 50 } as CSSProperties}
                aria-valuetext={`${rest} percent on everything else`} />
            </label>
          )}
          {result && (
            <>
              <p className="text-sm text-ink-soft">
                The final is worth <b className="font-semibold text-ink"><AnimatedNumber value={result.weight} suffix="%" /></b> of
                your grade{current !== null && <> and you&apos;re at <b className="font-semibold text-ink"><AnimatedNumber value={current} suffix="%" /></b> now</>}.
              </p>
              <Needs needs={result.needs} />
            </>
          )}
        </>
      )}
    </div>
  );
}

function ByHand() {
  const [current, setCurrent] = useState("85");
  const [weight, setWeight] = useState("20");
  const c = Number(current);
  const w = Number(weight);
  const ok = current !== "" && weight !== "" && Number.isFinite(c) && Number.isFinite(w) && c >= 0 && c <= 120 && w > 0 && w <= 100;
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <Field label="Your grade now (%)">
          <input inputMode="decimal" value={current} onChange={(e) => setCurrent(e.target.value.replace(/[^\d.]/g, ""))} className={inputClass} />
        </Field>
        <Field label="Final is worth (%)">
          <input inputMode="decimal" value={weight} onChange={(e) => setWeight(e.target.value.replace(/[^\d.]/g, ""))} className={inputClass} />
        </Field>
      </div>
      {ok ? <Needs needs={finalNeedsByHand(c, w)} /> : (
        <p className="text-sm text-ink-faint">Enter your grade and how much the final counts (1 to 100%).</p>
      )}
    </div>
  );
}

function Needs({ needs }: { needs: FinalNeed[] }) {
  return (
    <ul className="divide-y divide-line-soft overflow-hidden rounded-2xl ring-1 ring-line">
      {needs.map((n) => (
        <li key={n.label} className="flex items-center gap-4 px-4 py-3">
          <span className="w-16 shrink-0">
            <span className="display block text-[28px] leading-none"><Lean>{n.label === "Target" ? "Goal" : n.label}</Lean></span>
            <span className="mt-1 block text-xs text-ink-faint">{Math.round(n.target)}%+</span>
          </span>
          <span className="min-w-0 flex-1 text-right">
            {n.state === "need" ? (
              <>
                <AnimatedNumber value={n.needed} suffix="%" className={cx("text-[26px] font-semibold tracking-[-0.03em]", n.needed > 90 ? "text-warn" : "text-ink")} />
                <span className="block text-xs text-ink-faint">needed on the final</span>
              </>
            ) : n.state === "secured" ? (
              <span className="inline-flex items-center gap-1.5 text-sm font-medium text-ok">
                <Check className="size-4" strokeWidth={2.5} /> Yours even with a 0
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-sm font-medium text-bad">
                <X className="size-4" strokeWidth={2.5} /> Out of reach
              </span>
            )}
          </span>
        </li>
      ))}
    </ul>
  );
}
