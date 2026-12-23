"use client";

import { AlertTriangle, Check, Plus, Trash2 } from "lucide-react";
import { useState, type CSSProperties } from "react";
import { percentToGpa } from "@/lib/gradeEngine";
import {
  LEVELS, checkMinimum, cumulativeGpa, currentClasses, gpaOf, termFromCourses,
  DEFAULT_ADVANCED_BOOST, DEFAULT_HONORS_BOOST, type GpaPair,
} from "@/lib/school";
import { newId, useStore } from "@/lib/store";
import type { CourseLevel, PastTerm } from "@/lib/types";
import { offerUndo } from "./UndoNote";
import { AnimatedNumber, Button, Field, IconButton, Modal, cx, inputClass } from "./ui";

/** Weighted and unweighted GPA, levels per class, past terms, a what-if, and a GPA minimum to protect. */
export function GpaModal({ onClose }: { onClose: () => void }) {
  const store = useStore();
  const { state } = store;
  const settings = state.settings ?? {};
  const terms = state.terms ?? [];
  const [tab, setTab] = useState<"now" | "whatif" | "terms">("now");

  const current = currentClasses(state.courses);
  const term = gpaOf(current, settings);
  const total = terms.length ? cumulativeGpa(terms, current, settings) : null;
  const check = checkMinimum(total ?? term, settings);

  return (
    <Modal title="GPA" subtitle="Unweighted and weighted, this term and overall." onClose={onClose} wide>
      <div className="grid grid-cols-2 gap-3">
        <GpaTile label="Unweighted" value={term?.unweighted ?? null} note="4.0 scale" />
        <GpaTile label="Weighted" value={term?.weighted ?? null} note="Honors, AP, IB, DE boosts" />
        {total && (
          <>
            <GpaTile label="Cumulative" value={total.unweighted} note={`${terms.length} past ${terms.length === 1 ? "term" : "terms"} + now`} />
            <GpaTile label="Cumulative weighted" value={total.weighted} note={`${total.count} classes`} />
          </>
        )}
      </div>

      {check && (
        <p className={cx(
          "mt-3 flex items-start gap-2 rounded-2xl px-4 py-3 text-sm",
          check.state === "safe" ? "bg-ok-soft text-ink" : check.state === "close" ? "bg-warn-soft text-ink" : "bg-bad-soft text-ink",
        )} role={check.state === "safe" ? undefined : "alert"}>
          {check.state === "safe" ? <Check className="mt-0.5 size-4 shrink-0 text-ok" /> : <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warn" />}
          <span>
            {check.state === "safe" && <>You&apos;re {check.margin.toFixed(2)} above your {check.minimum.toFixed(2)} minimum.</>}
            {check.state === "close" && <>Close to your {check.minimum.toFixed(2)} minimum: only {check.margin.toFixed(2)} above it. Worth protecting this term.</>}
            {check.state === "below" && <>Below your {check.minimum.toFixed(2)} minimum by {(-check.margin).toFixed(2)}. Try the what-if to see what gets you back.</>}
          </span>
        </p>
      )}

      <div className="seg relative my-5 flex rounded-full p-1" role="tablist" aria-label="GPA sections"
        style={{ "--i": ["now", "whatif", "terms"].indexOf(tab), "--n": 3 } as CSSProperties}>
        <span aria-hidden className="seg-pill" />
        {([["now", "Classes"], ["whatif", "What if"], ["terms", "Past terms"]] as const).map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)}
            className={cx("relative z-10 h-9 flex-1 rounded-full text-sm font-medium transition-colors", tab === id ? "text-ink" : "text-ink-faint hover:text-ink")}>
            {label}
          </button>
        ))}
      </div>

      {tab === "now" && <Classes />}
      {tab === "whatif" && <WhatIf terms={terms} />}
      {tab === "terms" && <Terms terms={terms} />}
    </Modal>
  );
}

function GpaTile({ label, value, note }: { label: string; value: number | null; note: string }) {
  return (
    <div className="surface px-4 py-3.5">
      <div className="text-[13px] text-ink-soft">{label}</div>
      <AnimatedNumber value={value} decimals={2} className="mt-1 block poster text-[38px] leading-none" />
      <div className="mt-1 text-xs text-ink-faint">{note}</div>
    </div>
  );
}

