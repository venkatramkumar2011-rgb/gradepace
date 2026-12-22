"use client";

import { FinalsShortcut, GpaTile, PastDue, TodayPlan, WeekCleared } from "../HomeToday";
import { ArrowUpRight, Plus } from "lucide-react";
import { Fragment, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { describeDue, type TargetRequirements } from "@/lib/gradeEngine";
import { averageHistory } from "@/lib/gradeHistory";
import { FitTitle, HOME, HomeScene } from "../scene/HomeScene";
import { dueAcrossCourses } from "@/lib/insights";
import { useStore } from "@/lib/store";
import { homeCards, prefs } from "@/lib/prefs";
import { settingsOf, type HomeCardId } from "@/lib/types";
import { dateKey, daysBetween } from "@/lib/calendar";
import { percentToGpa } from "@/lib/gradeEngine";
import { RaysIcon } from "../symbols";
import { AnimatedNumber, Button, Menu, StatusBadge, cx, formatPct } from "../ui";
import type { ScreenProps } from "./types";

/** Where you stand, in one sentence, then every class as a big row you can open. */
export function HomeScreen(p: ScreenProps) {
  const { courses, requirements, summary, plan } = p;
  const avg = summary.averagePercent;
  const letter = avg === null ? null : percentToGpa(avg).letter;
  const settings = settingsOf(useStore().state);
  const show = settings.gradeDisplay ?? "both";
  const on = new Set(homeCards(settings).filter((c) => c.on).map((c) => c.id));
  const order = homeCards(settings).map((c) => c.id);

  // The class that most needs attention: out of reach first, then the biggest stretch.
  const rank = { IMPOSSIBLE: 0, STRETCH: 1, ON_TRACK: 2 } as const;
  const focus = courses
    .map((c) => ({ c, r: requirements.get(c.id)! }))
    .filter(({ r }) => r.status !== "ON_TRACK")
    .sort((x, y) => rank[x.r.status] - rank[y.r.status] || y.r.gradeGap - x.r.gradeGap)[0];

  const cards: Record<HomeCardId, ReactNode> = {
    today: todayCard(),
    tiles: tilesCard(),
    focus: focusCard(),
    finals: <FinalsShortcut onOpen={() => p.openModal({ kind: "finals" })} />,
    coming: <DueSoon {...p} />,
    classes: classesCard(),
  };

  const { now } = useStore();
  const today = dateKey(now);
  const history = useMemo(() => averageHistory(courses, today), [courses, today]);
  const [column, setColumn] = useState<HTMLElement | null>(null);
  const say = standing(focus && { name: focus.c.name, req: focus.r }, avg !== null, settings.gradeDecimals ?? 1, Boolean(settings.hideGrades));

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
        <div className="rise flex flex-wrap items-baseline gap-x-2.5" style={{ "--i": 3 } as CSSProperties}>
          {avg !== null && (
            <p className="pointer-events-auto flex items-baseline gap-2">
              <span className="poster pv text-[34px] leading-none">
                {show !== "letter" && <AnimatedNumber value={avg} suffix="%" />}
                {show !== "percent" && <span className={cx(show === "both" && "ml-2 text-bloom")}>{letter}</span>}
              </span>
              <span className="text-[15px] font-medium text-ink-soft">average today</span>
            </p>
          )}
          <SchoolYearLine />
        </div>
      </section>

      {order.filter((id) => on.has(id)).map((id) => <Fragment key={id}>{cards[id]}</Fragment>)}
    </div>
  );

  function todayCard() {
    return (
      <>
      <WeekCleared {...p} />
      <PastDue {...p} />
      <TodayPlan {...p} />
      </>
    );
  }

  function tilesCard() {
    return (
      <section className="rise mt-3 grid grid-cols-[auto_minmax(0,1fr)] gap-3" style={{ "--i": 1 } as CSSProperties}>
        <GpaTile onOpen={() => p.openModal({ kind: "gpa" })} fallback={summary.gpa} />
        <Budget budget={p.budget} onChange={p.setBudget} planned={plan.totalAllocated} onOpen={() => p.navigate({ screen: "week" })} />
      </section>
    );
  }

  function focusCard() {
    return (
      <button
        type="button"
        onClick={() => p.navigate({ screen: "focus" })}
        className="press rise group mt-3 flex w-full items-center gap-4 overflow-hidden focus-card rounded-[22px] px-5 py-4 text-left"
        style={{ "--i": 1 } as CSSProperties}
      >
        <RaysIcon className="size-11 shrink-0 text-[#ffd22e]" />
        <span className="min-w-0 flex-1">
          <span className="poster block text-[30px] leading-none">Lock in</span>
          <span className="mt-1 block text-[14px] opacity-85">Block TikTok, Instagram and the rest until you&apos;re done.</span>
        </span>
        <ArrowUpRight className="size-5 shrink-0 opacity-70 transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
      </button>
    );
  }

  function classesCard() {
    return (
      <section className="reveal mt-12">
        <div className="mb-4 flex items-end justify-between gap-3">
          <h2 className="poster text-[40px] leading-none sm:text-[52px]">Your classes</h2>
          <Menu
            label="Add coursework"
            items={p.addItems}
            trigger={({ open, toggle }) => (
              <Button size="sm" variant="secondary" aria-expanded={open} onClick={toggle}>
                <Plus className="size-3.5" />
                Add
              </Button>
            )}
          />
        </div>
        <ul className="divide-y-2 divide-line border-y-2 border-line">
          {courses.map((c, i) => {
            const r = requirements.get(c.id)!;
            const hours = plan.allocations.find((a) => a.courseId === c.id)?.hours ?? 0;
            return (
              <li key={c.id} className="rise" style={{ "--i": i + 2 } as CSSProperties}>
                <button
                  type="button"
                  onClick={() => p.navigate({ screen: "course", courseId: c.id })}
                  className="press group grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 py-4 text-left sm:grid-cols-[minmax(0,1fr)_auto_auto_auto] sm:py-5"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-[19px] font-semibold tracking-[-0.02em] sm:text-[22px]">{c.name}</span>
                    <span className="mt-1 flex items-center gap-2 text-[13px] text-ink-soft">
                      <StatusBadge status={r.status} />
                      <span>Now <span className="pv">{show !== "letter" && <AnimatedNumber value={r.currentGrade} suffix="%" />}{show !== "percent" && r.currentGrade !== null && ` ${percentToGpa(r.currentGrade).letter}`}</span></span>
                    </span>
                  </span>
                  <span className="text-right">
                    <span
                      className={cx(
                        "poster block text-[38px] leading-none sm:text-[48px]",
                        r.status === "IMPOSSIBLE" ? "text-bad" : r.status === "STRETCH" ? "text-warn" : "text-ok",
                      )}
                    >
                      {r.requiredAverage === null ? "Done" : formatPct(r.requiredAverage)}
                    </span>
                    <span className="mt-1 block text-xs text-ink-faint">needed</span>
                  </span>
                  <span className="hidden text-right sm:block">
                    <span className="poster block text-[38px] leading-none sm:text-[48px]">
                      {hours}
                    </span>
                    <span className="mt-1 block text-xs text-ink-faint">hrs this week</span>
                  </span>
                  <ArrowUpRight className="hidden size-5 text-ink-faint transition-transform duration-200 [transition-timing-function:var(--ease-out)] group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-ink sm:block" />
                </button>
              </li>
            );
          })}
        </ul>
      </section>
    );
  }
}

