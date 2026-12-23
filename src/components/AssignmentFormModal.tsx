"use client";

import { Check, ListChecks, Plus, Sparkles, Trash2 } from "lucide-react";
import { useState, type CSSProperties } from "react";
import { dateKey } from "@/lib/calendar";
import { suggestSteps } from "@/lib/school";
import { newId, useStore } from "@/lib/store";
import type { Assignment, AssignmentStep, Course } from "@/lib/types";
import { offerUndo } from "./UndoNote";
import { Button, Field, Input, Modal, cx, inputClass } from "./ui";

/** Where a piece of work is: still to do, handed in and waiting, or graded. */
type Stage = "todo" | "in" | "graded";
const stageOf = (a: Assignment | null): Stage => (a?.status !== "completed" ? "todo" : a.pointsEarned === null ? "in" : "graded");

export function AssignmentFormModal({
  course, assignment, grading, onClose,
}: {
  course: Course;
  assignment: Assignment | null;
  /** Opened to enter a score: starts on Graded, with the score box ready. */
  grading?: boolean;
  onClose: () => void;
}) {
  const { addAssignment, updateAssignment, deleteAssignment } = useStore();
  const [title, setTitle] = useState(assignment?.title ?? "");
  const [categoryId, setCategoryId] = useState(assignment?.categoryId ?? course.categories[0]?.id ?? "");
  const [dueDate, setDueDate] = useState(assignment?.dueDate ?? "");
  const [stage, setStage] = useState<Stage>(grading ? "graded" : stageOf(assignment));
  const [mode, setMode] = useState<"points" | "percent">("points");
  const [earned, setEarned] = useState(
    assignment?.pointsEarned != null ? String(assignment.pointsEarned) : "",
  );
  const [possible, setPossible] = useState(String(assignment?.pointsPossible ?? 100));
  const [steps, setSteps] = useState<AssignmentStep[]>(assignment?.steps ?? []);

  const possibleNum = Number(possible);
  const scoreNum = earned.trim() === "" ? null : Number(earned);
  const earnedPoints =
    scoreNum === null || !Number.isFinite(scoreNum)
      ? null
      : mode === "percent"
        ? Math.round(scoreNum * possibleNum) / 100
        : scoreNum;
  // The first thing still missing, said plainly next to the disabled button.
  const missing =
    title.trim() === "" ? "Give it a title."
    : categoryId === "" ? "Pick a category."
    : !Number.isFinite(possibleNum) || possibleNum <= 0 ? "Points possible has to be more than 0."
    : stage === "graded" && (earnedPoints === null || earnedPoints < 0) ? "Enter your score."
    : null;
  const valid = missing === null;

  const switchMode = (next: "points" | "percent") => {
    if (next === mode) return;
    if (scoreNum !== null && Number.isFinite(scoreNum) && possibleNum > 0) {
      const converted = next === "percent" ? (scoreNum / possibleNum) * 100 : (scoreNum / 100) * possibleNum;
      setEarned(String(Math.round(converted * 100) / 100));
    }
    setMode(next);
  };

  const save = () => {
    if (!valid) return;
    const draft = {
      title: title.trim(),
      categoryId,
      dueDate: dueDate || null,
      status: stage === "todo" ? ("upcoming" as const) : ("completed" as const),
      pointsPossible: possibleNum,
      pointsEarned: stage === "graded" ? earnedPoints : null,
      steps: steps.filter((st) => st.title.trim()).map((st) => ({ ...st, title: st.title.trim() })),
    };
    if (!draft.steps.length) (draft as { steps?: AssignmentStep[] }).steps = undefined;
    if (assignment) updateAssignment(course.id, assignment.id, draft);
    else addAssignment(course.id, draft);
    onClose();
  };

  return (
    <Modal
      title={assignment ? "Edit assignment" : "Add assignment"}
      subtitle={course.name}
      onClose={onClose}
      footer={
        <>
          {assignment && (
            <Button
              variant="danger"
              className="mr-auto"
              onClick={() => {
                offerUndo(`Deleted ${assignment.title}`, deleteAssignment(course.id, assignment.id));
                onClose();
              }}
            >
              <Trash2 className="size-4" />
              Delete
            </Button>
          )}
          {missing && <p className={cx("text-xs text-ink-faint", !assignment && "mr-auto")}>{missing}</p>}
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={save} disabled={!valid}>
            {assignment ? "Save changes" : "Add assignment"}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Title">
          <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Midterm 2" autoFocus={!grading} />
        </Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Category">
            <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className={inputClass}>
              {course.categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.weight}%)
                </option>
              ))}
            </select>
          </Field>
          <Field label="Due date">
            <Input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
          </Field>
        </div>
        <div>
          <span className="mb-1 block text-xs font-medium text-ink-soft">Status</span>
          <Segmented
            value={stage}
            onChange={setStage}
            options={[
              { value: "todo", label: "To do" },
              { value: "in", label: "Turned in" },
              { value: "graded", label: "Graded" },
            ]}
          />
        </div>
        <div className="grid grid-cols-2 gap-4">
          {stage === "graded" && (
            <Field label={mode === "points" ? "Points earned" : "Score %"}>
              <Input value={earned} onChange={(e) => setEarned(e.target.value)} type="number" min={0} step="any" autoFocus={grading} />
            </Field>
          )}
          <Field label="Points possible">
            <Input value={possible} onChange={(e) => setPossible(e.target.value)} type="number" min={1} step="any" />
          </Field>
        </div>
        {stage === "todo" && (
          <StepsEditor
            steps={steps}
            setSteps={setSteps}
            dueDate={dueDate}
            suggest={() => setSteps(suggestSteps({ ...(assignment ?? { id: "", categoryId, pointsEarned: null, pointsPossible: possibleNum, status: "upcoming" }), title, dueDate: dueDate || null }, dateKey(new Date()), newId))}
          />
        )}
        {stage === "graded" && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Segmented
              value={mode}
              onChange={switchMode}
              options={[
                { value: "points", label: "Enter points" },
                { value: "percent", label: "Enter score %" },
              ]}
            />
            {earnedPoints !== null && possibleNum > 0 && (
              <span className="tabular text-sm text-ink-soft">
                = {earnedPoints} / {possibleNum} ({((earnedPoints / possibleNum) * 100).toFixed(1)}%)
              </span>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}

function Segmented<T extends string>({
  value, onChange, options,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string }[];
}) {
  return (
    <div
      className="seg relative inline-grid rounded-full p-1"
      style={{
        "--i": Math.max(0, options.findIndex((o) => o.value === value)), "--n": options.length,
        gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))`,
      } as CSSProperties}
    >
      <span aria-hidden className="seg-pill" />
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={cx(
            "press relative z-10 h-8 rounded-full px-4 text-sm font-medium transition-colors duration-200",
            value === o.value ? "text-ink" : "text-ink-soft hover:text-ink",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Break a big assignment into smaller steps, each with its own date on the calendar. */
function StepsEditor({ steps, setSteps, dueDate, suggest }: {
  steps: AssignmentStep[];
  setSteps: (s: AssignmentStep[]) => void;
  dueDate: string;
  suggest: () => void;
}) {
  const edit = (id: string, patch: Partial<AssignmentStep>) => setSteps(steps.map((st) => (st.id === id ? { ...st, ...patch } : st)));
  return (
    <fieldset className="rounded-2xl border border-line p-3">
      <legend className="flex items-center gap-1.5 px-1 text-sm font-semibold"><ListChecks className="size-4" aria-hidden />Steps</legend>
      {steps.length === 0 ? (
        <p className="text-sm text-ink-soft">Big project or test? Split it into smaller steps with their own dates.</p>
      ) : (
        <ul className="space-y-2">
          {steps.map((st, i) => (
            <li key={st.id} className="flex items-center gap-2">
              <button type="button" aria-pressed={st.done} aria-label={st.done ? `Mark step ${i + 1} not done` : `Mark step ${i + 1} done`}
                onClick={() => edit(st.id, { done: !st.done })}
                className={cx("press flex size-8 shrink-0 items-center justify-center rounded-full ring-1", st.done ? "bg-ok text-paper ring-ok" : "ring-line hover:bg-line-soft")}>
                {st.done && <Check className="size-4" />}
              </button>
              <input className={cx(inputClass, "min-w-0 flex-1", st.done && "text-ink-soft line-through")} value={st.title} aria-label={`Step ${i + 1}`}
                onChange={(e) => edit(st.id, { title: e.target.value })} />
              <input type="date" className={cx(inputClass, "w-36 shrink-0")} value={st.date ?? ""} max={dueDate || undefined} aria-label={`Step ${i + 1} date`}
                onChange={(e) => edit(st.id, { date: e.target.value || null })} />
              <button type="button" aria-label={`Remove step ${i + 1}`} onClick={() => setSteps(steps.filter((x) => x.id !== st.id))}
                className="press flex size-8 shrink-0 items-center justify-center rounded-full text-ink-faint hover:bg-line-soft hover:text-ink">
                <Trash2 className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-2 flex flex-wrap gap-1">
        <Button size="sm" variant="ghost" onClick={() => setSteps([...steps, { id: newId(), title: "", date: null, done: false }])}><Plus className="size-3.5" /> Step</Button>
        {steps.length === 0 && dueDate && <Button size="sm" variant="ghost" onClick={suggest}><Sparkles className="size-3.5" /> Suggest steps</Button>}
      </div>
    </fieldset>
  );
}
