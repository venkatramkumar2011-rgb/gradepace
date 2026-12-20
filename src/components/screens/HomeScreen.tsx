"use client";

import { FinalsShortcut, GpaTile, PastDue, TodayPlan, WeekCleared } from "../HomeToday";
import { Lean } from "../Lean";
import { ArrowUpRight, Plus, ShieldCheck } from "lucide-react";
import { Fragment, useState, type CSSProperties, type ReactNode } from "react";
import { describeDue } from "@/lib/gradeEngine";
import { dueAcrossCourses } from "@/lib/insights";
import { useStore } from "@/lib/store";
import { homeCards, prefs } from "@/lib/prefs";
import { settingsOf, type HomeCardId } from "@/lib/types";
import { dateKey, daysBetween } from "@/lib/calendar";
import { percentToGpa } from "@/lib/gradeEngine";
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

  return (
    <div className="pt-4 sm:pt-10">
      <section className="rise">
        <h1 className="display max-w-4xl text-balance text-[40px] leading-[1.06] sm:text-[66px]"><Lean>
          {avg === null ? (
            "No grades logged yet."
          ) : (
            <>
              You&apos;re averaging{" "}
              {show !== "letter" && (
                <span className="display-em pv text-accent-ink">
                  <AnimatedNumber value={avg} suffix="%" />
                </span>
              )}
              {show === "letter" ? <span className="display-em pv text-accent-ink">{letter}</span> : show === "both" && <span className="pv text-ink-faint"> {letter}</span>}
            </>
          )}
        </Lean></h1>
        <p className="mt-4 max-w-2xl text-pretty text-lg text-ink-soft sm:text-xl">
          {!focus ? (
            "Every class is on track. Keep it rolling."
          ) : focus.r.status === "IMPOSSIBLE" ? (
            <>
              {focus.c.name}&apos;s {formatPct(focus.c.targetGrade, 0)} target is{" "}
              <span className="font-medium text-bad">out of reach</span>.
            </>
          ) : (
            <>
              {focus.c.name} needs{" "}
              <span className="font-medium text-warn">
                <AnimatedNumber value={focus.r.requiredAverage} suffix="%" />
              </span>{" "}
              on what&apos;s left.
            </>
          )}
        </p>
        <SchoolYearLine />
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
        className="press rise focus-cta group mt-3 flex w-full items-center gap-4 overflow-hidden rounded-[22px] px-5 py-4 text-left"
        style={{ "--i": 1 } as CSSProperties}
      >
        <span className="focus-cta-sun grid size-11 shrink-0 place-items-center rounded-full">
          <ShieldCheck className="size-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold text-ink">Lock in for a study session</span>
          <span className="block text-sm text-ink-soft">Block TikTok, Instagram and the rest until you&apos;re done.</span>
        </span>
        <ArrowUpRight className="size-5 shrink-0 text-ink-faint transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
      </button>
    );
  }

  function classesCard() {
    return (
      <section className="mt-12">
        <div className="mb-4 flex items-end justify-between gap-3">
          <h2 className="text-[26px] font-semibold tracking-[-0.035em]">Your classes</h2>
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
        <ul className="space-y-2.5">
          {courses.map((c, i) => {
            const r = requirements.get(c.id)!;
            const hours = plan.allocations.find((a) => a.courseId === c.id)?.hours ?? 0;
            return (
              <li key={c.id} className="rise" style={{ "--i": i + 2 } as CSSProperties}>
                <button
                  type="button"
                  onClick={() => p.navigate({ screen: "course", courseId: c.id })}
                  className="press group grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 surface px-5 py-4 text-left transition-[box-shadow,background-color] hover:ring-ink/25 sm:grid-cols-[minmax(0,1fr)_auto_auto_auto] sm:py-5"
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
                        "tabular block text-[28px] font-semibold leading-none tracking-[-0.04em] sm:text-[34px]",
                        r.status === "IMPOSSIBLE" ? "text-bad" : r.status === "STRETCH" ? "text-warn" : "text-ok",
                      )}
                    >
                      {r.requiredAverage === null ? "Done" : formatPct(r.requiredAverage)}
                    </span>
                    <span className="mt-1 block text-xs text-ink-faint">needed</span>
                  </span>
                  <span className="hidden text-right sm:block">
                    <span className="tabular block text-[28px] font-semibold leading-none tracking-[-0.04em] sm:text-[34px]">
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
          <button type="button" onClick={onOpen} className="text-[13px] font-medium text-accent-ink hover:underline">
            See plan
          </button>
        )}
      </div>
      <div className="mt-1 flex items-baseline gap-2">
        <AnimatedNumber value={budget} decimals={0} className="text-[34px] font-semibold leading-none tracking-[-0.04em] sm:text-[40px]" />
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
    <section className="mt-12">
      <h2 className="mb-4 text-[26px] font-semibold tracking-[-0.035em]">
        Coming up <AnimatedNumber value={items.length} decimals={0} className="text-ink-faint" />
      </h2>
      <ul className="overflow-hidden surface py-1">
        {shown.map((u) => {
          const d = u.daysUntil as number;
          return (
            <li key={u.assignment.id}>
              <button
                type="button"
                onClick={() => p.navigate({ screen: "course", courseId: u.courseId })}
                className="group grid w-full grid-cols-[5.5rem_minmax(0,1fr)_auto] items-center gap-3 px-5 py-3 text-left transition-colors hover:bg-line-soft/60"
              >
                <span
                  className={cx(
                    "text-[13px] font-medium first-letter:uppercase",
                    d < 0 ? "text-bad" : d <= 2 ? "text-warn" : "text-ink-faint",
                  )}
                >
                  {describeDue(d).replace(/^due /, "")}
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-[15px] font-medium">{u.assignment.title}</span>
                  <span className="block truncate text-xs text-ink-faint">{u.courseName}</span>
                </span>
                <span className="tabular text-right text-xs text-ink-soft">
                  {u.weight.toFixed(1)}%<span className="hidden sm:inline"> of grade</span>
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
          className="mt-2 text-sm font-medium text-accent-ink hover:underline"
        >
          {all ? "Show less" : `Show ${items.length - 5} more`}
        </button>
      )}
    </section>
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
  return <p className="mt-2 text-sm text-ink-faint">{parts.join(" ")}</p>;
}