function LevelSelect({ value, onChange, label }: { value: CourseLevel | undefined; onChange: (l: CourseLevel) => void; label: string }) {
  return (
    <select aria-label={label} value={value ?? "regular"} onChange={(e) => onChange(e.target.value as CourseLevel)} className={cx(inputClass, "w-auto shrink-0")}>
      {LEVELS.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
    </select>
  );
}

function Classes() {
  const store = useStore();
  const { state } = store;
  const settings = state.settings ?? {};
  const grades = new Map(currentClasses(state.courses).map((c) => [c.id, c.percent]));
  const setLevel = (id: string, level: CourseLevel) => {
    const course = state.courses.find((c) => c.id === id);
    if (!course) return;
    store.updateCourse(id, { ...course, level: level === "regular" ? undefined : level });
  };
  return (
    <div className="space-y-5">
      <ul className="divide-y divide-line-soft">
        {state.courses.map((c) => {
          const pct = grades.get(c.id);
          return (
            <li key={c.id} className="flex items-center gap-3 py-2.5">
              <span className="min-w-0 flex-1">
                <span className="whole block font-medium leading-snug">{c.name}</span>
                <span className="text-xs text-ink-faint">
                  {pct === undefined ? "No grade yet" : `${pct.toFixed(1)}% · ${percentToGpa(pct).letter} · ${percentToGpa(pct).points.toFixed(1)} points`}
                </span>
              </span>
              <LevelSelect label={`Level of ${c.name}`} value={c.level} onChange={(l) => setLevel(c.id, l)} />
            </li>
          );
        })}
      </ul>

      <details className="rounded-2xl bg-line-soft/50 px-4 py-3">
        <summary className="-my-3 cursor-pointer py-3 text-sm font-medium">Your school&apos;s rules</summary>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <Field label="Honors adds" hint="Most schools: 0.5">
            <input type="number" step={0.1} min={0} max={2} className={inputClass}
              value={settings.honorsBoost ?? DEFAULT_HONORS_BOOST}
              onChange={(e) => store.setSettings({ honorsBoost: clampBoost(e.target.value) })} />
          </Field>
          <Field label="AP, IB, DE add" hint="Most schools: 1.0">
            <input type="number" step={0.1} min={0} max={2} className={inputClass}
              value={settings.advancedBoost ?? DEFAULT_ADVANCED_BOOST}
              onChange={(e) => store.setSettings({ advancedBoost: clampBoost(e.target.value) })} />
          </Field>
          <Field label="GPA to stay above" hint="A scholarship or program minimum. Leave empty for none.">
            <input type="number" step={0.01} min={0} max={5} className={inputClass} placeholder="e.g. 3.0"
              value={settings.gpaMinimum ?? ""}
              onChange={(e) => {
                const v = Number(e.target.value);
                store.setSettings({ gpaMinimum: e.target.value && v > 0 && v <= 5 ? v : undefined });
              }} />
          </Field>
          <Field label="It counts">
            <select className={inputClass} value={settings.gpaMinimumWeighted ? "w" : "u"}
              onChange={(e) => store.setSettings({ gpaMinimumWeighted: e.target.value === "w" })}>
              <option value="u">Unweighted GPA</option>
              <option value="w">Weighted GPA</option>
            </select>
          </Field>
        </div>
      </details>
    </div>
  );
}

const clampBoost = (raw: string) => {
  const v = Number(raw);
  return Number.isFinite(v) ? Math.max(0, Math.min(2, v)) : undefined;
};

function WhatIf({ terms }: { terms: PastTerm[] }) {
  const { state } = useStore();
  const settings = state.settings ?? {};
  const base = currentClasses(state.courses);
  const [overrides, setOverrides] = useState<Record<string, number>>({});
  const projected = currentClasses(state.courses, overrides);
  const term = gpaOf(projected, settings);
  const total = terms.length ? cumulativeGpa(terms, projected, settings) : null;
  const check = checkMinimum(total ?? term, settings);

  if (!base.length) return <p className="text-ink-soft">Log a grade in a class first.</p>;
  return (
    <div className="space-y-4">
      <p className="text-sm text-ink-soft">Drag where each class ends the term. Nothing here changes your real grades.</p>
      <ul className="space-y-3">
        {base.map((c) => {
          const v = Math.round(overrides[c.id] ?? c.percent);
          return (
            <li key={c.id}>
              <label className="block">
                <span className="flex items-baseline justify-between gap-3 text-sm">
                  <span className="whole min-w-0 font-medium leading-snug">{c.name}</span>
                  <span className="shrink-0 tabular-nums text-ink-soft">
                    <AnimatedNumber value={v} decimals={0} suffix="%" /> {percentToGpa(v).letter}
                  </span>
                </span>
                <input type="range" min={50} max={100} value={v} className="budget mt-2 w-full"
                  style={{ "--p": (v - 50) / 50 } as CSSProperties}
                  onChange={(e) => setOverrides({ ...overrides, [c.id]: Number(e.target.value) })}
                  aria-valuetext={`${c.name} ends at ${v} percent`} />
              </label>
            </li>
          );
        })}
      </ul>
      <div className="grid grid-cols-2 gap-3">
        <Projected label="This term" gpa={term} />
        {total && <Projected label="Cumulative" gpa={total} />}
      </div>
      {check && (
        <p className="text-sm text-ink-soft">
          {check.state === "below" ? `That would put you under your ${check.minimum.toFixed(2)} minimum.` : `That keeps you above your ${check.minimum.toFixed(2)} minimum.`}
        </p>
      )}
      {Object.keys(overrides).length > 0 && (
        <Button variant="ghost" onClick={() => setOverrides({})}>Back to real grades</Button>
      )}
    </div>
  );
}

function Projected({ label, gpa }: { label: string; gpa: GpaPair | null }) {
  return (
    <div className="rounded-2xl bg-accent-soft/50 px-4 py-3">
      <div className="text-[13px] text-ink-soft">{label}</div>
      <div className="mt-1 flex items-baseline gap-2">
        <AnimatedNumber value={gpa?.unweighted ?? null} decimals={2} className="text-[26px] font-semibold tracking-[-0.03em]" />
        <span className="text-sm text-ink-soft">
          <AnimatedNumber value={gpa?.weighted ?? null} decimals={2} /> weighted
        </span>
      </div>
    </div>
  );
}

function Terms({ terms }: { terms: PastTerm[] }) {
  const store = useStore();
  const settings = store.state.settings ?? {};
  const [name, setName] = useState("");
  const [adding, setAdding] = useState<PastTerm | null>(null);
  const hasGrades = currentClasses(store.state.courses).length > 0;

  return (
    <div className="space-y-4">
      {terms.length === 0 && (
        <p className="text-sm text-ink-soft">
          Add finished semesters to see your cumulative GPA. Save this term when it ends, or type in an old report card.
        </p>
      )}
      <ul className="space-y-2">
        {terms.map((t) => {
          const g = gpaOf(t.classes, settings);
          return (
            <li key={t.id} className="flex items-center gap-3 rounded-2xl bg-line-soft/50 px-4 py-3">
              <span className="min-w-0 flex-1">
                <span className="block font-medium">{t.name}</span>
                <span className="text-xs text-ink-faint">
                  {t.classes.length} {t.classes.length === 1 ? "class" : "classes"}
                  {g && ` · ${g.unweighted.toFixed(2)} unweighted · ${g.weighted.toFixed(2)} weighted`}
                </span>
              </span>
              <Button variant="ghost" size="sm" onClick={() => setAdding(t)}>Edit</Button>
              <IconButton label={`Delete ${t.name}`} onClick={() => offerUndo(`Deleted ${t.name}`, store.deleteTerm(t.id))}><Trash2 className="size-4" /></IconButton>
            </li>
          );
        })}
      </ul>

      {adding ? (
        <TermEditor term={adding} onDone={(t) => { if (t) store.saveTerm(t); setAdding(null); }} />
      ) : (
        <div className="space-y-3">
          {hasGrades && (
            <div className="flex gap-2">
              <input className={inputClass} placeholder="Name, e.g. Fall 2026" value={name} onChange={(e) => setName(e.target.value)} aria-label="Term name" />
              <Button onClick={() => { store.saveTerm(termFromCourses(name || "This term", store.state.courses, newId())); setName(""); }}>
                Save this term
              </Button>
            </div>
          )}
          <Button variant="ghost" onClick={() => setAdding({ id: newId(), name: "", classes: [{ name: "", percent: 90 }] })}>
            <Plus className="size-4" /> Type in an old term
          </Button>
        </div>
      )}
    </div>
  );
}

function TermEditor({ term, onDone }: { term: PastTerm; onDone: (t: PastTerm | null) => void }) {
  const [t, setT] = useState(term);
  const setClass = (i: number, patch: Partial<PastTerm["classes"][number]>) =>
    setT({ ...t, classes: t.classes.map((c, j) => (j === i ? { ...c, ...patch } : c)) });
  const valid = t.classes.filter((c) => c.name.trim() && Number.isFinite(c.percent));
  return (
    <div className="space-y-3 rounded-2xl border border-line p-4">
      <Field label="Term">
        <input className={inputClass} placeholder="e.g. Spring 2026" value={t.name} onChange={(e) => setT({ ...t, name: e.target.value })} />
      </Field>
      {t.classes.map((c, i) => (
        <div key={i} className="flex flex-wrap items-center gap-2">
          <input className={cx(inputClass, "flex-1 basis-40")} placeholder="Class" aria-label={`Class ${i + 1} name`} value={c.name}
            onChange={(e) => setClass(i, { name: e.target.value })} />
          <input type="number" min={0} max={120} className={cx(inputClass, "w-20")} aria-label={`Class ${i + 1} final percent`} value={c.percent}
            onChange={(e) => setClass(i, { percent: Number(e.target.value) })} />
          <LevelSelect label={`Class ${i + 1} level`} value={c.level} onChange={(l) => setClass(i, { level: l === "regular" ? undefined : l })} />
          <IconButton label={`Remove class ${i + 1}`} onClick={() => setT({ ...t, classes: t.classes.filter((_, j) => j !== i) })}>
            <Trash2 className="size-4" />
          </IconButton>
        </div>
      ))}
      <div className="flex flex-wrap gap-2">
        <Button variant="ghost" onClick={() => setT({ ...t, classes: [...t.classes, { name: "", percent: 90 }] })}><Plus className="size-4" /> Class</Button>
        <span className="flex-1" />
        <Button variant="ghost" onClick={() => onDone(null)}>Cancel</Button>
        <Button variant="primary" disabled={!valid.length} onClick={() => onDone({ ...t, name: t.name.trim() || "Past term", classes: valid })}>Save term</Button>
      </div>
    </div>
  );
}
