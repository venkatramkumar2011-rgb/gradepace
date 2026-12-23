"use client";

import { prefs } from "@/lib/prefs";
import { ArrowLeft, FileText, Info, Loader2, Plus, Sparkles, Trash2, Upload, X } from "lucide-react";
import { useRef, useState } from "react";
import { newId, useStore } from "@/lib/store";
import type { ParseSyllabusResponse } from "@/lib/types";
import {
  CategoryEditor, DifficultyPicker, toCategories, type CategoryRow,
} from "./CourseFormModal";
import { Button, Field, IconButton, Input, Modal, cx, inputClass } from "./ui";

const SAMPLE = `BIOL 210: Cell Biology — Spring Syllabus

Grading
Exams: 45%
Lab Reports: 25%
Quizzes: 15% (lowest quiz dropped)
Final Project: 15%

Schedule
Quiz 1 — Feb 6
Lab Report 1 due Feb 13 (50 points)
Midterm Exam 1 — Feb 27
Quiz 2 — Mar 13
Lab Report 2 due Mar 20 (50 points)
Midterm Exam 2 — Apr 3
Quiz 3 — Apr 17
Final Project presentation — May 1
`;

interface AssignmentRow {
  id: string;
  title: string;
  categoryId: string;
  dueDate: string;
  pointsPossible: string;
}

interface Preview {
  source: ParseSyllabusResponse["source"];
  notice?: string;
  name: string;
  target: string;
  difficulty: number;
  categories: CategoryRow[];
  assignments: AssignmentRow[];
}

