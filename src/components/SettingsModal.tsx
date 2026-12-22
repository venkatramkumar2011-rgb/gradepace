"use client";

import {
  ArrowDown, ArrowUp, BellRing, CalendarDays, ChevronDown, Download, GraduationCap, Link2, Lock, Palette, PenLine, School,
  ShieldCheck, Sparkles, X,
} from "lucide-react";
import { useState, type CSSProperties, type ReactNode } from "react";
import { addDays, dateKey, formatTime, parseKey } from "@/lib/calendar";
import { DISTRACTIONS, STRICTNESS, parseFocusState } from "@/lib/focus";
import { DEFAULT_CUTOFFS, HOME_CARDS, SCALE_PRESETS, cleanCutoffs, homeCards, letterAndPoints, schoolDaysOf } from "@/lib/prefs";
import { dayType, newSchoolYear } from "@/lib/school";
import { setSoundsEnabled, useSoundsEnabled } from "@/lib/sounds";
import { newId, useStore } from "@/lib/store";
import { settingsOf, type Settings } from "@/lib/types";
import { DEFAULT_NEW_CATEGORIES } from "./CourseFormModal";
import { FOCUS_KEY } from "./ScheduledFocus";
import { ThemeSlider } from "./ThemeSlider";
import { Button, Collapse, Field, Modal, cx, inputClass } from "./ui";

function Choice({
  checked, onSelect, icon, title, children,
}: {
  checked: boolean;
  onSelect: () => void;
  icon: ReactNode;
  title: string;
  children: ReactNode;
}) {
  return (
    <label
      className={cx(
        "press flex cursor-pointer gap-3 rounded-xl border p-3.5 transition-colors",
        checked ? "border-accent bg-accent-soft/60" : "border-line hover:bg-line-soft/60",
      )}
    >
      <input type="radio" name="grade-entry" className="sr-only" checked={checked} onChange={onSelect} />
      <span
        className={cx(
          "mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full",
          checked ? "bg-accent text-on-accent" : "bg-line-soft text-ink-soft",
        )}
      >
        {icon}
      </span>
      <span className="min-w-0">
        <span className="block font-medium">{title}</span>
        <span className="mt-0.5 block text-sm text-ink-soft">{children}</span>
      </span>
    </label>
  );
}

export function SettingsModal({ onClose, onAlerts, onBackup }: { onClose: () => void; onAlerts: () => void; onBackup: () => void }) {
  const store = useStore();
  const { state, setSettings } = store;
  const s = settingsOf(state);
  const set = (patch: Partial<Settings>) => setSettings(patch);
  const [open, setOpen] = useState<string | null>(null);
  const group = (id: string) => ({ open: open === id, onToggle: () => setOpen(open === id ? null : id) });
  const cut = cleanCutoffs(s.letterCutoffs);

  return (
    <Modal title="Settings" onClose={onClose} footer={<Button variant="primary" onClick={onClose}>Done</Button>}>
      <div className="space-y-6">
        <div className="space-y-2">
          <p className="text-[13px] font-medium text-ink-soft">Appearance</p>
          <ThemeSlider />
        </div>

        <fieldset className="space-y-2">
          <legend className="mb-2 text-[13px] font-medium text-ink-soft">How your grades get in</legend>
          <Choice
            checked={s.gradeEntry === "own"}
            onSelect={() => set({ gradeEntry: "own" })}
            icon={<PenLine className="size-4" />}
            title="Add and customize my own"
          >
            Type grades in, paste them, or scan MiStar with your camera. Edit categories, weights and
            assignments however you like.
          </Choice>
          <Choice
            checked={s.gradeEntry === "canvas"}
            onSelect={() => set({ gradeEntry: "canvas" })}
            icon={<Link2 className="size-4" />}
            title="Just use Canvas"
          >
            Grades come straight from Canvas and update on their own. Logging and editing grades is
            hidden for Canvas classes so nothing drifts out of sync.
          </Choice>
        </fieldset>

        <div className="-mx-1 divide-y divide-line-soft border-y border-line-soft">
          <Group {...group("grades")} icon={<GraduationCap className="size-4" />} title="Grades"
            summary={`A at ${cut.A}%, GPA out of ${s.gpaScale ?? 4}${s.rounding && s.rounding !== "none" ? ", rounded" : ""}`}>
            <GradeSettings s={s} set={set} />
          </Group>
          <Group {...group("year")} icon={<School className="size-4" />} title="School year"
            summary={s.termEnd ? `Term ends ${shortDate(s.termEnd)}` : "Term dates, school hours, A/B days"}>
            <SchoolYear s={s} set={set} />
            <SchoolSchedule s={s} set={set} />
          </Group>
          <Group {...group("planner")} icon={<Sparkles className="size-4" />} title="Study planner"
            summary={`${state.weeklyStudyBudget} hours a week, from ${formatTime(s.earliestStudy ?? "16:00")}`}>
            <PlannerSettings s={s} set={set} budget={state.weeklyStudyBudget} setBudget={store.setBudget} />
          </Group>
          <Group {...group("reminders")} icon={<BellRing className="size-4" />} title="Reminders and sounds"
            summary={!s.dueReminders ? "Due reminders off" : s.reminderTiming === "morning" ? "The morning it's due" : s.reminderTiming === "twoDays" ? "2 days before" : "The evening before"}>
            <ReminderSettings s={s} set={set} onAlerts={onAlerts} />
          </Group>
          <Group {...group("calendar")} icon={<CalendarDays className="size-4" />} title="Calendar"
            summary={`Weeks start on ${s.weekStartsOn === 0 ? "Sunday" : "Monday"}`}>
            <CalendarSettings s={s} set={set} />
          </Group>
          <Group {...group("look")} icon={<Palette className="size-4" />} title="Look and feel"
            summary="Text size, motion, Home cards">
            <LookSettings s={s} set={set} />
          </Group>
          <Group {...group("focus")} icon={<ShieldCheck className="size-4" />} title="Focus sessions"
            summary="Length, strictness, blocked apps">
            <FocusDefaults />
          </Group>
          <Group {...group("data")} icon={<Lock className="size-4" />} title="Privacy and data"
            summary={s.hideGrades ? "Grades hidden until tapped" : "Hide grades, backup, new school year"}>
            <DataSettings s={s} set={set} onBackup={onBackup} />
          </Group>
        </div>
      </div>
    </Modal>
  );
}

