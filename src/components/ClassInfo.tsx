"use client";

import { Check, ChevronDown, Copy, ExternalLink, Plus, Trash2 } from "lucide-react";
import { useState, type ReactNode } from "react";
import { formatTime } from "@/lib/calendar";
import { LEVELS, normalizeUrl } from "@/lib/school";
import { courseFromTemplate, courseToTemplate, normalizeCode, type ClassTemplate } from "@/lib/share";
import { newId, useStore } from "@/lib/store";
import type { ClassLink, ClassMeeting, Course, Teacher } from "@/lib/types";
import { Button, Collapse, Field, IconButton, Modal, cx, inputClass } from "./ui";

const DAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function describeDays(m: ClassMeeting): string {
  const days = m.days.join(",") === "1,2,3,4,5" ? "Weekdays" : m.days.map((d) => DAY_SHORT[d]).join(", ");
  return m.dayType ? `${m.dayType} days · ${days}` : days;
}

/** Teacher, meeting times, links and notes for a class, under its grades. */
export function ClassInfoSection({ course, onEdit, onShare }: { course: Course; onEdit: () => void; onShare: () => void }) {
  const [open, setOpen] = useState(false);
  const t = course.teacher;
  const room = t?.room ? (/^\d/.test(t.room) ? `room ${t.room}` : t.room) : "";
  const line = [t?.name, room].filter(Boolean).join(", ") || (course.meetings?.length ? describeDays(course.meetings[0]) : "Teacher, room, times and links");
  const action = "press block w-full py-3 text-left text-[16px] font-semibold text-accent-ink";
  return (
    <section className="mt-10 border-t border-line pt-5" aria-label="Class info">
      <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)} className="flex w-full items-center justify-between gap-4 text-left">
        <span className="min-w-0 flex-1">
          <span className="display block text-[30px] leading-none">Class info</span>
          <span className="whole mt-1.5 block text-[15px] leading-snug text-ink-soft">{line}</span>
        </span>
        <ChevronDown aria-hidden className={cx("size-5 shrink-0 text-ink-faint transition-transform duration-200", open && "rotate-180")} />
      </button>
      <Collapse open={open}>
        <dl className="mt-3 divide-y-2 divide-line border-t-2 border-line text-[16px]">
          {course.level && <Fact name="Level">{LEVELS.find((l) => l.id === course.level)?.label}</Fact>}
          {course.meetings?.map((m) => (
            <Fact key={m.id} name={describeDays(m)}>{formatTime(m.start)} to {formatTime(m.end)}{m.room && m.room !== t?.room ? `, room ${m.room}` : ""}</Fact>
          ))}
          {t?.officeHours && <Fact name="Office hours">{t.officeHours}</Fact>}
          {t?.email && <Fact name="Email"><a href={`mailto:${t.email}`} className="text-accent-ink hover:underline">{t.email}</a></Fact>}
          {course.links?.map((l) => (
            <div key={l.id}>
              <a href={l.url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 py-3 font-semibold text-accent-ink hover:underline">
                <span className="whole min-w-0">{l.label}</span>
                <ExternalLink className="size-3.5 shrink-0 opacity-60" aria-hidden />
              </a>
            </div>
          ))}
          {course.notes && <div className="whitespace-pre-wrap py-3">{course.notes}</div>}
          <div><button type="button" onClick={onEdit} className={action}>Edit info</button></div>
          <div className="border-b-2 border-line"><button type="button" onClick={onShare} className={action}>Share this class&apos;s setup</button></div>
        </dl>
      </Collapse>
    </section>
  );
}

function Fact({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-3">
      <dt className="shrink-0 font-semibold">{name}</dt>
      <dd className="min-w-0 break-words text-right text-ink-soft">{children}</dd>
    </div>
  );
}

