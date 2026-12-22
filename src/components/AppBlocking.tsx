"use client";

import { Check, ChevronRight, Lock, Plus, Search, ShieldCheck, Smartphone } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  appBlocker, blockPlan, otherApps, phoneAppId, pickedText, screenTime, selfStarting,
  type PhoneApp, type ScreenTime, type ScreenTimeStatus,
} from "@/lib/appBlock";
import type { FocusSession, FocusState } from "@/lib/focus";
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

/** iPhone: hands over the focus times that start on their own, so they work with the app closed. */
export function useBlockSchedules(state: FocusState) {
  const plan = JSON.stringify({ items: selfStarting(state.schedules), strictness: state.strictness });
  useEffect(() => {
    // Refused until Screen Time is allowed; IphoneBlocking sends it again right after that.
    screenTime()?.schedule(JSON.parse(plan)).catch(() => {});
  }, [plan]);
}

/** One thing to switch on, with a check once it's done. */
function Step({ title, detail, done, doneText = "On", onClick, disabled }: {
  title: string; detail: string; done: boolean; doneText?: string; onClick: () => void; disabled?: boolean;
}) {
  return (
    <button type="button" disabled={disabled} onClick={onClick}
      className={cx("flex w-full items-center gap-3 rounded-xl bg-card p-3 text-left ring-1 ring-line", !disabled && "press")}>
      <span className={cx("grid size-6 shrink-0 place-items-center rounded-full", done ? "bg-ok text-paper" : "ring-1 ring-line")}>
        {done && <Check className="size-3.5" strokeWidth={3} />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium text-ink">{title}</span>
        <span className="block">{done ? doneText : detail}</span>
      </span>
      {!disabled && <ChevronRight className="size-4 shrink-0 text-ink-faint" />}
    </button>
  );
}

/** "What to block" on iPhone: allow Screen Time, then pick from Apple's own list. */
export function IphoneBlocking({ blocker, state }: { blocker: ScreenTime; state: FocusState }) {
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

  if (!on) return <div className="mt-3 h-40 rounded-2xl bg-line-soft/60" aria-busy="true" />;
  const picked = on.apps + on.categories + on.sites > 0;
  return (
    <div className="mt-3 rounded-2xl bg-line-soft/60 p-3 text-[13px] leading-relaxed text-ink-soft sm:p-4">
      {on.allowed && picked ? (
        <p className="flex gap-2.5">
          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-ok" />
          <span>App blocking is on. During a session, what you picked is covered until your time is up.</span>
        </p>
      ) : (
        <>
          <p className="font-medium text-ink">Turn on app blocking</p>
          <p className="mt-0.5">
            It uses your iPhone&apos;s own Screen Time. Apple keeps which apps you pick and use private, even from GradePace.
          </p>
        </>
      )}
      <ul className="mt-3 grid gap-2">
        <li>
          <Step title="Allow Screen Time" detail="iPhone asks once, then checks it's you." done={on.allowed}
            disabled={on.allowed || busy} onClick={() => ask("allow")} />
        </li>
        <li>
          <Step title="Choose what to block" detail="Apps, whole categories like Games, or websites." done={picked}
            doneText={pickedText(on)} disabled={!on.allowed || busy} onClick={() => ask("pick")} />
        </li>
      </ul>
      {problem && <p role="alert" className="mt-3 text-bad">{problem}</p>}
    </div>
  );
}

const STEPS = [
  { kind: "usage", title: "See which app is open", detail: "Find GradePace in the list and turn on usage access." },
  { kind: "overlay", title: "Cover blocked apps", detail: "Let GradePace show its focus screen on top of them." },
] as const;

/** Under the list of apps: what blocking can do on this device, and how to turn it on. */
export function AppBlocking({ blocked, onToggle }: { blocked: string[]; onToggle: (id: string) => void }) {
  const [blocker] = useState(appBlocker);
  const [on, setOn] = useState<{ usage: boolean; overlay: boolean } | null>(null);
  const [apps, setApps] = useState<PhoneApp[]>([]);
  const [picking, setPicking] = useState(false);

  useEffect(() => {
    if (!blocker) return;
    // Checked again on the way back from Android's settings.
    const check = () => {
      if (!document.hidden) blocker.status().then(setOn, () => {});
    };
    check();
    blocker.apps().then((r) => setApps(otherApps(r.apps)), () => {});
    document.addEventListener("visibilitychange", check);
    return () => document.removeEventListener("visibilitychange", check);
  }, [blocker]);

  if (!blocker) {
    return (
      <p className="mt-4 flex gap-2.5 rounded-xl bg-line-soft/60 p-3 text-[13px] leading-relaxed text-ink-soft">
        <Smartphone className="mt-0.5 size-4 shrink-0 text-ink-faint" />
        <span>
          {platform() === "ios"
            ? "Blocking other apps needs the newest GradePace app. Until you update, Focus runs your timer, keeps your streak, and logs the time to your class."
            : "Blocking other apps needs the GradePace phone app, which is on the way. Here on the web, Focus runs your timer, keeps your streak, and logs the time to your class."}
        </span>
      </p>
    );
  }

  const picked = apps.filter((a) => blocked.includes(phoneAppId(a.id)));
  const ready = on?.usage && on.overlay;
  return (
    <>
      <div className="mt-2 flex flex-wrap gap-2">
        {picked.map((a) => (
          <button key={a.id} type="button" aria-pressed onClick={() => onToggle(phoneAppId(a.id))}
            className="press inline-flex h-10 max-w-full items-center gap-2 rounded-full bg-ink pl-3 pr-4 text-sm font-medium text-paper ring-1 ring-ink">
            <span className="grid size-5 shrink-0 place-items-center rounded-full bg-accent text-on-accent">
              <Lock className="size-3" strokeWidth={2.5} />
            </span>
            <span className="truncate">{a.label}</span>
          </button>
        ))}
        {apps.length > 0 && (
          <button type="button" onClick={() => setPicking(true)}
            className="press inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-sm font-medium text-ink-soft ring-1 ring-line hover:text-ink">
            <Plus className="size-4" /> More apps
          </button>
        )}
      </div>

      {on && (
        <div className="mt-4 rounded-2xl bg-line-soft/60 p-3 text-[13px] leading-relaxed text-ink-soft sm:p-4">
          {ready ? (
            <p className="flex gap-2.5">
              <ShieldCheck className="mt-0.5 size-4 shrink-0 text-ok" />
              <span>App blocking is on. During a session, these apps are covered until your time is up.</span>
            </p>
          ) : (
            <>
              <p className="font-medium text-ink">Turn on app blocking</p>
              <p className="mt-0.5">
                During a session, GradePace checks which app is open so it can cover the ones you chose. It only checks
                while you&apos;re focusing, and nothing is saved or sent anywhere.
              </p>
              <ul className="mt-3 grid gap-2">
                {STEPS.map((s) => (
                  <li key={s.kind}>
                    <Step title={s.title} detail={s.detail} done={on[s.kind]} disabled={on[s.kind]}
                      onClick={() => blocker.openSettings({ kind: s.kind }).catch(() => {})} />
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}

      {/* Out of the glass card, whose blur would otherwise trap the sheet inside it. */}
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
    <Modal title="More apps to block" subtitle="Everything on this phone. Calls and Settings always stay open." onClose={onClose}
      footer={<Button variant="primary" onClick={onClose}>Done</Button>}>
      <label className="relative block">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-faint" />
        <input type="search" aria-label="Search your apps" placeholder="Search your apps" value={query}
          onChange={(e) => setQuery(e.target.value)} className={cx(inputClass, "w-full pl-9")} />
      </label>
      <ul className="mt-3 divide-y divide-line-soft">
        {shown.map((a) => {
          const on = blocked.includes(phoneAppId(a.id));
          return (
            <li key={a.id}>
              <button type="button" aria-pressed={on} onClick={() => onToggle(phoneAppId(a.id))}
                className="flex w-full items-center gap-3 py-3 text-left">
                <span className="min-w-0 flex-1 truncate text-[15px]">{a.label}</span>
                <span className={cx("grid size-6 shrink-0 place-items-center rounded-full transition-colors", on ? "bg-accent text-on-accent" : "ring-1 ring-line")}>
                  {on && <Lock className="size-3" strokeWidth={2.5} />}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {shown.length === 0 && <p className="py-6 text-center text-sm text-ink-soft">No app with that name.</p>}
    </Modal>
  );
}
