"use client";

import { prefs } from "@/lib/prefs";
import { CalendarDays, Check, Copy, Download, ExternalLink, Link2, Loader2, MapPin, RefreshCw, Trash2, Unlink } from "lucide-react";
import { useEffect, useState, type CSSProperties } from "react";
import { useAccount } from "@/lib/account";
import {
  EVENT_HUE, SWATCHES, courseHues, defaultHue, formatTime, isTime, parseIcsEvents, parseKey, toIcs, toMinutes, toTime,
  type CalItem,
} from "@/lib/calendar";
import {
  connectExternalCalendar, disconnectExternalCalendar, refreshExternalCalendar, useExternalCalendar, type Provider,
} from "@/lib/externalCalendar";
import type { StudyAllocation } from "@/lib/gradeEngine";
import { useStore } from "@/lib/store";
import type { CalendarEvent, StudyBlock } from "@/lib/types";
import { offerUndo } from "../UndoNote";
import { AnimatedNumber, Button, Field, Input, Modal, TimeTap, cx, inputClass } from "../ui";

const SWATCH_NAMES: Record<number, string> = {
  201: "Blue", 225: "Indigo", 262: "Violet", 290: "Purple", 330: "Pink", 0: "Red",
  18: "Orange", 44: "Amber", 70: "Yellow", 96: "Lime", 152: "Green", 186: "Teal",
};

const swatchStyle = (hue: number) => ({ "--h": hue, background: "var(--cal-dot)" }) as CSSProperties;

function Swatches({ value, onChange, auto }: { value: number | undefined; onChange: (h: number | undefined) => void; auto?: number }) {
  return (
    <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Color">
      {auto !== undefined && (
        <button
          type="button"
          role="radio"
          aria-checked={value === undefined}
          onClick={() => onChange(undefined)}
          className={cx(
            "press flex h-8 items-center gap-1.5 rounded-full border border-line px-2.5 text-xs font-medium text-ink-soft",
            value === undefined && "ring-2 ring-accent ring-offset-2 ring-offset-card",
          )}
        >
          <span className="cal-tint size-3.5 rounded-full" style={swatchStyle(auto)} />
          Auto
        </button>
      )}
      {SWATCHES.map((h) => (
        <button
          key={h}
          type="button"
          role="radio"
          aria-checked={value === h}
          aria-label={SWATCH_NAMES[h] ?? "Color"}
          onClick={() => onChange(h)}
          className={cx(
            "press cal-tint flex size-8 items-center justify-center rounded-full",
            value === h && "ring-2 ring-accent ring-offset-2 ring-offset-card",
          )}
          style={swatchStyle(h)}
        >
          {value === h && <Check className="size-4 text-white" strokeWidth={3} />}
        </button>
      ))}
    </div>
  );
}

// ---------- your own events ----------