/** Edit teacher, meeting times, links and notes. */
export function ClassInfoModal({ courseId, onClose }: { courseId: string; onClose: () => void }) {
  const store = useStore();
  const course = store.state.courses.find((c) => c.id === courseId);
  const [teacher, setTeacher] = useState<Teacher>(course?.teacher ?? {});
  const [meetings, setMeetings] = useState<ClassMeeting[]>(course?.meetings ?? []);
  const [links, setLinks] = useState<(ClassLink & { raw?: string })[]>(course?.links ?? []);
  const [notes, setNotes] = useState(course?.notes ?? "");
  const rotation = !!store.state.settings?.rotationAnchor;
  if (!course) return null;

  const badLinks = links.filter((l) => !normalizeUrl(l.raw ?? l.url));
  const badMeetings = meetings.filter((m) => !m.days.length || m.end <= m.start);
  const save = () => {
    const t = Object.fromEntries(Object.entries(teacher).map(([k, v]) => [k, (v ?? "").trim()]).filter(([, v]) => v)) as Teacher;
    store.updateCourse(course.id, {
      ...course,
      teacher: Object.keys(t).length ? t : undefined,
      meetings: meetings.length ? meetings : undefined,
      links: links.length ? links.map((l) => ({ id: l.id, url: normalizeUrl(l.raw ?? l.url)!, label: l.label.trim() || new URL(normalizeUrl(l.raw ?? l.url)!).hostname })) : undefined,
      notes: notes.trim() || undefined,
    });
    onClose();
  };

  return (
    <Modal title={`${course.name} info`} subtitle="Only you see notes. Sharing a class shares the rest." onClose={onClose} wide
      footer={<>
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
        <Button variant="primary" disabled={badLinks.length > 0 || badMeetings.length > 0} onClick={save}>Save</Button>
      </>}>
      <div className="space-y-6">
        <fieldset className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <legend className="mb-2 text-sm font-semibold">Teacher</legend>
          <Field label="Name"><input className={inputClass} value={teacher.name ?? ""} onChange={(e) => setTeacher({ ...teacher, name: e.target.value })} placeholder="Ms. Ortiz" /></Field>
          <Field label="Email"><input type="email" className={inputClass} value={teacher.email ?? ""} onChange={(e) => setTeacher({ ...teacher, email: e.target.value })} /></Field>
          <Field label="Room"><input className={inputClass} value={teacher.room ?? ""} onChange={(e) => setTeacher({ ...teacher, room: e.target.value })} placeholder="204" /></Field>
          <Field label="Office hours"><input className={inputClass} value={teacher.officeHours ?? ""} onChange={(e) => setTeacher({ ...teacher, officeHours: e.target.value })} placeholder="Tue and Thu after school" /></Field>
        </fieldset>

        <fieldset>
          <legend className="mb-2 text-sm font-semibold">When class meets</legend>
          <p className="mb-3 text-xs text-ink-faint">
            Shows on your calendar, and study isn&apos;t planned over it.
            {rotation ? " Pick A or B for a rotating schedule." : " On a rotating A/B schedule? Set it up in Settings first."}
          </p>
          <ul className="space-y-3">
            {meetings.map((m, i) => (
              <li key={m.id} className="rounded-2xl border border-line p-3">
                <div className="grid max-w-md grid-cols-7 gap-1" role="group" aria-label={`Days for meeting ${i + 1}`}>
                  {DAY_SHORT.map((d, day) => {
                    const on = m.days.includes(day);
                    return (
                      <button key={d} type="button" aria-pressed={on}
                        onClick={() => setMeetings(meetings.map((x) => x.id === m.id ? { ...x, days: on ? x.days.filter((y) => y !== day) : [...x.days, day].sort() } : x))}
                        className={cx("press h-9 min-w-0 rounded-full text-xs font-medium ring-1", on ? "bg-ink text-paper ring-ink" : "text-ink-soft ring-line hover:bg-line-soft")}>
                        {d}
                      </button>
                    );
                  })}
                </div>
                <div className="mt-3 flex flex-wrap items-end gap-2">
                  <Field label="Starts"><input type="time" className={cx(inputClass, "w-32")} value={m.start} onChange={(e) => setMeetings(meetings.map((x) => x.id === m.id ? { ...x, start: e.target.value } : x))} /></Field>
                  <Field label="Ends"><input type="time" className={cx(inputClass, "w-32")} value={m.end} onChange={(e) => setMeetings(meetings.map((x) => x.id === m.id ? { ...x, end: e.target.value } : x))} /></Field>
                  {rotation && (
                    <Field label="Days">
                      <select className={cx(inputClass, "w-28")} value={m.dayType ?? ""} onChange={(e) => setMeetings(meetings.map((x) => x.id === m.id ? { ...x, dayType: (e.target.value || undefined) as ClassMeeting["dayType"] } : x))}>
                        <option value="">Every day</option><option value="A">A days</option><option value="B">B days</option>
                      </select>
                    </Field>
                  )}
                  <Field label="Room"><input className={cx(inputClass, "w-24")} value={m.room ?? ""} onChange={(e) => setMeetings(meetings.map((x) => x.id === m.id ? { ...x, room: e.target.value || undefined } : x))} /></Field>
                  <IconButton label={`Remove meeting ${i + 1}`} onClick={() => setMeetings(meetings.filter((x) => x.id !== m.id))}><Trash2 className="size-4" /></IconButton>
                </div>
                {(m.end <= m.start || !m.days.length) && <p className="mt-2 text-xs text-bad">Pick at least one day, and an end after the start.</p>}
              </li>
            ))}
          </ul>
          <Button variant="ghost" className="mt-2" onClick={() => setMeetings([...meetings, { id: newId(), days: [1, 2, 3, 4, 5], start: "08:00", end: "08:50" }])}>
            <Plus className="size-4" /> When it meets
          </Button>
        </fieldset>

        <fieldset>
          <legend className="mb-2 text-sm font-semibold">Links</legend>
          <ul className="space-y-2">
            {links.map((l, i) => {
              const bad = !normalizeUrl(l.raw ?? l.url);
              return (
                <li key={l.id} className="flex flex-wrap items-center gap-2">
                  <input className={cx(inputClass, "basis-32 flex-1")} placeholder="Study guide" aria-label={`Link ${i + 1} name`} value={l.label}
                    onChange={(e) => setLinks(links.map((x) => x.id === l.id ? { ...x, label: e.target.value } : x))} />
                  <input className={cx(inputClass, "basis-48 flex-[2]", bad && (l.raw ?? l.url) && "border-bad")} placeholder="quizlet.com/…" aria-label={`Link ${i + 1} address`}
                    aria-invalid={bad} value={l.raw ?? l.url}
                    onChange={(e) => setLinks(links.map((x) => x.id === l.id ? { ...x, raw: e.target.value } : x))} />
                  <IconButton label={`Remove link ${i + 1}`} onClick={() => setLinks(links.filter((x) => x.id !== l.id))}><Trash2 className="size-4" /></IconButton>
                </li>
              );
            })}
          </ul>
          <Button variant="ghost" className="mt-2" onClick={() => setLinks([...links, { id: newId(), label: "", url: "", raw: "" }])}>
            <Plus className="size-4" /> Link
          </Button>
        </fieldset>

        <Field label="Notes" hint="Just for you, never shared.">
          <textarea rows={4} className={cx(inputClass, "h-auto py-2")} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="What to bring, how the teacher grades, anything." />
        </Field>
      </div>
    </Modal>
  );
}

