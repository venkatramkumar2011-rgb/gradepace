"use client";

import { Check, ChevronRight, Plus, Search } from "lucide-react";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import {
  appBlocker, blockPlan, otherApps, phoneAppId, pickedText, screenTime, selfStarting, toBlock,
  type AndroidStatus, type PhoneApp, type ScreenTime, type ScreenTimeStatus,
} from "@/lib/appBlock";
import { DISTRACTIONS, STRICTNESS, type FocusSession, type FocusState } from "@/lib/focus";
import { platform } from "@/lib/native";
import { Button, Modal, cx, inputClass } from "./ui";

/** Keeps the phone's blocking in step with the running session. */
export function useAppBlocking(active: FocusSession | null) {
  const latest = useRef(active);
  useEffect(() => {
    latest.current = active;
  });
  const id = active?.id ?? null;
  useEffect(() => {
    const blocker = appBlocker() ?? screenTime();
    if (!blocker) return;
    const run = latest.current;
    // Not switched on yet: the timer still runs, and the card on this screen says what's missing.
    if (run) blocker.start(blockPlan(run)).catch(() => {});
    else blocker.stop().catch(() => {});
  }, [id]);
}

/** Hands the phone the focus times that start on their own, so they work with the app closed. */
export function useBlockSchedules(state: FocusState) {
  const plan = JSON.stringify({ items: selfStarting(state.schedules), strictness: state.strictness });
  const apps = JSON.stringify(toBlock(state.blocked));
  useEffect(() => {
    // Refused until Screen Time is allowed; the Blocking sheet sends it again right after that.
    screenTime()?.schedule(JSON.parse(plan)).catch(() => {});
  }, [plan]);
  useEffect(() => {
    const blocker = appBlocker();
    if (!blocker?.schedule) return;
    // Sent again on the way back from Android's settings, where blocking may have just been turned on.
    const send = () => {
      if (!document.hidden) blocker.schedule?.({ ...JSON.parse(plan), ...JSON.parse(apps) }).catch(() => {});
    };
    send();
    document.addEventListener("visibilitychange", send);
    return () => document.removeEventListener("visibilitychange", send);
  }, [plan, apps]);
}

const list = "divide-y-2 divide-line border-y-2 border-line";