const shortDate = (k: string) => parseKey(k).toLocaleDateString(undefined, { month: "short", day: "numeric" });

/** One section of Settings: a row that opens to show its settings. */
function Group({ icon, title, summary, open, onToggle, children }: {
  icon: ReactNode; title: string; summary: string; open: boolean; onToggle: () => void; children: ReactNode;
}) {
  return (
    <section>
      <button type="button" aria-expanded={open} onClick={onToggle}
        className="press flex w-full items-center gap-3 rounded-xl px-1 py-3.5 text-left hover:bg-line-soft/50">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-line-soft text-ink-soft">{icon}</span>
        <span className="min-w-0 flex-1">
          <span className="block font-medium">{title}</span>
          <span className="block truncate text-sm text-ink-soft">{summary}</span>
        </span>
        <ChevronDown className={cx("size-4 shrink-0 text-ink-faint transition-transform duration-200", open && "rotate-180")} />
      </button>
      <Collapse open={open}>
        <div className="cascade space-y-5 px-1 pb-5 pt-1">{children}</div>
      </Collapse>
    </section>
  );
}

/** A row of choices where one is picked: a track with a highlight that glides between them. */
function Seg<T extends string | number>({ label, hint, value, options, onChange }: {
  label: string; hint?: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void;
}) {
  const index = Math.max(0, options.findIndex((o) => o.value === value));
  const pick = (i: number) => onChange(options[Math.max(0, Math.min(options.length - 1, i))].value);
  return (
    <div>
      <span className="block font-medium">{label}</span>
      {hint && <span className="mt-0.5 block text-sm text-ink-soft">{hint}</span>}
      <div role="radiogroup" aria-label={label}
        onKeyDown={(e) => {
          const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
          if (!step) return;
          e.preventDefault();
          pick(index + step);
          const next = e.currentTarget.querySelectorAll<HTMLButtonElement>("[role=radio]")[Math.max(0, Math.min(options.length - 1, index + step))];
          next?.focus();
        }}
        className="seg relative mt-2 grid rounded-[22px] p-1"
        style={{ "--i": index, "--n": options.length, gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` } as CSSProperties}>
        <span aria-hidden className="seg-pill" />
        {options.map((o, i) => (
          <button key={String(o.value)} type="button" role="radio" aria-checked={i === index} tabIndex={i === index ? 0 : -1}
            onClick={() => pick(i)}
            className={cx("press relative z-10 flex min-h-9 items-center justify-center rounded-full px-2 py-1 text-center text-[13px] font-medium leading-tight transition-colors duration-200",
              i === index ? "text-ink" : "text-ink-soft hover:text-ink")}>
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** Seven day buttons, any number picked. */
function Days({ label, hint, value, onChange }: { label: string; hint?: string; value: number[]; onChange: (v: number[]) => void }) {
  return (
    <div>
      <span className="block font-medium">{label}</span>
      {hint && <span className="mt-0.5 block text-sm text-ink-soft">{hint}</span>}
      <div role="group" aria-label={label} className="mt-2 grid max-w-md grid-cols-7 gap-1 sm:gap-1.5">
        {WEEKDAYS.map((d, i) => {
          const on = value.includes(i);
          return (
            <button key={d} type="button" aria-pressed={on} onClick={() => onChange(on ? value.filter((x) => x !== i) : [...value, i].sort())}
              className={cx("chip h-9 min-w-0 rounded-full text-[13px]",
                on ? "bg-accent text-on-accent" : "bg-line-soft text-ink hover:bg-line")}>
              {d}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Two times or two dates side by side. */
function Pair({ label, hint, type, a, b, onA, onB, aLabel, bLabel }: {
  label: string; hint?: string; type: "time" | "date"; a?: string; b?: string;
  onA: (v: string | undefined) => void; onB: (v: string | undefined) => void; aLabel: string; bLabel: string;
}) {
  const w = cx("min-w-0 flex-1", type === "time" ? "max-w-36" : "max-w-44");
  return (
    <div>
      <span className="block font-medium">{label}</span>
      {hint && <span className="mt-0.5 block text-sm text-ink-soft">{hint}</span>}
      <div className="mt-2 flex items-center gap-2">
        <input type={type} aria-label={`${label}: ${aLabel}`} className={cx(inputClass, w)} value={a ?? ""} onChange={(e) => onA(e.target.value || undefined)} />
        <span className="text-sm text-ink-soft">to</span>
        <input type={type} aria-label={`${label}: ${bLabel}`} className={cx(inputClass, w)} value={b ?? ""} min={type === "date" ? a : undefined} onChange={(e) => onB(e.target.value || undefined)} />
      </div>
    </div>
  );
}

type SetProps = { s: Settings; set: (patch: Partial<Settings>) => void };

function GradeSettings({ s, set }: SetProps) {
  const cut = { ...DEFAULT_CUTOFFS, ...s.letterCutoffs };
  const valid = cleanCutoffs(s.letterCutoffs) !== DEFAULT_CUTOFFS || JSON.stringify(cut) === JSON.stringify(DEFAULT_CUTOFFS);
  const preset = SCALE_PRESETS.find((p) => JSON.stringify(p.cutoffs) === JSON.stringify(cut))?.id ?? "custom";
  const example = (pct: number) => `${pct}% is ${letterAndPoints(pct, s).letter}`;
  const cats = s.defaultCategories?.length ? s.defaultCategories : DEFAULT_NEW_CATEGORIES;
  const total = cats.reduce((sum, c) => sum + c.weight, 0);
  const setCats = (next: { name: string; weight: number }[]) => set({ defaultCategories: next });
  return (
    <>
      <div>
        <Seg label="Letter grade scale" hint="Where each letter starts at your school." value={preset}
          options={[...SCALE_PRESETS.map((p) => ({ value: p.id, label: p.label })), { value: "custom", label: "Custom" }]}
          onChange={(id) => { const p = SCALE_PRESETS.find((x) => x.id === id); if (p) set({ letterCutoffs: p.id === "10" ? undefined : p.cutoffs }); }} />
        <div className="mt-3 grid grid-cols-4 gap-2">
          {(["A", "B", "C", "D"] as const).map((l) => (
            <label key={l} className="text-sm">
              <span className="mb-1 block text-ink-soft">{l} from</span>
              <input type="number" inputMode="decimal" min={1} max={100} className={inputClass} value={cut[l]}
                onChange={(e) => set({ letterCutoffs: { ...cut, [l]: Number(e.target.value) } })} />
            </label>
          ))}
        </div>
        <p className={cx("mt-2 text-sm", valid ? "text-ink-soft" : "text-bad")}>
          {valid ? `${example(cleanCutoffs(s.letterCutoffs).A - 0.5)}. ${example(cleanCutoffs(s.letterCutoffs).B + 1)}.` : "Each letter has to start lower than the one above it. Until then, the usual 90 / 80 / 70 / 60 is used."}
        </p>
      </div>
      <Switch title="Plus and minus letters" hint="B+ and B−, not just B." checked={s.plusMinus !== false} onChange={(v) => set({ plusMinus: v ? undefined : false })} />
      {s.plusMinus !== false && (
        <Switch title="Plus and minus change your GPA" hint="A B+ counts 3.3 and a B− 2.7. Off: every B counts 3.0."
          checked={s.plusMinusGpa !== false} onChange={(v) => set({ plusMinusGpa: v ? undefined : false })} />
      )}
      <Seg label="Rounding" hint="Before the letter is picked. Some schools round 89.5% up to an A." value={s.rounding ?? "none"}
        options={[{ value: "none", label: "Never" }, { value: "whole", label: "To a whole number" }, { value: "tenth", label: "To one decimal" }]}
        onChange={(v) => set({ rounding: v === "none" ? undefined : v })} />
      <Seg label="GPA scale" hint={s.gpaScale === 100 ? "Your GPA is your average percent. Honors and AP boosts still add to the weighted one." : undefined}
        value={s.gpaScale ?? 4}
        options={[{ value: 4, label: "Out of 4.0" }, { value: 5, label: "Out of 5.0" }, { value: 100, label: "Out of 100" }]}
        onChange={(v) => set({ gpaScale: v === 4 ? undefined : v })} />
      <Switch title="Count missing work as 0" hint="Past-due work with no grade counts as a zero until you log a grade. Off: it's left out."
        checked={Boolean(s.missingAsZero)} onChange={(v) => set({ missingAsZero: v || undefined })} />
      <Seg label="Show class grades as" value={s.gradeDisplay ?? "both"}
        options={[{ value: "both", label: "91.4% and A-" }, { value: "percent", label: "91.4%" }, { value: "letter", label: "A-" }]}
        onChange={(v) => set({ gradeDisplay: v === "both" ? undefined : v })} />
      <Seg label="Decimal places" value={s.gradeDecimals ?? 1}
        options={[{ value: 0, label: "91%" }, { value: 1, label: "91.4%" }, { value: 2, label: "91.43%" }]}
        onChange={(v) => set({ gradeDecimals: v === 1 ? undefined : v })} />
      <Field label="Goal grade for new classes">
        <input type="number" inputMode="decimal" min={1} max={110} className={cx(inputClass, "w-28")} value={s.defaultTarget ?? 90}
          onChange={(e) => { const n = Number(e.target.value); set({ defaultTarget: n > 0 && n <= 110 && n !== 90 ? n : undefined }); }} />
      </Field>
      <div>
        <span className="block font-medium">Categories new classes start with</span>
        <span className="mt-0.5 block text-sm text-ink-soft">Your school&apos;s usual setup, so each new class needs fewer edits.</span>
        <ul className="arrive mt-2 space-y-2">
          {cats.map((c, i) => (
            <li key={i} className="flex items-center gap-2">
              <input aria-label="Category name" className={cx(inputClass, "min-w-0 flex-1")} value={c.name}
                onChange={(e) => setCats(cats.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
              <input aria-label={`${c.name} weight`} type="number" inputMode="decimal" min={0} max={100} className={cx(inputClass, "w-20")} value={c.weight}
                onChange={(e) => setCats(cats.map((x, j) => (j === i ? { ...x, weight: Number(e.target.value) || 0 } : x)))} />
              <span className="text-sm text-ink-soft">%</span>
              <button type="button" aria-label={`Remove ${c.name}`} disabled={cats.length <= 1} onClick={() => setCats(cats.filter((_, j) => j !== i))}
                className="press flex size-9 shrink-0 items-center justify-center rounded-full text-ink-soft hover:bg-line-soft disabled:opacity-40">
                <X className="size-4" />
              </button>
            </li>
          ))}
        </ul>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <Button size="sm" disabled={cats.length >= 12} onClick={() => setCats([...cats, { name: "", weight: 0 }])}>Add category</Button>
          {s.defaultCategories && <Button size="sm" variant="ghost" onClick={() => set({ defaultCategories: undefined })}>Reset</Button>}
          <span className={cx("ml-auto text-sm tabular", total === 100 ? "text-ink-soft" : "text-warn")}>Total {Math.round(total * 10) / 10}%</span>
        </div>
      </div>
    </>
  );
}

function SchoolYear({ s, set }: SetProps) {
  return (
    <>
      <Pair label="This term" hint="A semester or trimester. Home counts down the weeks left." type="date"
        a={s.termStart} b={s.termEnd} aLabel="starts" bLabel="ends" onA={(v) => set({ termStart: v })} onB={(v) => set({ termEnd: v })} />
      <Pair label="Finals week" hint="Home counts down to it, and tests that week get two extra days of prep." type="date"
        a={s.finalsStart} b={s.finalsEnd} aLabel="starts" bLabel="ends" onA={(v) => set({ finalsStart: v })} onB={(v) => set({ finalsEnd: v })} />
      <Pair label="School hours" hint="Study is never planned during school, only from half an hour after it ends." type="time"
        a={s.schoolStart} b={s.schoolEnd} aLabel="starts" bLabel="ends" onA={(v) => set({ schoolStart: v })} onB={(v) => set({ schoolEnd: v })} />
      <Days label="School days" hint="For A/B days and which nights are school nights." value={schoolDaysOf(s)}
        onChange={(v) => set({ schoolDays: v.length === 0 || v.join() === "1,2,3,4,5" ? undefined : v })} />
    </>
  );
}

function PlannerSettings({ s, set, budget, setBudget }: SetProps & { budget: number; setBudget: (h: number) => void }) {
  return (
    <>
      <Field label="Study hours a week" hint="Split across your classes by how much each one needs.">
        <input type="number" inputMode="decimal" min={0} max={80} className={cx(inputClass, "w-28")} value={budget}
          onChange={(e) => { const n = Number(e.target.value); if (n >= 0 && n <= 80) setBudget(n); }} />
      </Field>
      <Field label="Earliest study time" hint="Plans never start before this.">
        <input type="time" className={cx(inputClass, "w-36")} value={s.earliestStudy ?? "16:00"}
          onChange={(e) => set({ earliestStudy: e.target.value && e.target.value !== "16:00" ? e.target.value : undefined })} />
      </Field>
      <Seg label="Most study in one day" value={s.maxStudyPerDay ?? 0}
        options={[{ value: 0, label: "No limit" }, { value: 60, label: "1 hr" }, { value: 120, label: "2 hr" }, { value: 180, label: "3 hr" }, { value: 240, label: "4 hr" }]}
        onChange={(v) => set({ maxStudyPerDay: v || undefined })} />
      <Days label="Never plan study on" value={s.noStudyDays ?? []} onChange={(v) => set({ noStudyDays: v.length ? v : undefined })} />
      <Seg label="Longest study block" value={s.blockMinutes ?? 60}
        options={[30, 45, 60, 90].map((m) => ({ value: m, label: `${m} min` }))}
        onChange={(v) => set({ blockMinutes: v === 60 ? undefined : v })} />
      <Seg label="Break between blocks" value={s.breakMinutes ?? 15}
        options={[5, 10, 15, 30].map((m) => ({ value: m, label: `${m} min` }))}
        onChange={(v) => set({ breakMinutes: v === 15 ? undefined : v })} />
      <Seg label="Start test prep" hint="Short sessions on each of these days before a test or quiz." value={s.prepDays ?? 3}
        options={[1, 2, 3, 4, 5].map((d) => ({ value: d, label: d === 1 ? "The day before" : `${d} days before` }))}
        onChange={(v) => set({ prepDays: v === 3 ? undefined : v })} />
      <Seg label="Test prep session length" hint="The night before and big tests get 15 minutes more." value={s.prepMinutes ?? 30}
        options={[20, 30, 45].map((m) => ({ value: m, label: `${m} min` }))}
        onChange={(v) => set({ prepMinutes: v === 30 ? undefined : v })} />
    </>
  );
}

function ReminderSettings({ s, set, onAlerts }: SetProps & { onAlerts: () => void }) {
  return (
    <>
      <Switch title="Remind me about work that's due" hint="A phone notification listing what's due, for every class."
        checked={s.dueReminders} onChange={(v) => set({ dueReminders: v })} />
      {s.dueReminders && (
        <Seg label="When" value={s.reminderTiming ?? "evening"}
          options={[{ value: "morning", label: "The morning it's due" }, { value: "evening", label: "The evening before" }, { value: "twoDays", label: "2 days before" }]}
          onChange={(v) => set({ reminderTiming: v === "evening" ? undefined : v })} />
      )}
      <Button size="sm" onClick={onAlerts}>
        <BellRing className="size-3.5" />
        Phone notifications
      </Button>
      <Pair label="Quiet hours" hint="No reminders or focus nudges between these times." type="time"
        a={s.quietStart} b={s.quietEnd} aLabel="from" bLabel="until" onA={(v) => set({ quietStart: v })} onB={(v) => set({ quietEnd: v })} />
      <Switch title="Scheduled focus nudges" hint="The card that asks if you're ready when a scheduled focus time starts."
        checked={s.focusNudge !== false} onChange={(v) => set({ focusNudge: v ? undefined : false })} />
      <SoundSwitch />
    </>
  );
}

function CalendarSettings({ s, set }: SetProps) {
  return (
    <>
      <Seg label="Weeks start on" value={s.weekStartsOn ?? 1}
        options={[{ value: 0, label: "Sunday" }, { value: 1, label: "Monday" }]}
        onChange={(v) => set({ weekStartsOn: v === 1 ? undefined : v })} />
      <Seg<string> label="Open the calendar in" value={s.calendarView ?? "last"}
        options={[{ value: "last", label: "The last view" }, { value: "rays", label: "Rays" }, { value: "month", label: "Month" }, { value: "week", label: "Week" }, { value: "day", label: "Day" }]}
        onChange={(v) => set({ calendarView: v === "last" ? undefined : (v as Settings["calendarView"]) })} />
      <Seg<string> label="Time" value={s.clock ?? "auto"}
        options={[{ value: "auto", label: "Like my device" }, { value: "12", label: "4:30 PM" }, { value: "24", label: "16:30" }]}
        onChange={(v) => set({ clock: v === "auto" ? undefined : (v as Settings["clock"]) })} />
      <Switch title="Show class times" hint="Your class schedule on the week and day views."
        checked={s.showClassTimes !== false} onChange={(v) => set({ showClassTimes: v ? undefined : false })} />
    </>
  );
}

function LookSettings({ s, set }: SetProps) {
  const cards = homeCards(s);
  const move = (i: number, d: -1 | 1) => {
    const next = [...cards];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    set({ homeCards: next });
  };
  return (
    <>
      <Switch title="Larger text" hint="Makes everything in GradePace bigger and easier to read."
        checked={Boolean(s.largeText)} onChange={(v) => set({ largeText: v || undefined })} />
      <Switch title="Less motion" hint="Turns off sliding and fading across the app, even if your device allows it."
        checked={Boolean(s.reduceMotion)} onChange={(v) => set({ reduceMotion: v || undefined })} />
      <Switch title="Haptics" hint="A small tap you can feel when you move things on the calendar and when a session ends."
        checked={s.haptics !== false} onChange={(v) => set({ haptics: v ? undefined : false })} />
      <Switch title="Hide tips" hint="No sample-classes note or tips."
        checked={Boolean(s.hideTips)} onChange={(v) => set({ hideTips: v || undefined })} />
      <div>
        <span className="block font-medium">Home</span>
        <span className="mt-0.5 block text-sm text-ink-soft">What shows on Home, and in what order.</span>
        <ul className="arrive mt-2 divide-y divide-line-soft rounded-xl border border-line-soft">
          {cards.map((c, i) => (
            <li key={c.id} className="flex items-center gap-2 px-3 py-1.5">
              <label className={cx("flex min-w-0 flex-1 items-center gap-2.5", c.id !== "classes" && "cursor-pointer")}>
                <input type="checkbox" checked={c.on} disabled={c.id === "classes"}
                  onChange={(e) => set({ homeCards: cards.map((x) => (x.id === c.id ? { ...x, on: e.target.checked } : x)) })}
                  className="shrink-0" />
                <span className={cx("truncate text-sm", !c.on && "text-ink-faint")}>{HOME_CARDS.find((h) => h.id === c.id)!.label}</span>
              </label>
              <button type="button" aria-label={`Move ${HOME_CARDS.find((h) => h.id === c.id)!.label} up`} disabled={i === 0} onClick={() => move(i, -1)}
                className="press flex size-8 items-center justify-center rounded-full text-ink-soft hover:bg-line-soft disabled:opacity-30">
                <ArrowUp className="size-4" />
              </button>
              <button type="button" aria-label={`Move ${HOME_CARDS.find((h) => h.id === c.id)!.label} down`} disabled={i === cards.length - 1} onClick={() => move(i, 1)}
                className="press flex size-8 items-center justify-center rounded-full text-ink-soft hover:bg-line-soft disabled:opacity-30">
                <ArrowDown className="size-4" />
              </button>
            </li>
          ))}
        </ul>
        {s.homeCards && <Button size="sm" variant="ghost" className="mt-2" onClick={() => set({ homeCards: undefined })}>Reset Home</Button>}
      </div>
    </>
  );
}

/** Default focus length, strictness and blocked apps: the same choices the Focus tab saves. */
function FocusDefaults() {
  const [f, setF] = useState(() => parseFocusState(typeof window === "undefined" ? null : localStorage.getItem(FOCUS_KEY)));
  const save = (patch: Partial<typeof f>) => {
    const next = { ...parseFocusState(localStorage.getItem(FOCUS_KEY)), ...patch };
    localStorage.setItem(FOCUS_KEY, JSON.stringify(next));
    setF(next);
  };
  return (
    <>
      <Seg label="Session length" value={f.minutes}
        options={[25, 45, 60, 90].map((m) => ({ value: m, label: `${m} min` }))} onChange={(v) => save({ minutes: v })} />
      <Seg label="Strictness" hint={STRICTNESS.find((x) => x.value === f.strictness)?.line} value={f.strictness}
        options={STRICTNESS.map((x) => ({ value: x.value, label: x.label }))} onChange={(v) => save({ strictness: v })} />
      <div>
        <span className="block font-medium">Apps to block</span>
        <div role="group" aria-label="Apps to block" className="mt-2 flex flex-wrap gap-1.5">
          {DISTRACTIONS.map((d) => {
            const on = f.blocked.includes(d.id);
            return (
              <button key={d.id} type="button" aria-pressed={on}
                onClick={() => save({ blocked: on ? f.blocked.filter((x) => x !== d.id) : [...f.blocked, d.id] })}
                className={cx("chip h-8 rounded-full px-3 text-sm", on ? "bg-accent text-on-accent" : "bg-line-soft text-ink hover:bg-line")}>
                {d.label}
              </button>
            );
          })}
        </div>
      </div>
    </>
  );
}

const yearName = (now: Date) => {
  const y = now.getFullYear();
  const start = now.getMonth() >= 6 ? y : y - 1;
  return `${start}-${String((start + 1) % 100).padStart(2, "0")}`;
};

function DataSettings({ s, set, onBackup }: SetProps & { onBackup: () => void }) {
  const store = useStore();
  const { state } = store;
  const [step, setStep] = useState<"none" | "year" | "erase">("none");
  const [name, setName] = useState(() => yearName(new Date()));
  const [done, setDone] = useState<string | null>(null);
  return (
    <>
      <Switch title="Hide grades" hint="Blurs grades and GPA until you tap them. For class or a shared screen."
        checked={Boolean(s.hideGrades)} onChange={(v) => set({ hideGrades: v || undefined })} />
      <div>
        <span className="block font-medium">Backup</span>
        <span className="mt-0.5 block text-sm text-ink-soft">Save everything to a file, or bring a saved file back.</span>
        <Button size="sm" className="mt-2" onClick={onBackup}><Download className="size-3.5" />Back up or restore</Button>
      </div>
      <div>
        <span className="block font-medium">New school year</span>
        <span className="mt-0.5 block text-sm text-ink-soft">
          Saves this year&apos;s grades as a past term (your GPA keeps them), then clears classes, study time and term dates. Your own events and settings stay.
        </span>
        {step === "year" ? (
          <div className="mt-2 flex flex-wrap items-end gap-2">
            <label className="text-sm">
              <span className="mb-1 block text-ink-soft">Save this year as</span>
              <input className={cx(inputClass, "w-40")} value={name} onChange={(e) => setName(e.target.value)} />
            </label>
            <Button size="sm" variant="primary" onClick={() => {
              store.restore(newSchoolYear(state, name, newId()));
              setStep("none");
              setDone(`Saved as ${name.trim() || "Last year"}. Fresh start!`);
            }}>Save and start fresh</Button>
            <Button size="sm" variant="ghost" onClick={() => setStep("none")}>Cancel</Button>
          </div>
        ) : (
          <Button size="sm" className="mt-2" disabled={state.courses.length === 0} onClick={() => { setDone(null); setStep("year"); }}>Start a new school year</Button>
        )}
      </div>
      <div>
        <span className="block font-medium">Erase everything</span>
        <span className="mt-0.5 block text-sm text-ink-soft">Deletes all classes, grades, events and past terms. Settings stay. This can&apos;t be undone.</span>
        {step === "erase" ? (
          <div className="mt-2 flex flex-wrap gap-2">
            <Button size="sm" variant="danger" onClick={() => {
              store.restore({ version: 1, weeklyStudyBudget: state.weeklyStudyBudget, courses: [], ...(state.settings ? { settings: state.settings } : {}) });
              setStep("none");
              setDone("Everything's erased.");
            }}>Yes, erase everything</Button>
            <Button size="sm" variant="ghost" onClick={() => setStep("none")}>Cancel</Button>
          </div>
        ) : (
          <Button size="sm" className="mt-2" onClick={() => { setDone(null); setStep("erase"); }}>Erase everything</Button>
        )}
      </div>
      {done && <p role="status" className="text-sm text-ok">{done}</p>}
    </>
  );
}

function SoundSwitch() {
  const on = useSoundsEnabled();
  return (
    <div>
      <label className="flex cursor-pointer items-start justify-between gap-4">
        <span>
          <span className="block font-medium">Play a soft chime on big moments</span>
          <span className="mt-0.5 block text-sm text-ink-soft">
            When a focus session or Pomodoro round ends, and when the whole week&apos;s work is done. Nothing else.
          </span>
        </span>
        <input
          type="checkbox"
          role="switch"
          checked={on}
          onChange={(e) => setSoundsEnabled(e.target.checked)}
          className="mt-0.5"
        />
      </label>
    </div>
  );
}

function Switch({ title, hint, checked, onChange }: { title: string; hint: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-start justify-between gap-4">
      <span>
        <span className="block font-medium">{title}</span>
        <span className="mt-0.5 block text-sm text-ink-soft">{hint}</span>
      </span>
      <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5" />
    </label>
  );
}

/** A/B rotation, days off and bedtime: what the calendar and planner go by. */
function SchoolSchedule({ s, set }: { s: Settings; set: (patch: Partial<Settings>) => void }) {
  const today = dateKey(new Date());
  const [offDay, setOffDay] = useState("");
  const todayType = dayType(today, s.rotationAnchor, s.offDays);
  const offDays = (s.offDays ?? []).filter((d) => d >= addDays(today, -1)).sort();
  // "Today is an A day" sets the anchor to today; on a weekend, to the next school day.
  const nextSchoolDay = () => {
    let k = today;
    for (let i = 0; i < 10; i++, k = addDays(k, 1)) {
      const wd = parseKey(k).getDay();
      if (wd !== 0 && wd !== 6 && !(s.offDays ?? []).includes(k)) return k;
    }
    return today;
  };
  const anchorFor = (t: "A" | "B") => {
    const k = nextSchoolDay();
    // An anchor is always an A day; for "B today", the A day was the school day before.
    if (t === "A") return k;
    let prev = addDays(k, -1);
    for (let i = 0; i < 10; i++) {
      const wd = parseKey(prev).getDay();
      if (wd !== 0 && wd !== 6 && !(s.offDays ?? []).includes(prev)) break;
      prev = addDays(prev, -1);
    }
    return prev;
  };
  const first = nextSchoolDay();
  return (
    <>
      <div>
        <span className="block font-medium">A/B days</span>
        <span className="mt-0.5 block text-sm text-ink-soft">
          For a rotating schedule. Classes set to A or B days show on the right days.
          {s.rotationAnchor && todayType ? ` Today is ${todayType === "A" ? "an" : "a"} ${todayType} day.` : ""}
        </span>
        <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="A/B schedule">
          {(["A", "B"] as const).map((t) => {
            const on = Boolean(s.rotationAnchor) && dayType(first, s.rotationAnchor, s.offDays) === t;
            return (
              <Button key={t} size="sm" variant={on ? "primary" : "secondary"} aria-pressed={on} onClick={() => set({ rotationAnchor: anchorFor(t) })}>
                {first === today ? "Today" : parseKey(first).toLocaleDateString(undefined, { weekday: "long" })} is {t === "A" ? "an" : "a"} {t} day
              </Button>
            );
          })}
          {s.rotationAnchor && <Button size="sm" variant="ghost" onClick={() => set({ rotationAnchor: undefined })}>No A/B days</Button>}
        </div>
      </div>

      <div>
        <span className="block font-medium">Days off</span>
        <span className="mt-0.5 block text-sm text-ink-soft">Holidays and breaks. Classes don&apos;t show, and A/B days skip them.</span>
        <div className="mt-2 flex items-end gap-2">
          <input type="date" aria-label="Day off" className={cx(inputClass, "w-44")} value={offDay} min={today} onChange={(e) => setOffDay(e.target.value)} />
          <Button size="sm" disabled={!offDay} onClick={() => { set({ offDays: [...new Set([...(s.offDays ?? []), offDay])].sort() }); setOffDay(""); }}>Add</Button>
        </div>
        {offDays.length > 0 && (
          <ul className="mt-2 flex flex-wrap gap-1.5">
            {offDays.map((d) => (
              <li key={d}>
                <button type="button" aria-label={`Remove ${d}`} onClick={() => set({ offDays: (s.offDays ?? []).filter((x) => x !== d) })}
                  className="press h-8 rounded-full bg-line-soft px-3 text-sm hover:bg-line">
                  {parseKey(d).toLocaleDateString(undefined, { month: "short", day: "numeric" })} ×
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <Field label="Bedtime on school nights" hint="Study isn't planned in the last half hour before it, and you get a heads-up if something runs late.">
        <input type="time" className={cx(inputClass, "w-36")} value={s.bedtime ?? ""} onChange={(e) => set({ bedtime: e.target.value || undefined })} />
      </Field>
    </>
  );
}
