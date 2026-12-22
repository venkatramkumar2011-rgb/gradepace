"use client";

import { prefs } from "@/lib/prefs";
import { ArrowRight, X } from "lucide-react";
import { useState } from "react";
import { SAMPLE, withoutSample } from "@/lib/seed";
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
  if (hidden || settingsOf(state).hideTips || !state.courses.some((c) => c.id.startsWith(SAMPLE))) return null;
  const clear = () => store.restore(withoutSample(state));
  return (
    <p role="note" className="rise relative z-10 mt-4 flex items-center gap-1 text-[15px] text-ink-soft">
      <span>
        These are samples.{" "}
        <button type="button" onClick={clear} className="press tap font-semibold text-accent-ink">Start with your own</button>
      </span>
      <button type="button" aria-label="Hide this note" onClick={() => setHidden(true)}
        className="press -my-2 grid size-10 place-items-center rounded-full text-ink-faint hover:text-ink">
        <X className="size-4" />
      </button>
    </p>
  );
}