export function EventModal({ event, date, start, onClose }: {
  event: CalendarEvent | null;
  /** The day it was opened from (for a repeating event, the day that was tapped). */
  date: string;
  start?: number;
  onClose: () => void;
}) {
  const store = useStore();
  const courses = store.state.courses;
  const [title, setTitle] = useState(event?.title ?? "");
  const [day, setDay] = useState(event ? (event.repeat ? event.date : event.date) : date);
  const [allDay, setAllDay] = useState(event ? !event.start : start === undefined);
  const [from, setFrom] = useState(event?.start ?? toTime(start ?? 16 * 60));
  const [to, setTo] = useState(event?.end ?? toTime((start ?? 16 * 60) + 60));
  const [repeat, setRepeat] = useState<"" | "daily" | "weekly">(event?.repeat ?? "");
  const [until, setUntil] = useState(event?.until ?? "");
  const [courseId, setCourseId] = useState(event?.courseId ?? "");
  const [hue, setHue] = useState<number | undefined>(event?.hue);
  const [notes, setNotes] = useState(event?.notes ?? "");

  const autoHue = courseId ? (courseHues(courses).get(courseId) ?? EVENT_HUE) : EVENT_HUE;
  const missing =
    !title.trim() ? "Give it a name."
    : !day ? "Pick a day."
    : !allDay && (!isTime(from) || !isTime(to)) ? "Set a start and end time."
    : !allDay && toMinutes(to) <= toMinutes(from) ? "It has to end after it starts."
    : repeat && until && until < day ? "The last day can't be before the first."
    : null;

  const save = () => {
    if (missing) return;
    const draft: Omit<CalendarEvent, "id"> = {
      title: title.trim(),
      date: day,
      start: allDay ? undefined : from,
      end: allDay ? undefined : to,
      repeat: repeat || undefined,
      until: repeat && until ? until : undefined,
      skip: repeat ? event?.skip : undefined,
      courseId: courseId || undefined,
      hue,
      notes: notes.trim() || undefined,
    };
    if (event) store.updateEvent(event.id, draft);
    else store.addEvent(Object.fromEntries(Object.entries(draft).filter(([, v]) => v !== undefined)) as Omit<CalendarEvent, "id">);
    onClose();
  };

  return (
    <Modal
      title={event ? "Edit event" : "New event"}
      subtitle={event?.repeat ? "Changes apply to every time it repeats." : undefined}
      onClose={onClose}
      footer={
        <>
          {event && (
            <div className="mr-auto flex gap-2">
              {event.repeat && (
                <Button variant="danger" onClick={() => (offerUndo(`Deleted ${event.title} that day`, store.deleteEvent(event.id, date)), onClose())}>
                  Delete this day
                </Button>
              )}
              <Button variant="danger" onClick={() => (offerUndo(`Deleted ${event.title}`, store.deleteEvent(event.id)), onClose())}>
                <Trash2 className="size-4" />
                {event.repeat ? "All" : "Delete"}
              </Button>
            </div>
          )}
          {missing && <span className="text-xs text-ink-faint">{missing}</span>}
          <Button variant="primary" disabled={Boolean(missing)} onClick={save}>
            {event ? "Save" : "Add event"}
          </Button>
        </>
      }
    >
      <form className="space-y-4" onSubmit={(e) => (e.preventDefault(), save())}>
        <Field label="Name">
          <Input autoFocus={!event} value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} placeholder="Soccer practice" />
        </Field>
        <div className="grid grid-cols-[1fr_auto] items-end gap-3">
          <Field label={repeat ? "Starts on" : "Day"}>
            <Input type="date" value={day} onChange={(e) => setDay(e.target.value)} />
          </Field>
          <label className="flex h-9 items-center gap-2 text-sm text-ink">
            <input type="checkbox" checked={allDay} onChange={(e) => setAllDay(e.target.checked)} className="size-4 accent-[var(--accent)]" />
            All day
          </label>
        </div>
        {!allDay && (
          <div className="grid grid-cols-2 gap-3">
            <Field label="From">
              <Input type="time" step={300} value={from} onChange={(e) => setFrom(e.target.value)} />
            </Field>
            <Field label="To">
              <Input type="time" step={300} value={to} onChange={(e) => setTo(e.target.value)} />
            </Field>
          </div>
        )}
        <div className="grid grid-cols-2 gap-3">
          <Field label="Repeats">
            <select value={repeat} onChange={(e) => setRepeat(e.target.value as typeof repeat)} className={inputClass}>
              <option value="">Doesn&apos;t repeat</option>
              <option value="daily">Every day</option>
              <option value="weekly">Every week</option>
            </select>
          </Field>
          {repeat && (
            <Field label="Until" hint="Leave empty to keep going">
              <Input type="date" value={until} min={day} onChange={(e) => setUntil(e.target.value)} />
            </Field>
          )}
        </div>
        <Field label="Class" hint="Optional: a review session, tutoring, a club for that class">
          <select value={courseId} onChange={(e) => setCourseId(e.target.value)} className={inputClass}>
            <option value="">None</option>
            {courses.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </Field>
        <div>
          <span className="mb-1.5 block text-[13px] font-medium text-ink-soft">Color</span>
          <Swatches value={hue} onChange={setHue} auto={autoHue} />
        </div>
        <Field label="Notes">
          <textarea
            value={notes}
            maxLength={1000}
            rows={2}
            onChange={(e) => setNotes(e.target.value)}
            className={cx(inputClass, "h-auto py-2")}
            placeholder="Where, what to bring…"
          />
        </Field>
      </form>
    </Modal>
  );
}