/** Makes a class code friends in the same class can start from. */
export function ShareClassModal({ courseId, onClose }: { courseId: string; onClose: () => void }) {
  const course = useStore().state.courses.find((c) => c.id === courseId);
  const [state, setState] = useState<{ code?: string; error?: string; busy?: boolean }>({});
  const [copied, setCopied] = useState(false);
  if (!course) return null;
  const make = async () => {
    setState({ busy: true });
    try {
      const res = await fetch("/api/share", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(courseToTemplate(course)) });
      const data = await res.json();
      setState(res.ok ? { code: data.code } : { error: data.error ?? "Couldn't make a code." });
    } catch {
      setState({ error: "You're offline. Try again when you're back online." });
    }
  };
  return (
    <Modal title={`Share ${course.name}`} subtitle="Friends in this class skip the setup." onClose={onClose}>
      <ul className="mb-4 space-y-1 text-sm text-ink-soft">
        <li className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-ok" />Categories, weights and assignments</li>
        <li className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-ok" />Teacher, meeting times and links</li>
        <li className="flex gap-2"><span aria-hidden className="mt-0.5 size-4 shrink-0 text-center text-ink-faint">×</span>Never your grades or notes</li>
      </ul>
      {state.code ? (
        <div className="rounded-2xl bg-accent-soft/50 p-5 text-center">
          <p className="text-[13px] text-ink-soft">Class code</p>
          <p className="mt-1 font-mono text-[40px] font-semibold tracking-[0.2em]" aria-live="polite">{state.code}</p>
          <p className="mt-1 text-xs text-ink-faint">Works for 60 days. Friends tap Add class, then Join with a code.</p>
          <Button className="mt-3" onClick={async () => { await navigator.clipboard?.writeText(state.code!); setCopied(true); }}>
            {copied ? <Check className="size-4" /> : <Copy className="size-4" />} {copied ? "Copied" : "Copy code"}
          </Button>
        </div>
      ) : (
        <>
          {state.error && <p className="mb-3 text-sm text-bad" role="alert">{state.error}</p>}
          <Button variant="primary" disabled={state.busy} onClick={make}>{state.busy ? "Making a code…" : "Make a class code"}</Button>
        </>
      )}
    </Modal>
  );
}