export function ImportSyllabusModal({ onClose }: { onClose: () => void }) {
  const { addCourse } = useStore();
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [dragging, setDragging] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const pickFile = (f: File | undefined | null) => {
    if (!f) return;
    if (!/\.(txt|md|pdf)$/i.test(f.name) && !/^(text\/|application\/pdf)/.test(f.type)) {
      setError("Upload a .txt or .pdf file.");
      return;
    }
    setError(null);
    setFile(f);
  };

  const parse = async () => {
    setLoading(true);
    setError(null);
    try {
      const form = new FormData();
      if (text.trim()) form.set("text", text);
      if (file) form.set("file", file);
      const res = await fetch("/api/parse-syllabus", { method: "POST", body: form });
      const data = (await res.json()) as ParseSyllabusResponse & { error?: string };
      if (!res.ok) throw new Error(data.error ?? "The syllabus could not be parsed.");
      const categories: CategoryRow[] = data.syllabus.categories.map((c) => ({
        id: newId(), name: c.name, weight: String(c.weight), dropLowest: String(c.dropLowest),
      }));
      setPreview({
        source: data.source,
        notice: data.notice,
        name: data.syllabus.courseName,
        target: String(prefs().defaultTarget ?? 90),
        difficulty: 3,
        categories,
        assignments: data.syllabus.assignments.map((a) => ({
          id: newId(),
          title: a.title,
          categoryId:
            categories.find((c) => c.name === a.categoryName)?.id ?? categories[0]?.id ?? "",
          dueDate: a.dueDate ?? "",
          pointsPossible: String(a.pointsPossible),
        })),
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong. Try again.");
    } finally {
      setLoading(false);
    }
  };

  if (!preview) {
    return (
      <Modal
        wide
        title="Import syllabus"
        subtitle="Paste the text or upload a file. You'll review everything before it's saved."
        onClose={onClose}
        footer={
          <>
            <Button onClick={onClose}>Cancel</Button>
            <Button variant="primary" onClick={parse} disabled={loading || (!text.trim() && !file)}>
              {loading ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
              {loading ? "Reading syllabus…" : "Parse syllabus"}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div>
            <div className="mb-1 flex items-center justify-between">
              <label htmlFor="syllabus-text" className="text-xs font-medium text-ink-soft">
                Syllabus text
              </label>
              <button
                type="button"
                className="tap text-xs font-medium text-accent-ink hover:underline"
                onClick={() => setText(SAMPLE)}
              >
                Use a sample syllabus
              </button>
            </div>
            <textarea
              id="syllabus-text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={9}
              placeholder="Paste the grading breakdown and schedule here…"
              className={cx(inputClass, "h-auto resize-y py-2 font-mono text-[13px] leading-relaxed")}
            />
          </div>

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              pickFile(e.dataTransfer.files[0]);
            }}
            className={cx(
              "flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed px-4 py-3 transition-colors",
              dragging ? "border-accent bg-accent-soft" : "border-line bg-line-soft/50",
            )}
          >
            {file ? (
              <div className="flex min-w-0 items-center gap-2 text-sm">
                <FileText className="size-4 shrink-0 text-accent-ink" />
                <span className="whole min-w-0 font-medium">{file.name}</span>
                <span className="shrink-0 text-ink-faint">{Math.max(1, Math.round(file.size / 1024))} KB</span>
                <IconButton label="Remove file" onClick={() => setFile(null)}>
                  <X className="size-4" />
                </IconButton>
              </div>
            ) : (
              <span className="text-sm text-ink-soft">Or drop a .txt or .pdf file here</span>
            )}
            <Button size="sm" onClick={() => fileInput.current?.click()}>
              <Upload className="size-3.5" />
              {file ? "Replace file" : "Choose file"}
            </Button>
            <input
              ref={fileInput}
              type="file"
              accept=".txt,.md,.pdf,text/plain,application/pdf"
              className="hidden"
              onChange={(e) => {
                pickFile(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </div>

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
  const setRow = (id: string, p: Partial<AssignmentRow>) =>
    patch({ assignments: preview.assignments.map((a) => (a.id === id ? { ...a, ...p } : a)) });
  const namedCategories = preview.categories.filter((c) => c.name.trim());
  const categories = toCategories(preview.categories);
  const targetNum = Number(preview.target);
  const valid =
    preview.name.trim() !== "" && categories.some((c) => c.weight > 0) &&
    Number.isFinite(targetNum) && targetNum > 0;

  const create = () => {
    if (!valid) return;
    const ids = new Set(categories.map((c) => c.id));
    addCourse({
      name: preview.name.trim(),
      targetGrade: targetNum,
      difficulty: preview.difficulty,
      categories,
      assignments: preview.assignments
        .filter((a) => a.title.trim() && ids.has(a.categoryId))
        .map((a) => ({
          id: newId(),
          categoryId: a.categoryId,
          title: a.title.trim(),
          dueDate: a.dueDate || null,
          pointsEarned: null,
          pointsPossible: Math.max(1, Number(a.pointsPossible) || 100),
          status: "upcoming" as const,
        })),
    });
    onClose();
  };

  return (
    <Modal
      wide
      title="Review import"
      subtitle="Check what was extracted and fix anything that looks off."
      onClose={onClose}
      footer={
        <>
          <Button className="mr-auto" onClick={() => setPreview(null)}>
            <ArrowLeft className="size-4" />
            Back
          </Button>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={create} disabled={!valid}>
            Create course
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        <div
          className={cx(
            "flex items-start gap-2.5 rounded-lg px-3 py-2 text-sm",
            preview.source === "ai" ? "bg-accent-soft text-accent-ink" : "bg-warn-soft text-warn",
          )}
        >
          {preview.source === "ai" ? (
            <Sparkles className="mt-0.5 size-4 shrink-0" />
          ) : (
            <Info className="mt-0.5 size-4 shrink-0" />
          )}
          <span>
            {preview.source === "ai"
              ? "Extracted with Claude. Nothing is saved until you create the course."
              : (preview.notice ?? "Parsed with the built-in pattern parser.")}
          </span>
        </div>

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
          <div className="mb-2 text-sm font-medium">
            Upcoming assignments · {preview.assignments.length}
          </div>
          {preview.assignments.length === 0 ? (
            <p className="text-sm text-ink-faint">
              No dated assignments were found. You can add them here or later from the course card.
            </p>
          ) : (
            <div className="-mx-1 overflow-x-auto px-1">
              <table className="w-full min-w-[34rem] border-separate border-spacing-y-1.5 text-sm">
                <thead>
                  <tr className="text-left text-xs font-medium text-ink-soft">
                    <th className="font-medium">Title</th>
                    <th className="pl-2 font-medium">Category</th>
                    <th className="pl-2 font-medium">Due date</th>
                    <th className="pl-2 font-medium">Points</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {preview.assignments.map((a) => (
                    <tr key={a.id}>
                      <td>
                        <Input value={a.title} onChange={(e) => setRow(a.id, { title: e.target.value })} aria-label="Title" />
                      </td>
                      <td className="w-40 pl-2">
                        <select
                          value={a.categoryId}
                          onChange={(e) => setRow(a.id, { categoryId: e.target.value })}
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
                        <Input type="date" value={a.dueDate} onChange={(e) => setRow(a.id, { dueDate: e.target.value })} aria-label="Due date" />
                      </td>
                      <td className="w-20 pl-2">
                        <Input
                          type="number" min={1} step="any" value={a.pointsPossible}
                          onChange={(e) => setRow(a.id, { pointsPossible: e.target.value })}
                          aria-label="Points possible"
                        />
                      </td>
                      <td className="w-8 pl-1">
                        <IconButton
                          label="Remove assignment"
                          onClick={() => patch({ assignments: preview.assignments.filter((x) => x.id !== a.id) })}
                        >
                          <Trash2 className="size-4" />
                        </IconButton>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <Button
            size="sm"
            className="mt-2"
            disabled={namedCategories.length === 0}
            onClick={() =>
              patch({
                assignments: [
                  ...preview.assignments,
                  { id: newId(), title: "", categoryId: namedCategories[0].id, dueDate: "", pointsPossible: "100" },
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