// ---------- planned study time ----------

const LENGTHS = [15, 30, 45, 60, 75, 90, 120, 150, 180];

export function StudyModal({ block, date, start, onClose }: {
  block: StudyBlock | null;
  date: string;
  start?: number;
  onClose: () => void;
}) {
  const store = useStore();
  const courses = store.state.courses;
  const [courseId, setCourseId] = useState(block?.courseId ?? courses[0]?.id ?? "");
  const [day, setDay] = useState(block?.date ?? date);
  const [from, setFrom] = useState(block?.start ?? toTime(start ?? 16 * 60));
  const [minutes, setMinutes] = useState(block?.minutes ?? 45);
  const name = courses.find((c) => c.id === courseId)?.name ?? "";
  const missing = !courseId ? "Pick a class." : !day ? "Pick a day." : !isTime(from) ? "Set a start time." : null;

  const save = () => {
    if (missing) return;
    const draft = { courseId, date: day, start: from, minutes };
    if (block) store.updateStudyBlock(block.id, draft);
    else store.addStudyBlocks([draft]);
    onClose();
  };

  return (
    <Modal
      title={block ? `Study ${name}` : "Plan study time"}
      subtitle={block ? `${formatTime(block.start)}, ${minutes} min` : undefined}
      onClose={onClose}
      footer={
        <>
          {block && (
            <Button variant="danger" className="mr-auto" onClick={() => (offerUndo(`Deleted study time for ${name}`, store.deleteStudyBlock(block.id)), onClose())}>
              <Trash2 className="size-4" />
              Delete
            </Button>
          )}
          {missing && <span className="text-xs text-ink-faint">{missing}</span>}
          <Button variant="primary" disabled={Boolean(missing)} onClick={save}>
            {block ? "Save" : "Add"}
          </Button>
        </>
      }
    >
      <form className="space-y-4" onSubmit={(e) => (e.preventDefault(), save())}>
        <Field label="Class">
          <select value={courseId} onChange={(e) => setCourseId(e.target.value)} className={inputClass}>
            {courses.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </Field>
        <div className="grid grid-cols-3 gap-3">
          <Field label="Day" className="col-span-3 sm:col-span-1">
            <Input type="date" value={day} onChange={(e) => setDay(e.target.value)} />
          </Field>
          <Field label="Starts" className="col-span-3 sm:col-span-1">
            <Input type="time" step={300} value={from} onChange={(e) => setFrom(e.target.value)} />
          </Field>
          <Field label="For" className="col-span-3 sm:col-span-1">
            <select value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} className={inputClass}>
              {[...new Set([...LENGTHS, minutes])].sort((a, b) => a - b).map((m) => (
                <option key={m} value={m}>{m < 60 ? `${m} min` : `${Math.floor(m / 60)} hr${m % 60 ? ` ${m % 60} min` : ""}`}</option>
              ))}
            </select>
          </Field>
        </div>
      </form>
    </Modal>
  );
}

// ---------- plan the week ----------

