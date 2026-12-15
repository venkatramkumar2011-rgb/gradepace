"use client";

import { Trash2 } from "lucide-react";
import { useState } from "react";
import { useStore } from "@/lib/store";
import type { Assignment, AssignmentStatus, Course } from "@/lib/types";
import { Button, Field, Input, Modal, cx, inputClass } from "./ui";

export function AssignmentFormModal({
  course, assignment, onClose,
}: {
  course: Course;
  assignment: Assignment | null;
  onClose: () => void;
}) {
  const { addAssignment, updateAssignment, deleteAssignment } = useStore();
  const [title, setTitle] = useState(assignment?.title ?? "");
  const [categoryId, setCategoryId] = useState(assignment?.categoryId ?? course.categories[0]?.id ?? "");
  const [dueDate, setDueDate] = useState(assignment?.dueDate ?? "");
  const [status, setStatus] = useState<AssignmentStatus>(assignment?.status ?? "upcoming");
  const [mode, setMode] = useState<"points" | "percent">("points");
  const [earned, setEarned] = useState(
    assignment?.pointsEarned != null ? String(assignment.pointsEarned) : "",
  );
  const [possible, setPossible] = useState(String(assignment?.pointsPossible ?? 100));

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
    : status !== "upcoming" && (earnedPoints === null || earnedPoints < 0) ? "Enter your score, or mark it as upcoming."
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
      status,
      pointsPossible: possibleNum,
      pointsEarned: status === "completed" ? earnedPoints : null,
    };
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
                deleteAssignment(course.id, assignment.id);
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
          <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Midterm 2" autoFocus />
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
            value={status}
            onChange={setStatus}
            options={[
              { value: "upcoming", label: "Upcoming" },
              { value: "completed", label: "Completed" },
            ]}
          />
        </div>
        <div className="grid grid-cols-2 gap-4">
          {status === "completed" && (
            <Field label={mode === "points" ? "Points earned" : "Score %"}>
              <Input value={earned} onChange={(e) => setEarned(e.target.value)} type="number" min={0} step="any" />
            </Field>
          )}
          <Field label="Points possible">
            <Input value={possible} onChange={(e) => setPossible(e.target.value)} type="number" min={1} step="any" />
          </Field>
        </div>
        {status === "completed" && (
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
    <div className="inline-flex rounded-lg border border-line bg-line-soft p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={cx(
            "h-8 rounded-md px-3 text-sm font-medium transition-colors",
            value === o.value ? "bg-card text-ink shadow-[var(--shadow-surface)]" : "text-ink-soft hover:text-ink",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
