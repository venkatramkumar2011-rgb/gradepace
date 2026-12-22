"use client";

import { ChevronRight } from "lucide-react";
import { useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { addDays, dateKey, daysBetween, parseKey } from "@/lib/calendar";
import { lateTodos, todosBetween, type Todo } from "@/lib/dayPlan";
import { percentToGpa, type TargetRequirements } from "@/lib/gradeEngine";
import { averageHistory } from "@/lib/gradeHistory";
import { prefs } from "@/lib/prefs";
import { checkMinimum, cumulativeGpa, currentClasses, gpaOf } from "@/lib/school";
import { useStore } from "@/lib/store";
import { settingsOf } from "@/lib/types";
import { FitTitle, HOME, HomeScene } from "../scene/HomeScene";
import { TodoRow } from "../Todo";
import { AnimatedNumber, cx } from "../ui";
import { WeekCleared } from "../WeekCleared";
import type { ScreenProps } from "./types";

/** Where you stand, in one sentence and one picture, then the only list you need: what's due. */
export function HomeScreen(p: ScreenProps) {
  const { courses, requirements, summary } = p;
  const { state, now } = useStore();
  const avg = summary.averagePercent;
  const settings = settingsOf(state);
  const show = settings.gradeDisplay ?? "both";

  // The class that most needs attention: out of reach first, then the biggest stretch.
  const rank = { IMPOSSIBLE: 0, STRETCH: 1, ON_TRACK: 2 } as const;
  const focus = courses
    .map((c) => ({ c, r: requirements.get(c.id)! }))
    .filter(({ r }) => r.status !== "ON_TRACK")
    .sort((x, y) => rank[x.r.status] - rank[y.r.status] || y.r.gradeGap - x.r.gradeGap)[0];

  const today = dateKey(now);
  const history = useMemo(() => averageHistory(courses, today), [courses, today]);
  const [column, setColumn] = useState<HTMLElement | null>(null);
  const say = standing(focus && { name: focus.c.name, req: focus.r }, avg !== null, settings.gradeDecimals ?? 1, Boolean(settings.hideGrades));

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
        history={history}
        average={avg}
        today={today}
        hidden={Boolean(settings.hideGrades)}
        column={column}
        onOpen={(courseId) => p.navigate({ screen: "course", courseId })}
      />
      <section ref={setColumn} className="pointer-events-none relative z-10 flex flex-col justify-between" style={{ height: HOME.h }}>
        <h1 className="rise text-ink">
          <span className="block text-[17px] font-semibold leading-tight tracking-[-0.01em] sm:text-[22px]">{say.lead}</span>
          <span className="mt-1.5 block max-w-3xl"><FitTitle text={say.title} max={148} maxHeight={132} /></span>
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
  return (
    <div className="mx-auto mt-6 max-w-2xl space-y-9 lg:mx-0">
      {late.length > 0 && (
        <Group title="Late" tone="text-bad" note="Turned in? Check it off. Got it back? Tap to add the grade.">
          {late.map((t) => <li key={t.key}><TodoRow todo={t} today={today} when={ago(daysBetween(t.date, today))} onOpen={() => open(t, true)} /></li>)}
        </Group>
      )}
      {soon.every((g) => g.items.length === 0) && <p className="rise text-[17px] text-ink-soft">Nothing due today or tomorrow.</p>}
      {soon.filter((g) => g.items.length > 0).map((g) => (
        <Group key={g.title} title={g.title} count={g.items.filter((t) => !t.done).length}>
          {g.items.map((t) => <li key={t.key}><TodoRow todo={t} today={today} onOpen={() => open(t)} /></li>)}
        </Group>
      ))}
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

/** The one thing Home says first: the class that needs you most, as a short line and a big name. */
function standing(focus: { name: string; req: TargetRequirements } | undefined, graded: boolean, decimals: number, hidden: boolean): { lead: string; title: string } {
  if (!graded) return { lead: "Log a grade and the flowers start growing.", title: "Fresh start" };
  if (!focus) return { lead: "Every class is", title: "On track" };
  const { req, name } = focus;
  if (hidden) return { lead: "The one to work on is", title: name };
  if (req.status === "IMPOSSIBLE")
    return { lead: `The most you can finish with is ${req.maxAchievable.toFixed(decimals)}% in`, title: name };
  const behind = req.currentGrade === null ? 0 : req.targetGrade - req.currentGrade;
  if (behind < 0.05) return { lead: `Average ${req.requiredAverage!.toFixed(decimals)}% from here to keep your goal in`, title: name };
  const n = behind.toFixed(decimals);
  return { lead: `You're ${n} ${Number(n) === 1 ? "point" : "points"} behind in`, title: name };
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