export function Budget({
  budget, onChange, planned, onOpen,
}: {
  budget: number;
  onChange: (hours: number) => void;
  planned: number;
  onOpen?: () => void;
}) {
  const fill = (budget - 5) / 35;
  return (
    <div className="min-w-0 surface px-4 py-4 sm:px-5">
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor="budget" className="text-[13px] text-ink-soft">
          Study budget
        </label>
        {onOpen && (
          <button type="button" onClick={onOpen} className="tap text-[13px] font-medium text-accent-ink hover:underline">
            See plan
          </button>
        )}
      </div>
      <div className="mt-1 flex items-baseline gap-2">
        <AnimatedNumber value={budget} decimals={0} className="poster text-[42px] leading-none sm:text-[48px]" />
        <span className="text-sm text-ink-soft">
          hrs/wk<span className="hidden sm:inline">{planned > 0 ? `, about ${(budget / 7).toFixed(1)} a day` : ""}</span>
        </span>
      </div>
      <input
        id="budget"
        type="range"
        min={5}
        max={40}
        step={1}
        value={budget}
        onChange={(e) => onChange(Number(e.target.value))}
        className="budget mt-2 w-full"
        style={{ "--p": fill } as CSSProperties}
        aria-valuetext={`${budget} hours a week`}
      />
    </div>
  );
}

/** Everything due in the next two weeks, from every class, in one list. */
function DueSoon(p: ScreenProps) {
  const { now } = useStore();
  const [all, setAll] = useState(false);
  // Past-due work and today/tomorrow already sit at the top of Home.
  const items = dueAcrossCourses(p.courses, now).filter((u) => (u.daysUntil as number) >= 2);
  if (items.length === 0) return null;
  const shown = all ? items : items.slice(0, 5);
  return (
    <section className="reveal mt-12">
      <h2 className="poster mb-4 text-[40px] leading-none sm:text-[52px]">
        Coming up <AnimatedNumber value={items.length} decimals={0} className="text-ink-faint" />
      </h2>
      <ul className="arrive divide-y-2 divide-line border-y-2 border-line">
        {shown.map((u) => {
          const d = u.daysUntil as number;
          return (
            <li key={u.assignment.id}>
              <button
                type="button"
                onClick={() => p.navigate({ screen: "course", courseId: u.courseId })}
                className="group grid w-full grid-cols-[5.5rem_minmax(0,1fr)_auto] items-center gap-3 py-3 text-left transition-colors hover:bg-card/60"
              >
                <span
                  className={cx(
                    "text-[14px] font-semibold first-letter:uppercase",
                    d < 0 ? "text-bad" : d <= 2 ? "text-warn" : "text-ink-faint",
                  )}
                >
                  {describeDue(d).replace(/^due /, "")}
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-[17px] font-semibold tracking-[-0.01em]">{u.assignment.title}</span>
                  <span className="block truncate text-[14px] text-ink-soft">{u.courseName}</span>
                </span>
                <span className="poster text-right text-[24px] leading-none" title="Share of your final grade">
                  {u.weight < 1 ? u.weight.toFixed(1) : Math.round(u.weight * 10) / 10}%
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {items.length > 5 && (
        <button
          type="button"
          onClick={() => setAll((v) => !v)}
          className="tap mt-3 text-[15px] font-semibold text-accent-ink hover:underline"
        >
          {all ? "Show less" : `Show ${items.length - 5} more`}
        </button>
      )}
    </section>
  );
}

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
