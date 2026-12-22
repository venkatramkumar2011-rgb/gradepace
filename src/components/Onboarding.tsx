"use client";

import { prefs } from "@/lib/prefs";
import { ArrowRight, FlaskConical, X } from "lucide-react";
import { useState } from "react";
import { newId, useStore } from "@/lib/store";
import { settingsOf } from "@/lib/types";
import { Button, Field, cx, inputClass } from "./ui";

/** Common ways teachers weight a class; tweak any of them later. */
const PRESETS: { id: string; label: string; categories: [string, number][] }[] = [
  { id: "tests", label: "Tests, quizzes, homework", categories: [["Tests", 50], ["Quizzes", 25], ["Homework", 25]] },
  { id: "major", label: "Major and minor grades", categories: [["Major grades", 60], ["Minor grades", 40]] },
  { id: "even", label: "Everything counts the same", categories: [["Assignments", 100]] },
];

/** First class in a few taps: a name, how it's weighted, a goal. */
export function QuickStartClass({ onAdded }: { onAdded: (courseId: string) => void }) {
  const { addCourse } = useStore();
  const [name, setName] = useState("");
  const [preset, setPreset] = useState(PRESETS[0].id);
  const [target, setTarget] = useState(prefs().defaultTarget ?? 90);
  const add = () => {
    const p = PRESETS.find((x) => x.id === preset)!;
    const id = addCourse({
      name: name.trim(),
      targetGrade: target,
      difficulty: 3,
      categories: p.categories.map(([n, weight]) => ({ id: newId(), name: n, weight, dropLowest: 0 })),
      assignments: [],
    });
    onAdded(id);
  };
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (name.trim()) add();
      }}
      className="surface mt-7 max-w-2xl space-y-4 p-5"
      aria-labelledby="quick-start"
    >
      <h3 id="quick-start" className="text-[17px] font-semibold">Quick start</h3>
      <Field label="Class name">
        <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} placeholder="AP Biology" autoComplete="off" />
      </Field>
      <fieldset>
        <legend className="mb-1.5 text-xs font-medium text-ink-soft">How it&apos;s graded</legend>
        <div className="grid gap-2 sm:grid-cols-3">
          {PRESETS.map((p) => (
            <label key={p.id} className={cx("press cursor-pointer rounded-xl border px-3 py-2.5 text-sm", preset === p.id ? "border-accent bg-accent-soft/60" : "border-line hover:bg-line-soft/60")}>
              <input type="radio" name="preset" className="sr-only" checked={preset === p.id} onChange={() => setPreset(p.id)} />
              <span className="block font-medium">{p.label}</span>
              <span className="block text-xs text-ink-soft">{p.categories.map(([n, w]) => `${n} ${w}%`).join(", ")}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <Field label="Goal">
          <select className={cx(inputClass, "w-32")} value={target} onChange={(e) => setTarget(Number(e.target.value))}>
            {[97, 93, 90, 87, 85, 80, 75, 70].map((g) => <option key={g} value={g}>{g}%</option>)}
          </select>
        </Field>
        <Button type="submit" variant="primary" disabled={!name.trim()}>
          Add class <ArrowRight className="size-4" />
        </Button>
      </div>
      <p className="text-xs text-ink-faint">You can rename categories and change weights anytime.</p>
    </form>
  );
}

/** While the sample classes are showing: say so plainly, and offer a clean start. */
export function DemoBanner() {
  const store = useStore();
  const { state } = store;
  const [hidden, setHidden] = useState(false);
  const isDemo = (id: string) => id.startsWith("seed-");
  if (hidden || settingsOf(state).hideTips || !state.courses.some((c) => isDemo(c.id))) return null;
  const clear = () => {
    const keep = new Set(state.courses.filter((c) => !isDemo(c.id)).map((c) => c.id));
    store.restore({
      ...state,
      courses: state.courses.filter((c) => keep.has(c.id)),
      sessions: state.sessions?.filter((s) => keep.has(s.courseId)),
      studyBlocks: state.studyBlocks?.filter((b) => keep.has(b.courseId)),
      events: state.events?.filter((e) => !e.courseId || keep.has(e.courseId)),
      timer: state.timer && keep.has(state.timer.courseId) ? state.timer : undefined,
    });
  };
  return (
    <div role="note" className="relative z-10 mb-3 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl bg-card px-4 py-3 shadow-[var(--shadow-pop)]">
      <FlaskConical className="size-5 shrink-0 text-accent-ink" aria-hidden />
      <p className="min-w-0 flex-1 text-sm">
        <span className="font-semibold">These are sample classes.</span>{" "}
        <span className="text-ink-soft">Look around, then start fresh with your own.</span>
      </p>
      {/* On phones the button drops to its own row, so the note keeps its width. */}
        <Button size="sm" variant="primary" className="order-last w-full sm:order-none sm:w-auto" onClick={clear}>Use my own classes</Button>
        <button type="button" aria-label="Hide this note" onClick={() => setHidden(true)}
          className="press -mr-1.5 flex size-9 items-center justify-center rounded-full text-ink-soft hover:bg-line-soft hover:text-ink">
          <X className="size-4" />
        </button>
    </div>
  );
}