/** One thing to switch on in the phone's settings, with a check once it's done. */
function Step({ title, detail, done, doneText = "On", onClick, disabled }: {
  title: string; detail: string; done: boolean; doneText?: string; onClick: () => void; disabled?: boolean;
}) {
  return (
    <button type="button" disabled={disabled} onClick={onClick} className={cx("flex w-full items-center gap-3.5 py-3 text-left", !disabled && "press")}>
      <span className={cx("grid size-7 shrink-0 place-items-center rounded-full", done ? "bg-ok text-paper" : "border-2 border-ink-faint/50")}>
        {done && <Check className="size-4" strokeWidth={3} />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[17px] font-semibold leading-snug tracking-[-0.01em]">{title}</span>
        <span className="block text-[14px] text-ink-soft">{done ? doneText : detail}</span>
      </span>
      {!disabled && <ChevronRight className="size-4 shrink-0 text-ink-faint" />}
    </button>
  );
}

function AppSwitch({ label, on, onToggle }: { label: string; on: boolean; onToggle: () => void }) {
  return (
    <label className="flex min-h-[52px] cursor-pointer items-center justify-between gap-3 text-[17px] font-medium">
      <span className="whole min-w-0 py-2 leading-snug">{label}</span>
      <input type="checkbox" role="switch" checked={on} onChange={onToggle} />
    </label>
  );
}

/** How hard it is to quit early, then which apps are off limits. */
export function BlockingSheet({ state, save, iphone, onClose }: {
  state: FocusState;
  save: (s: FocusState) => void;
  iphone: ScreenTime | null;
  onClose: () => void;
}) {
  const level = STRICTNESS.findIndex((s) => s.value === state.strictness);
  const toggle = (id: string) =>
    save({ ...state, blocked: state.blocked.includes(id) ? state.blocked.filter((x) => x !== id) : [...state.blocked, id] });
  return (
    <Modal poster title="Blocking" subtitle="What stays shut while you focus." onClose={onClose}>
      <div className="seg relative flex rounded-full p-1" role="radiogroup" aria-label="How strict" style={{ "--i": level, "--n": STRICTNESS.length } as CSSProperties}>
        <span aria-hidden className="seg-pill" />
        {STRICTNESS.map((s) => (
          <button key={s.value} type="button" role="radio" aria-checked={state.strictness === s.value} onClick={() => save({ ...state, strictness: s.value })}
            className={cx("relative z-10 h-10 min-w-0 flex-1 basis-0 rounded-full text-[15px] font-semibold transition-colors", state.strictness === s.value ? "text-ink" : "text-ink-soft")}>
            {s.label}
          </button>
        ))}
      </div>
      <p key={level} className="swap-in mx-auto mt-3 min-h-10 max-w-sm text-center text-[14px] leading-snug text-ink-soft">{STRICTNESS[level].detail}</p>
      <div className="mt-5">
        {iphone ? <IphoneBlocking blocker={iphone} state={state} /> : <AppBlocking state={state} onToggle={toggle} />}
      </div>
    </Modal>
  );
}

/** On iPhone: allow Screen Time, then pick from Apple's own list. */
function IphoneBlocking({ blocker, state }: { blocker: ScreenTime; state: FocusState }) {
  const [on, setOn] = useState<ScreenTimeStatus | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    // Checked again on the way back, in case it was switched off in Settings.
    const check = () => {
      if (!document.hidden) blocker.status().then(setOn, () => {});
    };
    check();
    document.addEventListener("visibilitychange", check);
    return () => document.removeEventListener("visibilitychange", check);
  }, [blocker]);

  const ask = async (what: "allow" | "pick") => {
    setBusy(true);
    setProblem(null);
    try {
      const next = await blocker[what]();
      setOn(next);
      if (what === "allow" && next.allowed) {
        await blocker.schedule({ items: selfStarting(state.schedules), strictness: state.strictness }).catch(() => {});
      }
    } catch (e) {
      setProblem((e as { message?: string }).message ?? "Your iPhone couldn't open that. Try again in a moment.");
    } finally {
      setBusy(false);
    }
  };

  if (!on) return <div className="h-32" aria-busy="true" />;
  const picked = on.apps + on.categories + on.sites > 0;
  return (
    <>
      <div className={list}>
        <Step title="Allow Screen Time" detail="iPhone asks once, then checks it's you." done={on.allowed}
          disabled={on.allowed || busy} onClick={() => ask("allow")} />
        <Step title="Choose what to block" detail="Apps, whole categories like Games, or websites." done={picked}
          doneText={pickedText(on)} disabled={!on.allowed || busy} onClick={() => ask("pick")} />
      </div>
      <p className="mt-3 text-center text-[13px] text-ink-soft">Apple keeps what you pick private, even from GradePace.</p>
      {problem && <p role="alert" className="mt-3 text-center text-[14px] text-bad">{problem}</p>}
    </>
  );
}

const STEPS = [
  { kind: "usage", title: "See which app is open", detail: "Find GradePace in the list and turn on usage access." },
  { kind: "overlay", title: "Cover blocked apps", detail: "Let GradePace show its focus screen on top of them." },
  { kind: "alarms", title: "Start right on time", detail: "Let GradePace set alarms, so focus times start with the app closed." },
] as const;

