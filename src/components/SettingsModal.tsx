"use client";

import { BellRing, Link2, PenLine } from "lucide-react";
import type { ReactNode } from "react";
import { setSoundsEnabled, useSoundsEnabled } from "@/lib/sounds";
import { useStore } from "@/lib/store";
import { settingsOf, type Settings } from "@/lib/types";
import { ThemeSlider } from "./ThemeSlider";
import { Button, Modal, cx } from "./ui";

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