export function PlanModal({ budget, setBudget, allocations, minutesLeft, replacing, onPlan, onClose }: {
  /** Study hours a week, and how they're shared between classes. */
  budget: number;
  setBudget: (hours: number) => void;
  allocations: StudyAllocation[];
  /** Study time still to place this week. */
  minutesLeft: number;
  /** Study blocks already planned for the rest of the week, replaced by a new plan. */
  replacing: number;
  onPlan: (window: { start: number; end: number }, prep: boolean) => number;
  onClose: () => void;
}) {
  const [from, setFrom] = useState(prefs().earliestStudy ?? "16:00");
  const [to, setTo] = useState("21:30");
  const [prep, setPrep] = useState(true);
  const [done, setDone] = useState<number | null>(null);
  const ok = isTime(from) && isTime(to) && toMinutes(to) - toMinutes(from) >= 60;
  const { state } = useStore();
  const hues = courseHues(state.courses);
  const pill = "press bg-card !rounded-full px-4 py-2 font-semibold ring-1 ring-line";
  const most = Math.max(0.5, ...allocations.map((a) => a.hours));
  if (done !== null) {
    return (
      <Modal poster title="Plan my study time" onClose={onClose} footer={<Button variant="primary" onClick={onClose}>Done</Button>}>
        <p className="text-[16px] text-ink">
          {done > 0
            ? `Added ${done} study ${done === 1 ? "block" : "blocks"} around everything else. Tap one to change it.`
            : "There wasn't any free time left in that window this week. Try a wider window."}
        </p>
      </Modal>
    );
  }
  return (
    <Modal
      poster
      title="Plan my study time"
      subtitle="Finds free time around school, practice and the rest."
      onClose={onClose}
      footer={
        <Button variant="primary" className="h-12 w-full !rounded-full text-[16px]" disabled={!ok || (minutesLeft <= 0 && !prep)} onClick={() => setDone(onPlan({ start: toMinutes(from), end: toMinutes(to) }, prep))}>
          {replacing > 0 ? "Plan my week again" : "Plan my week"}
        </Button>
      }
    >
      <div className="text-center">
        <p className="flex items-baseline justify-center gap-2">
          <AnimatedNumber value={budget} decimals={0} className="poster text-[76px] leading-none" />
          <span className="text-[17px] font-semibold">hours a week</span>
        </p>
        <input
          type="range" min={2} max={40} step={1} value={budget} onChange={(e) => setBudget(Number(e.target.value))}
          className="budget mt-1 w-full" style={{ "--p": (budget - 2) / 38 } as CSSProperties} aria-label="Study hours a week" aria-valuetext={`${budget} hours a week`}
        />
      </div>
      {/* Who gets the hours: the classes that need them most. */}
      <ul className="mt-4 space-y-2.5">
        {allocations.map((a) => (
          <li key={a.courseId} className="grid grid-cols-[minmax(0,9rem)_minmax(0,1fr)_3rem] items-center gap-3 text-[15px]">
            <span className="whole font-medium leading-snug">{a.courseName}</span>
            <span className="h-2.5 overflow-hidden rounded-full bg-track">
              <span className="cal-tint block h-full rounded-full transition-[width] duration-500 [transition-timing-function:var(--ease-out)]"
                style={{ "--h": hues.get(a.courseId) ?? EVENT_HUE, width: `${(a.hours / most) * 100}%`, background: "var(--cal-dot)" } as CSSProperties} />
            </span>
            <span className="text-right font-semibold tabular-nums"><AnimatedNumber value={a.hours} decimals={a.hours % 1 ? 1 : 0} suffix="h" /></span>
          </li>
        ))}
      </ul>
      <div className="mt-6 divide-y-2 divide-line border-y-2 border-line text-[16px]">
        <div className="flex items-center justify-between gap-3 py-3">
          <span className="font-semibold">Between</span>
          <span className="flex items-center gap-2">
            <TimeTap label="Earliest" value={from} onChange={setFrom} className={pill} />
            <span className="text-ink-soft">and</span>
            <TimeTap label="Latest" value={to} onChange={setTo} className={pill} />
          </span>
        </div>
        <label className="flex cursor-pointer items-center justify-between gap-3 py-3">
          <span>
            <span className="block font-semibold">Start early on tests</span>
            <span className="block text-[14px] text-ink-soft">A little each day before one, not one long night.</span>
          </span>
          <input type="checkbox" role="switch" checked={prep} onChange={(e) => setPrep(e.target.checked)} />
        </label>
      </div>
      {!ok && <p className="mt-2 text-[14px] text-bad">Leave at least an hour between them.</p>}
      {replacing > 0 && (
        <p className="mt-3 text-[14px] text-ink-soft">
          Replaces the {replacing} study {replacing === 1 ? "block" : "blocks"} already on your calendar later this week.
        </p>
      )}
    </Modal>
  );
}

