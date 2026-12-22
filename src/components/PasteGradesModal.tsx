"use client";

import { prefs } from "@/lib/prefs";
import { ArrowLeft, ClipboardPaste, Info, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { parsePastedGrades, type PastedGrades } from "@/lib/gradePaste";
import { newId, useStore } from "@/lib/store";
import type { Assignment, Course } from "@/lib/types";
import {
  CategoryEditor, DifficultyPicker, toCategories, type CategoryRow,
} from "./CourseFormModal";
import { Button, Field, IconButton, Input, Modal, cx, inputClass } from "./ui";

const SAMPLE = `Biology - Period 3
Tests 40%
Labs 30%
Homework 20%
Participation 10%
Assignment\tCategory\tDue Date\tScore\tPossible\tPercent
Cell Structure Test\tTests\t10/02/2026\t41\t50\t82%
Microscope Lab\tLabs\t10/09/2026\t19\t20\t95%
Ch. 4 Reading Questions\tHomework\t10/14/2026\tM\t10\t0%
Osmosis Lab\tLabs\t10/23/2026\t17\t20\t85%
Ch. 5 Reading Questions\tHomework\t10/28/2026\t10\t10\t100%
October Participation\tParticipation\t10/31/2026\t9\t10\t90%
Genetics Test\tTests\t11/24/2026\t\t50\t
Punnett Square Lab\tLabs\t11/20/2026\t\t20\t`;

interface Row {
  id: string;
  title: string;
  categoryId: string;
  dueDate: string;
  earned: string;
  possible: string;
  /** Id of the existing assignment this row updates, when adding to a course. */
  matchId?: string;
}

interface Preview {
  courseId: string | null;
  name: string;
  target: string;
  difficulty: number;
  categories: CategoryRow[];
  rows: Row[];
  weightsFound: boolean;
  newCategoryNames: string[];
  skipped: number;
}

const NEW = "__new__";
const norm = (s: string) => s.trim().toLowerCase();

/** Turns read grades into an editable review, matched against an existing course when one is given. */
export function buildPreview(parsed: PastedGrades, existing: Course | null): Preview {
  let categories: CategoryRow[];
  const newCategoryNames: string[] = [];
  if (existing) {
    categories = existing.categories.map((c) => ({
      id: c.id, name: c.name, weight: String(c.weight), dropLowest: String(c.dropLowest),
    }));
    for (const c of parsed.categories) {
      if (!categories.some((r) => norm(r.name) === norm(c.name))) {
        newCategoryNames.push(c.name);
        categories.push({
          id: newId(), name: c.name, weight: parsed.weightsFound ? String(c.weight) : "0", dropLowest: "0",
        });
      }
    }
  } else {
    categories = parsed.categories.map((c) => ({
      id: newId(), name: c.name, weight: String(c.weight), dropLowest: "0",
    }));
  }

  const idFor = (name: string) =>
    categories.find((c) => norm(c.name) === norm(name))?.id ?? categories[0]?.id ?? "";
  const rows: Row[] = parsed.assignments.map((a) => ({
    id: newId(),
    title: a.title,
    categoryId: idFor(a.categoryName),
    dueDate: a.dueDate ?? "",
    earned: a.pointsEarned === null ? "" : String(Math.round(a.pointsEarned * 100) / 100),
    possible: String(a.pointsPossible),
    matchId: existing?.assignments.find((x) => norm(x.title) === norm(a.title))?.id,
  }));

  return {
    courseId: existing?.id ?? null,
    name: existing?.name ?? parsed.courseName ?? "",
    target: String(existing?.targetGrade ?? prefs().defaultTarget ?? 90),
    difficulty: existing?.difficulty ?? 3,
    categories,
    rows,
    weightsFound: parsed.weightsFound,
    newCategoryNames,
    skipped: parsed.skipped,
  };
}

export function PasteGradesModal({
  onClose, initial, onBack, onSaved,
}: {
  onClose: () => void;
  /** Skip the paste step and review these grades (from a MiStar scan). */
  initial?: { parsed: PastedGrades; courseId: string | null; label?: string };
  onBack?: () => void;
  onSaved?: (courseName: string) => void;
}) {
  const { state, addCourse, updateCourse, now } = useStore();
  const [text, setText] = useState("");
  const [targetCourse, setTargetCourse] = useState(NEW);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<Preview | null>(() =>
    initial ? buildPreview(initial.parsed, state.courses.find((c) => c.id === initial.courseId) ?? null) : null,
  );

  const read = () => {
    const parsed = parsePastedGrades(text, now);
    if (parsed.assignments.length === 0) {
      setError(
        "No assignments with scores or due dates were found. Copy the whole grades table, including its header row, and try again.",
      );
      return;
    }
    setError(null);
    setPreview(buildPreview(parsed, state.courses.find((c) => c.id === targetCourse) ?? null));
  };

  if (!preview) {
    return (
      <Modal
        wide
        title="Paste grades from MiStar"
        subtitle="Works with MiStar Student Connection or any portal that shows grades in a table."
        onClose={onClose}
        footer={
          <>
            <Button onClick={onClose}>Cancel</Button>
            <Button variant="primary" onClick={read} disabled={!text.trim()}>
              <ClipboardPaste className="size-4" />
              Read grades
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <ol className="list-decimal space-y-1 rounded-xl bg-line-soft/60 py-3 pr-4 pl-8 text-sm text-ink-soft">
            <li>Sign in to MiStar Student Connection and open one class&apos;s assignments or progress page.</li>
            <li>
              Select the grades table, from its header row to the last assignment (drag, or click
              in it and press Ctrl+A / Cmd+A), then copy.
            </li>
            <li>Paste it below. Include the category weights if the page shows them.</li>
          </ol>

          <div>
            <div className="mb-1 flex items-center justify-between">
              <label htmlFor="grades-text" className="text-xs font-medium text-ink-soft">
                Copied grades
              </label>
              <button
                type="button"
                className="tap text-xs font-medium text-accent-ink hover:underline"
                onClick={() => setText(SAMPLE)}
              >
                Use a sample
              </button>
            </div>
            <textarea
              id="grades-text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={9}
              placeholder="Paste the grades table here…"
              className={cx(inputClass, "h-auto resize-y py-2 font-mono text-[13px] leading-relaxed")}
            />
          </div>

          <Field label="Add to">
            <select
              value={targetCourse}
              onChange={(e) => setTargetCourse(e.target.value)}
              className={inputClass}
            >
              <option value={NEW}>A new course</option>
              {state.courses.map((c) => (
                <option key={c.id} value={c.id}>
                  Update {c.name}
                </option>
              ))}
            </select>
          </Field>

          <p className="text-xs text-ink-faint">
            Everything is read in your browser. Nothing you paste is sent anywhere.
          </p>

          {error && (
            <p role="alert" className="rounded-lg bg-bad-soft px-3 py-2 text-sm text-bad">
              {error}
            </p>
          )}
        </div>
      </Modal>
    );
  }

  const patch = (p: Partial<Preview>) => setPreview({ ...preview, ...p });
  const setRow = (id: string, p: Partial<Row>) =>
    patch({ rows: preview.rows.map((r) => (r.id === id ? { ...r, ...p } : r)) });
  const namedCategories = preview.categories.filter((c) => c.name.trim());
  const categories = toCategories(preview.categories);
  const targetNum = Number(preview.target);
  const valid =
    preview.name.trim() !== "" && categories.some((c) => c.weight > 0) &&
    Number.isFinite(targetNum) && targetNum > 0;
  const updating = preview.courseId !== null;
  const matched = preview.rows.filter((r) => r.matchId).length;

  const toAssignment = (r: Row, id: string, externalId?: string): Assignment => {
    const earned = r.earned.trim() === "" ? null : Number(r.earned);
    const pointsEarned = earned === null || !Number.isFinite(earned) ? null : Math.max(0, earned);
    return {
      id,
      categoryId: r.categoryId,
      title: r.title.trim(),
      dueDate: r.dueDate || null,
      pointsEarned,
      pointsPossible: Math.max(0.01, Number(r.possible) || 100),
      status: pointsEarned === null ? "upcoming" : "completed",
      ...(externalId ? { externalId } : {}),
    };
  };

  const done = (name: string) => (onSaved ? onSaved(name) : onClose());
  const save = () => {
    if (!valid) return;
    const ids = new Set(categories.map((c) => c.id));
    const rows = preview.rows.filter((r) => r.title.trim() && ids.has(r.categoryId));
    const draft = {
      name: preview.name.trim(),
      targetGrade: targetNum,
      difficulty: preview.difficulty,
      categories,
    };

    if (!updating) {
      addCourse({ ...draft, assignments: rows.map((r) => toAssignment(r, newId())) });
      done(draft.name);
      return;
    }

    const course = state.courses.find((c) => c.id === preview.courseId) as Course;
    const byId = new Map(rows.filter((r) => r.matchId).map((r) => [r.matchId!, r]));
    const assignments = course.assignments
      .map((a) => {
        const r = byId.get(a.id);
        if (!r) return a;
        const next = toAssignment(r, a.id, a.externalId);
        return { ...next, dueDate: next.dueDate ?? a.dueDate };
      })
      .filter((a) => ids.has(a.categoryId));
    for (const r of rows) if (!r.matchId) assignments.push(toAssignment(r, newId()));
    updateCourse(course.id, { ...draft, assignments });
    done(draft.name);
  };

  return (
    <Modal
      wide
      title={initial?.label ? `Review ${initial.label}` : "Review grades"}
      subtitle={
        updating
          ? `${matched} existing assignment${matched === 1 ? "" : "s"} will be updated and ${preview.rows.length - matched} added.`
          : "Check what was read and fix anything that looks off."
      }
      onClose={onClose}
      footer={
        <>
          <Button className="mr-auto" onClick={() => (onBack ? onBack() : setPreview(null))}>
            <ArrowLeft className="size-4" />
            Back
          </Button>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={save} disabled={!valid}>
            {updating ? "Update course" : "Create course"}
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        {(!preview.weightsFound && !updating) || preview.newCategoryNames.length > 0 || preview.skipped > 0 ? (
          <div className="flex items-start gap-2.5 rounded-lg bg-warn-soft px-3 py-2 text-sm text-warn">
            <Info className="mt-0.5 size-4 shrink-0" />
            <div className="space-y-1">
              {!preview.weightsFound && !updating && (
                <p>
                  {initial ? "The photo" : "The paste"} didn&apos;t include category weights, so they were split evenly. Set
                  them from your syllabus or the portal&apos;s grade summary.
                </p>
              )}
              {preview.newCategoryNames.length > 0 && (
                <p>
                  New categories: {preview.newCategoryNames.join(", ")}.{" "}
                  {preview.weightsFound ? "Check their weights." : "Give them a weight below or move their assignments to another category."}
                </p>
              )}
              {preview.skipped > 0 && (
                <p>
                  {preview.skipped} line{preview.skipped === 1 ? "" : "s"} couldn&apos;t be read and
                  {preview.skipped === 1 ? " was" : " were"} left out.
                </p>
              )}
            </div>
          </div>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_7rem_13rem]">
          <Field label="Course name">
            <Input value={preview.name} onChange={(e) => patch({ name: e.target.value })} />
          </Field>
          <Field label="Target grade %">
            <Input
              value={preview.target}
              onChange={(e) => patch({ target: e.target.value })}
              type="number" min={1} max={110} step="any"
            />
          </Field>
          <Field label="Difficulty (1 to 5)">
            <DifficultyPicker value={preview.difficulty} onChange={(n) => patch({ difficulty: n })} />
          </Field>
        </div>

        <div>
          <div className="mb-2 text-sm font-medium">Grading categories</div>
          <CategoryEditor rows={preview.categories} onChange={(rows) => patch({ categories: rows })} />
        </div>

        <div>
          <div className="mb-2 text-sm font-medium">Assignments · {preview.rows.length}</div>
          <div className="-mx-1 overflow-x-auto px-1">
            <table className="w-full min-w-[40rem] border-separate border-spacing-y-1.5 text-sm">
              <thead>
                <tr className="text-left text-xs font-medium text-ink-soft">
                  <th className="font-medium">Title</th>
                  <th className="pl-2 font-medium">Category</th>
                  <th className="pl-2 font-medium">Due date</th>
                  <th className="pl-2 font-medium">Earned</th>
                  <th className="pl-2 font-medium">Possible</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {preview.rows.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <div className="flex items-center gap-1.5">
                        <Input value={r.title} onChange={(e) => setRow(r.id, { title: e.target.value })} aria-label="Title" />
                        {r.matchId && (
                          <span className="shrink-0 rounded bg-accent-soft px-1.5 py-0.5 text-[11px] font-medium text-accent-ink">
                            update
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="w-36 pl-2">
                      <select
                        value={r.categoryId}
                        onChange={(e) => setRow(r.id, { categoryId: e.target.value })}
                        className={inputClass}
                        aria-label="Category"
                      >
                        {namedCategories.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="w-40 pl-2">
                      <Input type="date" value={r.dueDate} onChange={(e) => setRow(r.id, { dueDate: e.target.value })} aria-label="Due date" />
                    </td>
                    <td className="w-20 pl-2">
                      <Input
                        type="number" min={0} step="any" value={r.earned} placeholder="—"
                        onChange={(e) => setRow(r.id, { earned: e.target.value })}
                        aria-label="Points earned"
                      />
                    </td>
                    <td className="w-20 pl-2">
                      <Input
                        type="number" min={0.01} step="any" value={r.possible}
                        onChange={(e) => setRow(r.id, { possible: e.target.value })}
                        aria-label="Points possible"
                      />
                    </td>
                    <td className="w-8 pl-1">
                      <IconButton
                        label="Remove assignment"
                        onClick={() => patch({ rows: preview.rows.filter((x) => x.id !== r.id) })}
                      >
                        <Trash2 className="size-4" />
                      </IconButton>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-1 text-xs text-ink-faint">Leave Earned empty for work that isn&apos;t graded yet.</p>
          <Button
            size="sm"
            className="mt-2"
            disabled={namedCategories.length === 0}
            onClick={() =>
              patch({
                rows: [
                  ...preview.rows,
                  { id: newId(), title: "", categoryId: namedCategories[0].id, dueDate: "", earned: "", possible: "100" },
                ],
              })
            }
          >
            <Plus className="size-3.5" />
            Add assignment
          </Button>
          {namedCategories.length === 0 && (
            <p className="mt-1 text-xs text-ink-faint">Name a grade category above first.</p>
          )}
        </div>
      </div>
    </Modal>
  );
}
