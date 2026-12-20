"use client";

import { BellRing, Link2, PenLine } from "lucide-react";
import { useState, type ReactNode } from "react";
import { addDays, dateKey, parseKey } from "@/lib/calendar";
import { dayType } from "@/lib/school";
import { setSoundsEnabled, useSoundsEnabled } from "@/lib/sounds";
import { useStore } from "@/lib/store";
import { settingsOf, type Settings } from "@/lib/types";
import { ThemeSlider } from "./ThemeSlider";
import { Button, Field, Modal, cx, inputClass } from "./ui";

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

export function SettingsModal({ onClose, onAlerts }: { onClose: () => void; onAlerts: () => void }) {
  const { state, setSettings } = useStore();
  const s = settingsOf(state);
  const set = (patch: Partial<Settings>) => setSettings(patch);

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

        <div className="space-y-3">
          <p className="text-[13px] font-medium text-ink-soft">Reminders</p>
          <label className="flex cursor-pointer items-start justify-between gap-4">
            <span>
              <span className="block font-medium">Remind me the evening before work is due</span>
              <span className="mt-0.5 block text-sm text-ink-soft">
                A phone notification around 4 pm the day before, for every class.
              </span>
            </span>
            <input
              type="checkbox"
              role="switch"
              checked={s.dueReminders}
              onChange={(e) => set({ dueReminders: e.target.checked })}
              className="mt-1 size-5 shrink-0 accent-[var(--color-accent)]"
            />
          </label>
          <Button size="sm" onClick={onAlerts}>
            <BellRing className="size-3.5" />
            Phone notifications
          </Button>
        </div>

        <SoundSwitch />

        <div className="space-y-3">
          <p className="text-[13px] font-medium text-ink-soft">Easier to use</p>
          <Switch
            title="Larger text"
            hint="Makes everything in GradePace bigger and easier to read."
            checked={Boolean(s.largeText)}
            onChange={(v) => set({ largeText: v || undefined })}
          />
          <Switch
            title="Haptics"
            hint="A small tap you can feel when you move things on the calendar and when a session ends."
            checked={s.haptics !== false}
            onChange={(v) => set({ haptics: v ? undefined : false })}
          />
        </div>

        <SchoolSchedule s={s} set={set} />
      </div>
    </Modal>
  );
}

function SoundSwitch() {
  const on = useSoundsEnabled();
  return (
    <div className="space-y-3">
      <p className="text-[13px] font-medium text-ink-soft">Sounds</p>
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
          className="mt-1 size-5 shrink-0 accent-[var(--color-accent)]"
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
        className="mt-1 size-5 shrink-0 accent-[var(--color-accent)]" />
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
    <div className="space-y-4">
      <p className="text-[13px] font-medium text-ink-soft">School schedule</p>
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
    </div>
  );
}