// ---------- class colors ----------

export function ColorsModal({ onClose }: { onClose: () => void }) {
  const store = useStore();
  const courses = store.state.courses;
  return (
    <Modal title="Class colors" subtitle="Used on the calendar and your class cards." onClose={onClose} footer={<Button variant="primary" onClick={onClose}>Done</Button>}>
      <ul className="space-y-5">
        {courses.map((c, i) => (
          <li key={c.id}>
            <p className="whole mb-2 text-[15px] font-semibold">{c.name}</p>
            <Swatches value={c.hue} auto={defaultHue(i)} onChange={(h) => store.updateCourse(c.id, { hue: h })} />
          </li>
        ))}
      </ul>
    </Modal>
  );
}

// ---------- Google and Apple Calendar ----------

type Link = { url: string | null; loading: boolean; error: string | null };

export function SyncModal({ onClose }: { onClose: () => void }) {
  const { state } = useStore();
  const account = useAccount();
  const signedIn = Boolean(account.user);
  const [link, setLink] = useState<Link>({ url: null, loading: signedIn, error: null });
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!signedIn) return;
    let gone = false;
    fetch("/api/calendar/link")
      .then((r) => r.json())
      .then((d: { token?: string | null }) => !gone && setLink({ url: d.token ? feedUrl(d.token) : null, loading: false, error: null }))
      .catch(() => !gone && setLink({ url: null, loading: false, error: "Couldn't check your calendar link." }));
    return () => {
      gone = true;
    };
  }, [signedIn]);

  const call = async (method: "POST" | "DELETE") => {
    setLink((l) => ({ ...l, loading: true, error: null }));
    try {
      const r = await fetch("/api/calendar/link", { method });
      const d = (await r.json()) as { token?: string | null; error?: string };
      if (!r.ok) throw new Error(d.error);
      setLink({ url: d.token ? feedUrl(d.token) : null, loading: false, error: null });
    } catch (e) {
      setLink((l) => ({ ...l, loading: false, error: e instanceof Error && e.message ? e.message : "That didn't work. Try again." }));
    }
  };

  const download = () => {
    const blob = new Blob([toIcs(state, new Date())], { type: "text/calendar" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "gradepace.ics";
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  const copy = async () => {
    if (!link.url) return;
    await navigator.clipboard.writeText(link.url);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <Modal title="Google & Apple Calendar" onClose={onClose} footer={<Button onClick={onClose}>Close</Button>}>
      <div className="space-y-5">
        <ConnectCalendar signedIn={signedIn} />
        <section className="border-t border-line-soft pt-4">
          <h3 className="text-[15px] font-semibold">Show GradePace in your calendar</h3>
          {!signedIn ? (
            <p className="mt-1 text-sm text-ink-soft">
              Sign in to get a private link your calendar app follows, so new assignments, events and study time show up there on their own.
            </p>
          ) : link.url ? (
            <>
              <p className="mt-1 text-sm text-ink-soft">
                Your calendar app checks this link for changes. Google updates it every several hours; Apple lets you pick how often.
                Keep it private: anyone with it can see your calendar.
              </p>
              <div className="mt-3 flex gap-2">
                <Input readOnly value={link.url} onFocus={(e) => e.target.select()} className="font-mono text-xs" aria-label="Calendar link" />
                <Button onClick={copy} aria-label="Copy link">
                  {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
                </Button>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <a
                  href={link.url.replace(/^https?:/, "webcal:")}
                  className="press inline-flex h-10 items-center gap-1.5 rounded-lg bg-accent px-4 text-sm font-medium text-on-accent hover:bg-accent-strong"
                >
                  <Link2 className="size-4" />
                  Open in Apple Calendar
                </a>
                <a
                  href={`https://calendar.google.com/calendar/r?cid=${encodeURIComponent(link.url.replace(/^https?:/, "webcal:"))}`}
                  target="_blank"
                  rel="noreferrer"
                  className="press inline-flex h-10 items-center gap-1.5 rounded-lg border border-line bg-card px-4 text-sm font-medium text-ink hover:bg-line-soft"
                >
                  <Link2 className="size-4" />
                  Add to Google Calendar
                </a>
              </div>
              <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[13px]">
                <button type="button" disabled={link.loading} onClick={() => call("POST")} className="inline-flex items-center gap-1 text-ink-soft hover:text-ink">
                  <RefreshCw className="size-3.5" />
                  New link (the old one stops working)
                </button>
                <button type="button" disabled={link.loading} onClick={() => call("DELETE")} className="text-bad hover:underline">
                  Turn off
                </button>
              </div>
            </>
          ) : (
            <>
              <p className="mt-1 text-sm text-ink-soft">
                Make a private link your calendar app follows, so new assignments, events and study time show up there on their own.
              </p>
              <Button variant="primary" className="mt-3" disabled={link.loading} onClick={() => call("POST")}>
                <Link2 className="size-4" />
                {link.loading ? "Working…" : "Make my calendar link"}
              </Button>
            </>
          )}
          {link.error && <p className="mt-2 text-sm text-bad">{link.error}</p>}
        </section>
        <section className="border-t border-line-soft pt-4">
          <h3 className="text-[15px] font-semibold">Or add a one-time copy</h3>
          <p className="mt-1 text-sm text-ink-soft">
            A calendar file with everything on it now. Open it to add it to Apple Calendar, or import it in Google Calendar (Settings, Import). It won&apos;t update later.
          </p>
          <Button className="mt-3" onClick={download}>
            <Download className="size-4" />
            Download calendar file
          </Button>
        </section>
      </div>
    </Modal>
  );
}

const feedUrl = (token: string) => `${window.location.origin}/api/calendar/feed/${token}`;

const PROVIDER_NAME: Record<Provider, string> = { google: "Google Calendar", apple: "Apple Calendar", outlook: "Outlook" };

function ago(ms: number | undefined): string {
  if (!ms) return "";
  const min = Math.round((Date.now() - ms) / 60000);
  return min < 1 ? "just now" : min < 60 ? `${min} min ago` : `${Math.round(min / 60)} hr ago`;
}

/** Bring your Google (or Apple / Outlook) calendar into GradePace: read-only, and planned around. */
function ConnectCalendar({ signedIn }: { signedIn: boolean }) {
  const account = useAccount();
  const cal = useExternalCalendar(signedIn, account.user?.email);
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async (f: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await f();
      setUrl("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "That didn't work. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section>
      <h3 className="text-[15px] font-semibold">Show your Google Calendar here</h3>
      {!signedIn ? (
        <p className="mt-1 text-sm text-ink-soft">
          Sign in to see your Google Calendar events inside GradePace, so study time is planned around practices, work and plans.
        </p>
      ) : cal.status === "on" || (cal.status === "error" && cal.provider) ? (
        <>
          <p className="mt-1 flex items-start gap-2 text-sm">
            <CalendarDays className="mt-0.5 size-4 shrink-0 text-accent-ink" />
            <span>
              Showing <b className="font-semibold">{cal.name || PROVIDER_NAME[cal.provider ?? "google"]}</b>
              {cal.fetchedAt ? <span className="text-ink-soft"> · updated {ago(cal.fetchedAt)}</span> : null}
              <span className="block text-ink-soft">
                Its events appear on your calendar and count as busy when GradePace plans study time. Change them in {PROVIDER_NAME[cal.provider ?? "google"]}; GradePace only reads them.
              </span>
            </span>
          </p>
          {(error ?? cal.error) && <p role={error ? "alert" : undefined} className={cx("mt-2 text-sm", error ? "text-bad" : "text-warn")}>{error ?? cal.error}</p>}
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[13px]">
            <button type="button" disabled={busy} onClick={() => run(() => refreshExternalCalendar(true))} className="inline-flex items-center gap-1 text-ink-soft hover:text-ink">
              <RefreshCw className={cx("size-3.5", busy && "animate-spin")} />
              Update now
            </button>
            <button type="button" disabled={busy} onClick={() => run(disconnectExternalCalendar)} className="inline-flex items-center gap-1 text-bad hover:underline">
              <Unlink className="size-3.5" />
              Disconnect
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="mt-1 text-sm text-ink-soft">
            See your Google Calendar events inside GradePace. Study time gets planned around them, and new events show up on their own.
          </p>
          <ol className="mt-3 list-decimal space-y-1 pl-5 text-sm text-ink-soft">
            <li>On a computer, open <b className="font-medium text-ink">calendar.google.com</b>. (The Google Calendar phone app doesn&apos;t show this.)</li>
            <li>Click the <b className="font-medium text-ink">gear</b>, then <b className="font-medium text-ink">Settings</b>.</li>
            <li>On the left, under <b className="font-medium text-ink">Settings for my calendars</b>, click your calendar.</li>
            <li>Scroll to <b className="font-medium text-ink">Integrate calendar</b> and copy <b className="font-medium text-ink">Secret address in iCal format</b>.</li>
            <li>Paste it below.</li>
          </ol>
          <form
            className="mt-3 flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (url.trim() && !busy) void run(() => connectExternalCalendar(url));
            }}
          >
            <Input
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://calendar.google.com/calendar/ical/…/basic.ics"
              autoComplete="off"
              spellCheck={false}
              aria-label="Secret address in iCal format"
              className="font-mono text-xs"
            />
            <Button type="submit" variant="primary" disabled={busy || !url.trim()}>
              {busy ? <Loader2 className="size-4 animate-spin" /> : <Link2 className="size-4" />}
              Connect
            </Button>
          </form>
          {error && <p role="alert" className="mt-2 text-sm text-bad">{error}</p>}
          <p className="mt-3 text-sm text-ink-soft">
            <b className="font-medium text-ink">School account?</b> If you don&apos;t see that address, your school may have turned it off. A personal Google Calendar will work.
          </p>
          <p className="mt-2 text-xs text-ink-faint">
            That address works like a password for your calendar, so keep it private. GradePace stores it encrypted, only reads from it, and you can disconnect any time.
            Apple or Outlook calendar? Paste its subscription link (it starts with webcal:// or https://) the same way.
          </p>
        </>
      )}
    </section>
  );
}

/** An event from your Google / Apple / Outlook calendar: details only, changed over there. */
export function ExternalEventModal({ item, provider, onClose }: {
  item: Extract<CalItem, { kind: "event" }>;
  provider?: Provider;
  onClose: () => void;
}) {
  const d = parseKey(item.date);
  const day = d.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });
  const time = item.start !== null && item.end !== null ? `${formatTime(toTime(item.start))} – ${formatTime(toTime(item.end))}` : "All day";
  const where = PROVIDER_NAME[provider ?? "google"];
  const open = provider === "google" || !provider
    ? `https://calendar.google.com/calendar/r/day/${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}`
    : null;
  return (
    <Modal
      title={item.title}
      subtitle={`From your ${where}`}
      onClose={onClose}
      footer={
        <>
          {open && (
            <a href={open} target="_blank" rel="noreferrer" className="press mr-auto inline-flex h-10 items-center gap-1.5 rounded-lg border border-line bg-card px-4 text-sm font-medium text-ink hover:bg-line-soft">
              <ExternalLink className="size-4" />
              Open in Google Calendar
            </a>
          )}
          <Button variant="primary" onClick={onClose}>Done</Button>
        </>
      }
    >
      <div className="space-y-2 text-[15px]">
        <p>{day}</p>
        <p className="text-ink-soft">{time}</p>
        {item.location && (
          <p className="flex items-start gap-1.5 text-ink-soft">
            <MapPin className="mt-0.5 size-4 shrink-0" />
            {item.location}
          </p>
        )}
        <p className="pt-2 text-sm text-ink-faint">
          {item.free ? "It's marked free, so study time can still go here." : "GradePace plans study time around this."} To change or delete it, do it in {where}; it updates here on its own.
        </p>
      </div>
    </Modal>
  );
}

/** Bring in a team, club or work schedule from another calendar (.ics). */
export function ImportModal({ onClose }: { onClose: () => void }) {
  const store = useStore();
  const [found, setFound] = useState<Omit<CalendarEvent, "id">[] | null>(null);
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [added, setAdded] = useState<number | null>(null);
  const read = async (file: File | undefined) => {
    setError("");
    if (!file) return;
    if (file.size > 2_000_000) return setError("That file is too big for a schedule. Try exporting a shorter date range.");
    const events = parseIcsEvents(await file.text());
    if (!events.length) return setError("No events found in that file. It should be an .ics calendar file.");
    setName(file.name);
    setFound(events);
  };
  const repeating = found?.filter((e) => e.repeat).length ?? 0;
  return (
    <Modal
      title="Import a schedule"
      subtitle="Practice, games, shifts or club meetings, so study time gets planned around them."
      onClose={onClose}
      footer={
        added !== null ? <Button variant="primary" onClick={onClose}>Done</Button>
          : found ? <>
            <Button variant="ghost" onClick={() => setFound(null)}>Back</Button>
            <Button variant="primary" onClick={() => { found.forEach((e) => store.addEvent(e)); setAdded(found.length); }}>Add {found.length} {found.length === 1 ? "event" : "events"}</Button>
          </> : undefined
      }
    >
      {added !== null ? (
        <p className="text-[15px]">Added {added} {added === 1 ? "event" : "events"} to your calendar. Repeating ones keep going on their own.</p>
      ) : found ? (
        <div className="space-y-3">
          <p className="text-sm text-ink-soft">{name}: {found.length} {found.length === 1 ? "event" : "events"}{repeating ? `, ${repeating} repeating` : ""}</p>
          <ul className="max-h-64 space-y-1 overflow-auto rounded-xl border border-line p-2">
            {found.slice(0, 60).map((e, i) => (
              <li key={i} className="flex justify-between gap-3 px-1.5 py-1 text-sm">
                <span className="whole min-w-0 font-medium">{e.title}</span>
                <span className="shrink-0 tabular text-ink-soft">
                  {parseKey(e.date).toLocaleDateString(undefined, { month: "short", day: "numeric" })}
                  {e.start ? ` · ${formatTime(e.start)}` : ""}{e.repeat ? ` · ${e.repeat}` : ""}
                </span>
              </li>
            ))}
          </ul>
          {found.length > 60 && <p className="text-xs text-ink-faint">And {found.length - 60} more.</p>}
        </div>
      ) : (
        <div className="space-y-3 text-[15px]">
          <p className="text-ink-soft">
            Most team apps and calendars can export or share an <b className="text-ink">.ics</b> file (look for &ldquo;Export&rdquo;, &ldquo;Subscribe&rdquo; or &ldquo;Add to calendar&rdquo;). Download it, then pick it here.
          </p>
          <label className="press flex h-24 cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl border-2 border-dashed border-line text-sm font-medium hover:bg-line-soft">
            <span>Choose an .ics file</span>
            <span className="text-xs font-normal text-ink-faint">Stays on your device until you add it</span>
            <input type="file" accept=".ics,text/calendar" className="sr-only" onChange={(e) => void read(e.target.files?.[0])} />
          </label>
          {error && <p role="alert" className="text-sm text-bad">{error}</p>}
        </div>
      )}
    </Modal>
  );
}
