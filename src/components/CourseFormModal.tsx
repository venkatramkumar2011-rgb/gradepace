"use client";

import { prefs } from "@/lib/prefs";
import { Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { newId, useStore } from "@/lib/store";
import type { Course } from "@/lib/types";
import { confirmFirst } from "./Confirm";
import { AnimatedNumber, Button, Field, IconButton, Input, Modal, cx } from "./ui";

export interface CategoryRow {
  id: string;
  name: string;
  weight: string;
  dropLowest: string;
}

export function DifficultyPicker({
  value, onChange,
}: {
  value: number;
  onChange: (n: number) => void;
}) {
  return (
    <div className="flex gap-1" role="radiogroup" aria-label="Difficulty">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          role="radio"
          aria-checked={value === n}
          onClick={() => onChange(n)}
          className={cx(
            "h-9 flex-1 rounded-lg border text-sm font-medium transition-colors",
            value === n
              ? "border-accent bg-accent text-on-accent"
              : "border-line bg-field text-ink-soft hover:bg-line-soft",
          )}
        >
          {n}
        </button>
      ))}
    </div>
  );
}

export function CategoryEditor({
  rows, onChange,
}: {
  rows: CategoryRow[];
  onChange: (rows: CategoryRow[]) => void;
}) {
  const total = rows.reduce((s, r) => s + (Number(r.weight) || 0), 0);
  const set = (id: string, patch: Partial<CategoryRow>) =>
    onChange(rows.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  return (
    <div>
      <div className="mb-1 grid grid-cols-[minmax(0,1fr)_4.5rem_4.5rem_2rem] gap-2 text-xs font-medium text-ink-soft">
        <span>Category</span>
        <span>Weight %</span>
        <span>Drop lowest</span>
        <span />
      </div>
      <div className="space-y-2">
        {rows.map((r) => (
          <div key={r.id} className="grid grid-cols-[minmax(0,1fr)_4.5rem_4.5rem_2rem] items-center gap-2">
            <Input
              value={r.name}
              onChange={(e) => set(r.id, { name: e.target.value })}
              placeholder="e.g. Exams"
              aria-label="Category name"
            />
            <Input
              value={r.weight}
              onChange={(e) => set(r.id, { weight: e.target.value })}
              type="number" min={0} max={100} step="any"
              aria-label="Weight percent"
            />
            <Input
              value={r.dropLowest}
              onChange={(e) => set(r.id, { dropLowest: e.target.value })}
              type="number" min={0} step={1}
              aria-label="Drop lowest"
            />
            <IconButton label="Remove category" onClick={() => onChange(rows.filter((x) => x.id !== r.id))}>
              <Trash2 className="size-4" />
            </IconButton>
          </div>
        ))}
      </div>
      <div className="mt-3 flex items-center justify-between">
        <Button
          size="sm"
          onClick={() => onChange([...rows, { id: newId(), name: "", weight: "", dropLowest: "0" }])}
        >
          <Plus className="size-3.5" />
          Add category
        </Button>
        <span className={cx("tabular text-sm", Math.abs(total - 100) < 0.01 ? "text-ok" : "text-warn")}>
          Total <AnimatedNumber value={total} decimals={total % 1 ? 1 : 0} suffix="%" />
          {Math.abs(total - 100) >= 0.01 && " · will be scaled to 100%"}
        </span>
      </div>
    </div>
  );
}

/** Categories a new class starts with, unless Settings has its own. */
export const DEFAULT_NEW_CATEGORIES = [
  { name: "Exams", weight: 50 },
  { name: "Labs", weight: 30 },
  { name: "Homework", weight: 20 },
];

export const toCategories = (rows: CategoryRow[]) =>
  rows
    .filter((r) => r.name.trim())
    .map((r) => ({
      id: r.id,
      name: r.name.trim(),
      weight: Math.max(0, Number(r.weight) || 0),
      dropLowest: Math.max(0, Math.floor(Number(r.dropLowest) || 0)),
    }));

export function CourseFormModal({ course, onClose }: { course: Course | null; onClose: () => void }) {
  const { addCourse, updateCourse, deleteCourse } = useStore();
  const [name, setName] = useState(course?.name ?? "");
  const [target, setTarget] = useState(String(course?.targetGrade ?? prefs().defaultTarget ?? 90));
  const [difficulty, setDifficulty] = useState(course?.difficulty ?? 3);
  const [rows, setRows] = useState<CategoryRow[]>(
    course
      ? course.categories.map((c) => ({
          id: c.id, name: c.name, weight: String(c.weight), dropLowest: String(c.dropLowest),
        }))
      : (prefs().defaultCategories?.length ? prefs().defaultCategories! : DEFAULT_NEW_CATEGORIES).map((c) => ({
          id: newId(), name: c.name, weight: String(c.weight), dropLowest: "0",
        })),
  );

  const categories = toCategories(rows);
  const targetNum = Number(target);
  const valid =
    name.trim() !== "" && categories.length > 0 && Number.isFinite(targetNum) && targetNum > 0 &&
    categories.some((c) => c.weight > 0);
  const removed = course
    ? course.assignments.filter((a) => !categories.some((c) => c.id === a.categoryId)).length
    : 0;

  const save = () => {
    if (!valid) return;
    const draft = { name: name.trim(), targetGrade: targetNum, difficulty, categories };
    if (course) updateCourse(course.id, draft);
    else addCourse({ ...draft, assignments: [] });
    onClose();
  };

  return (
    <Modal
      title={course ? "Edit course" : "Add course"}
      onClose={onClose}
      footer={
        <>
          {course && (
            <Button
              variant="danger"
              className="mr-auto"
              onClick={async () => {
                if (!(await confirmFirst({ title: `Delete ${course.name}?`, text: "Its assignments and grades go with it. You can't undo this.", yes: "Delete", danger: true }))) return;
                deleteCourse(course.id);
                onClose();
              }}
            >
              <Trash2 className="size-4" />
              Delete course
            </Button>
          )}
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={save} disabled={!valid}>
            {course ? "Save changes" : "Create course"}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Course name">
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Organic Chemistry" autoFocus />
        </Field>
        <div className="grid grid-cols-2 gap-4 max-[370px]:grid-cols-1">
          <Field label="Target grade %">
            <Input value={target} onChange={(e) => setTarget(e.target.value)} type="number" min={1} max={110} step="any" />
          </Field>
          <Field label="Difficulty (1 easy, 5 hardest)">
            <DifficultyPicker value={difficulty} onChange={setDifficulty} />
          </Field>
        </div>
        <div>
          <div className="mb-2 text-sm font-medium">Grading categories</div>
          <CategoryEditor rows={rows} onChange={setRows} />
          {removed > 0 && (
            <p className="mt-2 text-sm text-warn">
              Saving will also delete {removed} assignment{removed === 1 ? "" : "s"} in the removed
              categor{removed === 1 ? "y" : "ies"}.
            </p>
          )}
        </div>
      </div>
    </Modal>
  );
}