/** Start a class from a friend's code. */
export function JoinClassModal({ onClose, onJoined }: { onClose: () => void; onJoined: (id: string) => void }) {
  const store = useStore();
  const [raw, setRaw] = useState("");
  const [found, setFound] = useState<ClassTemplate | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const look = async () => {
    const code = normalizeCode(raw);
    if (!code) return setError("Class codes are 6 letters and numbers.");
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/share/${code}`);
      const data = await res.json();
      if (res.ok) setFound(data.template);
      else setError(data.error ?? "No class has that code.");
    } catch {
      setError("You're offline. Try again when you're back online.");
    }
    setBusy(false);
  };
  return (
    <Modal title="Join with a class code" subtitle="Start from a friend's setup. Your grades stay yours." onClose={onClose}
      footer={found ? <>
        <Button variant="ghost" onClick={() => setFound(null)}>Back</Button>
        <Button variant="primary" onClick={() => { onJoined(store.addCourse(courseFromTemplate(found, newId))); onClose(); }}>Add {found.name}</Button>
      </> : undefined}>
      {found ? (
        <div className="space-y-2">
          <p className="text-lg font-semibold">{found.name}</p>
          <p className="text-sm text-ink-soft">
            {found.categories.map((c) => `${c.name} ${c.weight}%`).join(" · ")}
          </p>
          <p className="text-sm text-ink-soft">{found.assignments.length} assignments{found.extras.teacher?.name ? ` · ${found.extras.teacher.name}` : ""}</p>
        </div>
      ) : (
        <form onSubmit={(e) => { e.preventDefault(); void look(); }} className="space-y-3">
          <Field label="Code">
            <input className={cx(inputClass, "h-12 font-mono text-xl uppercase tracking-[0.2em]")} value={raw} maxLength={9}
              autoCapitalize="characters" autoComplete="off" onChange={(e) => setRaw(e.target.value)} placeholder="ABC234" />
          </Field>
          {error && <p className="text-sm text-bad" role="alert">{error}</p>}
          <Button type="submit" variant="primary" disabled={busy}>{busy ? "Looking…" : "Find class"}</Button>
        </form>
      )}
    </Modal>
  );
}