/** Android: the settings blocking still needs, or nothing once they're all on. */
export function AndroidSettings({ state, className }: { state: FocusState; className?: string }) {
  const [blocker] = useState(appBlocker);
  const [on, setOn] = useState<AndroidStatus | null>(null);

  useEffect(() => {
    if (!blocker) return;
    // Checked again on the way back from Android's settings.
    const check = () => {
      if (!document.hidden) blocker.status().then(setOn, () => {});
    };
    check();
    document.addEventListener("visibilitychange", check);
    return () => document.removeEventListener("visibilitychange", check);
  }, [blocker]);

  if (!blocker || !on) return null;
  // Alarms only matter with a focus time that starts itself, in a copy of the app that can.
  const steps = STEPS.filter((s) => s.kind !== "alarms" || (on.alarms !== undefined && selfStarting(state.schedules).length > 0));
  if (steps.every((s) => on[s.kind])) return null;
  return (
    <div className={className}>
      <p className="mb-2.5 text-center text-[14px] text-ink-soft">
        {steps.length === 3 ? "Three" : "Two"} settings to turn on first. GradePace only looks at which app is open while you focus, and saves none of it.
      </p>
      <div className={list}>
        {steps.map((s) => (
          <Step key={s.kind} title={s.title} detail={s.detail} done={Boolean(on[s.kind])} disabled={on[s.kind]}
            onClick={() => blocker.openSettings({ kind: s.kind }).catch(() => {})} />
        ))}
      </div>
    </div>
  );
}

/** Everywhere else: a switch per app, and on Android the settings that make it work. */
function AppBlocking({ state, onToggle }: { state: FocusState; onToggle: (id: string) => void }) {
  const { blocked } = state;
  const [blocker] = useState(appBlocker);
  const [apps, setApps] = useState<PhoneApp[]>([]);
  const [picking, setPicking] = useState(false);

  useEffect(() => {
    blocker?.apps().then((r) => setApps(otherApps(r.apps)), () => {});
  }, [blocker]);

  const picked = apps.filter((a) => blocked.includes(phoneAppId(a.id)));
  return (
    <>
      <AndroidSettings state={state} className="mb-6" />
      <div className={list}>
        {DISTRACTIONS.map((a) => <AppSwitch key={a.id} label={a.label} on={blocked.includes(a.id)} onToggle={() => onToggle(a.id)} />)}
        {picked.map((a) => <AppSwitch key={a.id} label={a.label} on onToggle={() => onToggle(phoneAppId(a.id))} />)}
        {apps.length > 0 && (
          <button type="button" onClick={() => setPicking(true)} className="press flex h-[52px] w-full items-center gap-2 text-[17px] font-semibold text-accent-ink">
            <Plus className="size-[18px]" /> More apps
          </button>
        )}
      </div>
      {!blocker && (
        <p className="mt-3 text-center text-[13px] leading-relaxed text-ink-soft">
          {platform() === "ios"
            ? "Blocking needs the newest GradePace app. Until you update, Focus still runs your timer."
            : "Websites can't block apps, so this kicks in on the phone app. Here, Focus runs your timer."}
        </p>
      )}
      {picking &&
        createPortal(<AppPicker apps={apps} blocked={blocked} onToggle={onToggle} onClose={() => setPicking(false)} />, document.body)}
    </>
  );
}

function AppPicker({ apps, blocked, onToggle, onClose }: {
  apps: PhoneApp[]; blocked: string[]; onToggle: (id: string) => void; onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const shown = apps.filter((a) => a.label.toLowerCase().includes(query.trim().toLowerCase()));
  return (
    <Modal poster title="More apps to block" subtitle="Calls and Settings always stay open." onClose={onClose}
      footer={<Button variant="primary" onClick={onClose}>Done</Button>}>
      <label className="relative block">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-faint" />
        <input type="search" aria-label="Search your apps" placeholder="Search your apps" value={query}
          onChange={(e) => setQuery(e.target.value)} className={cx(inputClass, "w-full pl-9")} />
      </label>
      <div className={cx("mt-4", list)}>
        {shown.map((a) => <AppSwitch key={a.id} label={a.label} on={blocked.includes(phoneAppId(a.id))} onToggle={() => onToggle(phoneAppId(a.id))} />)}
      </div>
      {shown.length === 0 && <p className="py-6 text-center text-[15px] text-ink-soft">No app with that name.</p>}
    </Modal>
  );
}
