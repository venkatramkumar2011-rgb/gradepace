"use client";

import { ChevronRight, Pencil } from "lucide-react";
import { useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { addDays, dateKey, daysBetween, parseKey } from "@/lib/calendar";
import { lateTodos, todosBetween, type Todo } from "@/lib/dayPlan";
import { percentToGpa } from "@/lib/gradeEngine";
import { averageHistory } from "@/lib/gradeHistory";
import { greeting } from "@/lib/greeting";
import { myName, nameUnknown } from "@/lib/name";
import { prefs } from "@/lib/prefs";
import { checkMinimum, cumulativeGpa, currentClasses, gpaOf } from "@/lib/school";
import { useStore } from "@/lib/store";
import { settingsOf } from "@/lib/types";
import { useShort } from "@/lib/useShort";
import { besideMoon, FitTitle, homeSize, HomeScene, NameTitle, useArcade } from "../scene/HomeScene";
import { useSize } from "../scene/useLive";
import { MissingCheck } from "../MissingCheck";
import { DemoBanner } from "../Onboarding";
import { TodoRow } from "../Todo";
import { AnimatedNumber, Modal, cx } from "../ui";
import { WeekCleared } from "../WeekCleared";
import type { ScreenProps } from "./types";

/** Hello, your classes in one picture, then the only list you need: what's due. */
export function HomeScreen(p: ScreenProps) {
  const { courses, requirements, summary } = p;
  const { state, now } = useStore();
  const avg = summary.averagePercent;
  const settings = settingsOf(state);
  const show = settings.gradeDisplay ?? "both";

  const today = dateKey(now);
  const history = useMemo(() => averageHistory(courses, today), [courses, today]);
  const [column, setColumn] = useState<HTMLElement | null>(null);
  const [asking, setAsking] = useState(false);
  const short = useShort();
  const arcade = useArcade(courses.map((c) => c.name), useSize(column).w);
  const size = homeSize(short, arcade.floors.length);
  // On a low screen hello and your name share one line.
  const oneLine = short !== null && short < 560;
  const room = short === null ? 1 : size.roof / 212;
  const inFinals = Boolean(settings.finalsStart && settings.finalsStart <= today && today <= (settings.finalsEnd ?? addDays(settings.finalsStart, 6)));
  const name = myName(settings);
  const hello = greeting(now, name, { finals: inFinals });

  const current = currentClasses(courses);
  const gpa = state.terms?.length ? cumulativeGpa(state.terms, current, settings) : gpaOf(current, settings);
  const minimum = checkMinimum(gpa, settings);

  return (
    <div>
      <HomeScene
        classes={courses.map((c) => {
          const now_ = requirements.get(c.id)!.currentGrade;
          return { id: c.id, name: c.name, gap: now_ === null ? null : now_ - c.targetGrade };
        })}
        arcade={arcade}
        history={history}
        average={avg}
        today={today}
        hidden={Boolean(settings.hideGrades)}
        column={column}
        size={size}
        onOpen={(courseId) => p.navigate({ screen: "course", courseId })}
      />
      <section ref={setColumn} className="pointer-events-none relative z-10 flex flex-col justify-between" style={{ height: size.h }}>
        <h1 className="rise text-ink">
          <span className="hello block max-w-3xl" style={{ "--beside-moon": besideMoon(size) } as CSSProperties}>
            {name && !oneLine ? <NameTitle hello={hello.slice(0, hello.lastIndexOf(name)).trim()} name={hello.slice(hello.lastIndexOf(name))} maxHeight={158 * room} />
              : <FitTitle text={hello} max={oneLine ? 76 : 148} maxHeight={(nameUnknown(settings) || avg === null ? 116 : 150) * room} />}
          </span>
          {nameUnknown(settings) ? (
            <button type="button" onClick={() => setAsking(true)} className="press pointer-events-auto mt-1 flex h-11 items-center gap-2 text-[17px] font-semibold tracking-[-0.01em]">
              What should we call you? <Pencil aria-hidden className="size-4" />
            </button>
          ) : avg === null && <span className="mt-2 block text-[17px] font-semibold tracking-[-0.01em]">Log a grade and the flowers start growing.</span>}
        </h1>
        <div className="rise" style={{ "--i": 3 } as CSSProperties}>
          {avg !== null && (
            <button type="button" onClick={() => p.openModal({ kind: "gpa" })} aria-label="Average and GPA details"
              className="press group pointer-events-auto -my-1 flex items-center gap-2 py-1 text-left">
              <span className="poster pv text-[34px] leading-none">
                {show !== "letter" && <AnimatedNumber value={avg} suffix="%" />}
                {show !== "percent" && <span className={cx(show === "both" && "ml-2 text-bloom")}>{percentToGpa(avg).letter}</span>}
              </span>
              {gpa && (
                <span className={cx("text-[16px] font-semibold", minimum && minimum.state !== "safe" ? (minimum.state === "below" ? "text-bad" : "text-warn") : "text-ink-soft")}>
                  <span className="pv"><AnimatedNumber value={gpa.unweighted} decimals={2} /></span> GPA{minimum && minimum.state !== "safe" && (minimum.state === "below" ? ", under your minimum" : ", near your minimum")}
                </span>
              )}
              <ChevronRight aria-hidden className="size-4 text-ink-faint transition-transform duration-200 group-hover:translate-x-0.5" />
            </button>
          )}
          <SchoolYearLine />
        </div>
      </section>

      {asking && <NameSheet onClose={() => setAsking(false)} />}
      <DemoBanner />
      <MissingCheck courses={courses} />
      <WeekCleared courses={courses} />
      <DueList {...p} today={today} />
    </div>
  );
}

const SHOWN = 5;

/** Everything due, soonest first: late, today, tomorrow, then the next three weeks. */
function DueList(p: ScreenProps & { today: string }) {
  const { today, courses } = p;
  const { state, now } = useStore();
  const [all, setAll] = useState(false);
  const tomorrow = addDays(today, 1);
  const list = todosBetween(courses, today, addDays(today, 21), now).filter((t) => !t.graded);
  // Checked off before you got here: gone from what's coming up. Checked off just now: stays, crossed out.
  const [gone] = useState(() => new Set(list.filter((t) => t.done).map((t) => t.key)));
  const late = lateTodos(courses, now);
  const soon = [{ title: "Today", items: list.filter((t) => t.date === today) }, { title: "Tomorrow", items: list.filter((t) => t.date === tomorrow) }];
  const coming = list.filter((t) => t.date > tomorrow && !gone.has(t.key));

  const canvasOnly = settingsOf(state).gradeEntry === "canvas";
  const open = (t: Todo, grading = false) => {
    const course = courses.find((c) => c.id === t.courseId);
    const assignment = course?.assignments.find((a) => a.id === t.assignmentId);
    if (!course || !assignment) return;
    if (canvasOnly && course.source?.kind === "canvas") p.navigate({ screen: "course", courseId: course.id });
    else p.openModal({ kind: "assignment", courseId: course.id, assignment, grading });
  };

  if (late.length + list.length === 0)
    return <p className="rise mt-8 text-[17px] text-ink-soft">Nothing due for the next three weeks. Enjoy it.</p>;
  // Side by side when there's room: what's due now, then what's coming.
  return (
    <div className="mx-auto mt-6 max-w-2xl space-y-9 rail:mx-0 rail:max-w-none min-[1100px]:grid min-[1100px]:grid-cols-2 min-[1100px]:items-start min-[1100px]:gap-14 min-[1100px]:space-y-0">
      <div className="space-y-9">
        {late.length > 0 && (
          <Group title="Late" tone="text-bad">
            {late.map((t) => <li key={t.key}><TodoRow todo={t} today={today} when={ago(daysBetween(t.date, today))} onOpen={() => open(t, true)} /></li>)}
          </Group>
        )}
        {soon.every((g) => g.items.length === 0) && <p className="rise text-[17px] text-ink-soft">Nothing due today or tomorrow.</p>}
        {soon.filter((g) => g.items.length > 0).map((g) => (
          <Group key={g.title} title={g.title} count={g.items.filter((t) => !t.done).length}>
            {g.items.map((t) => <li key={t.key}><TodoRow todo={t} today={today} onOpen={() => open(t)} /></li>)}
          </Group>
        ))}
      </div>
      {coming.length > 0 && (
        <Group title="Coming up">
          {(all ? coming : coming.slice(0, SHOWN)).map((t) => <li key={t.key}><TodoRow todo={t} today={today} when={dayName(t.date, today)} onOpen={() => open(t)} /></li>)}
          {coming.length > SHOWN && (
            <li>
              <button type="button" onClick={() => setAll((v) => !v)} className="press h-12 w-full text-left text-[16px] font-semibold text-accent-ink">
                {all ? "Show less" : `Show ${coming.length - SHOWN} more`}
              </button>
            </li>
          )}
        </Group>
      )}
    </div>
  );
}

function Group({ title, count, note, tone, children }: { title: string; count?: number; note?: string; tone?: string; children: ReactNode }) {
  return (
    <section className="rise" style={{ "--i": 1 } as CSSProperties} aria-label={title}>
      <h2 className={cx("poster flex items-baseline gap-2.5 text-[34px] leading-none", tone)}>
        {title}
        {count === 0 && <span className="swap-in font-sans text-[15px] font-semibold text-ok">All done</span>}
      </h2>
      {note && <p className="mt-1.5 text-[14px] text-ink-soft">{note}</p>}
      <ul className="arrive mt-3 divide-y-2 divide-line border-t-2 border-line">{children}</ul>
    </section>
  );
}

const ago = (days: number) => (days === 1 ? "Yesterday" : `${days} days ago`);
/** "Friday" this week, "Jan 8" after that. */
const dayName = (date: string, today: string) =>
  parseKey(date).toLocaleDateString(undefined, daysBetween(today, date) < 7 ? { weekday: "long" } : { month: "short", day: "numeric" });

/** One question, one answer. */
function NameSheet({ onClose }: { onClose: () => void }) {
  const { setSettings } = useStore();
  const [name, setName] = useState("");
  const done = (v: string) => {
    setSettings({ name: v.replace(/\s+/g, " ").trim() });
    onClose();
  };
  return (
    <Modal poster title="What should we call you?" onClose={onClose}>
      <form className="mx-auto max-w-sm pb-2 text-center" onSubmit={(e) => {
        e.preventDefault();
        if (name.trim()) done(name);
      }}>
        <input autoFocus value={name} onChange={(e) => setName(e.target.value)} maxLength={24} autoComplete="given-name" aria-label="Your name" placeholder="Your name"
          className="w-full border-0 border-b-2 border-line bg-transparent pb-1.5 text-center text-[28px] font-semibold tracking-[-0.02em] text-ink outline-none placeholder:text-ink-faint/60 focus:border-ink" />
        <button type="submit" disabled={!name.trim()} className="press sun-button mt-6 h-14 w-full rounded-full text-[17px] font-semibold disabled:opacity-45">That&apos;s me</button>
        <button type="button" onClick={() => done("")} className="press mt-1 h-11 px-4 text-[15px] font-medium text-ink-soft">I&apos;d rather not say</button>
      </form>
    </Modal>
  );
}

/** "Finals start in 12 days. 5 weeks left this term." from the dates in Settings. */
function SchoolYearLine() {
  const s = prefs();
  const today = dateKey(new Date());
  const parts: string[] = [];
  if (s.finalsStart && s.finalsStart >= today) {
    const d = daysBetween(today, s.finalsStart);
    parts.push(d === 0 ? "Finals start today." : `Finals start in ${d} day${d === 1 ? "" : "s"}.`);
  } else if (s.finalsStart && s.finalsEnd && today <= s.finalsEnd) parts.push("It's finals week. You've got this.");
  if (s.termEnd && s.termEnd >= today && (!s.termStart || s.termStart <= today)) {
    const d = daysBetween(today, s.termEnd);
    parts.push(d < 14 ? `${d} day${d === 1 ? "" : "s"} left this term.` : `${Math.round(d / 7)} weeks left this term.`);
  }
  if (parts.length === 0) return null;
  return <p className="text-sm text-ink-soft">{parts.join(" ")}</p>;
}
