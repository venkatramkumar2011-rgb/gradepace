"use client";

import { ArrowUpRight, ChevronDown, Play, Square } from "lucide-react";
import { useState, type CSSProperties } from "react";
import { PRIORITY_WEIGHTS, UPCOMING_WINDOW_DAYS } from "@/lib/gradeEngine";
import { daysLeftInWeek, todaysBlocks, weekRecap } from "@/lib/insights";
import { parseFocusState, streakDays } from "@/lib/focus";
import { useStore } from "@/lib/store";
import { formatHours } from "@/lib/study";
import { FitTitle } from "../scene/HomeScene";
import { SkyBand } from "../scene/SkyBand";
import { useSize } from "../scene/useLive";
import { SessionList, StudyBar, useStudied } from "../StudyTimer";
import { AnimatedDuration, AnimatedNumber, Collapse, StatusBadge, cx } from "../ui";
import { Budget } from "./HomeScreen";
import type { ScreenProps } from "./types";

/** Where this week's study hours go: today's share first, then every class, heaviest first. */
export function WeekScreen(p: ScreenProps) {
  const { plan } = p;
  const rows = [...plan.allocations].sort((a, b) => b.hours - a.hours);
  const studied = useStudied();
  const totalStudied = [...studied.values()].reduce((a, b) => a + b, 0);
  const store = useStore();
  const timer = store.state.timer;
  const [open, setOpen] = useState<string | null>(null);
  const [showHow, setShowHow] = useState(false);
  const [head, setHead] = useState<HTMLElement | null>(null);
  const size = useSize(head);
  const total = plan.totalAllocated;

  return (
    <div>
      <SkyBand own="sunset" sunAt={0.78} horizon={size.h ? size.h + 34 : 0} column={head} />
      <section ref={setHead} className="relative z-10 pt-3 sm:pt-8">
        <h1 className="rise flex flex-col">
          <span className="block max-w-3xl">
            <FitTitle text={total > 0 ? `${total % 1 ? total.toFixed(1) : total} ${total === 1 ? "hour" : "hours"}` : "Free week"} max={size.w >= 640 ? 164 : 124} maxHeight={size.w >= 640 ? 164 : 124} />
          </span>
          <span className="mt-2 block max-w-[34ch] text-[18px] font-semibold leading-tight tracking-[-0.01em] sm:text-[21px]">
            {total > 0 ? "to study this week." : "Nothing needs study time right now."}
            {total > 0 && totalStudied > 0 && <> You&apos;ve done <AnimatedNumber value={Number(formatHours(totalStudied))} decimals={Number(formatHours(totalStudied)) % 1 ? 1 : 0} /> so far.</>}
          </span>
        </h1>
      </section>

      <section className="relative z-10 mt-[138px] grid gap-x-12 gap-y-8 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:items-start">
        <Today plan={plan} studied={studied} onFocus={() => p.navigate({ screen: "focus" })} />
        <div className="rise" style={{ "--i": 2 } as CSSProperties}>
          <Budget budget={p.budget} onChange={p.setBudget} planned={plan.totalAllocated} />
        </div>
      </section>

      <h2 className="poster mt-12 text-[40px] leading-none sm:text-[52px]">Where it goes</h2>
      <ol className="arrive mt-2">
        {rows.map((row, i) => {
          const [, ...rest] = row.explanation.split(" — ");
          const isOpen = open === row.courseId;
          return (
            <li key={row.courseId} className="rise" style={{ "--i": i + 2 } as CSSProperties}>
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => setOpen(isOpen ? null : row.courseId)}
                className="press group grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-4 py-4 text-left sm:gap-x-6 sm:py-5"
              >
                <span
                  aria-hidden
                  className={cx(
                    "poster w-[0.62em] text-center text-[52px] leading-none sm:text-[76px]",
                    i === 0 ? "text-accent-mark" : "text-ink-faint/60 group-hover:text-ink-faint",
                  )}
                >
                  {i + 1}
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-[17px] font-semibold leading-tight tracking-[-0.02em] sm:text-[24px]">
                    {row.courseName}
                  </span>
                  <span className="mt-1.5 flex items-center gap-2 text-[13px] text-ink-soft">
                    <StatusBadge status={row.status} />
                    <span className="tabular truncate">
                      {formatHours(studied.get(row.courseId) ?? 0)} of {row.hours} {row.hours === 1 ? "hr" : "hrs"}
                      {timer?.courseId === row.courseId && <span className="text-accent-ink">, timing</span>}
                    </span>
                  </span>
                </span>
                <span className="flex items-baseline gap-1">
                  <AnimatedNumber value={row.hours} className="poster text-[42px] leading-none sm:text-[60px]" />
                  <span className="text-[15px] font-semibold text-ink-soft">h</span>
                  <ChevronDown
                    className={cx("ml-1 size-4 self-center text-ink-faint transition-transform duration-300", isOpen && "rotate-180")}
                  />
                </span>
                <StudyBar studied={studied.get(row.courseId) ?? 0} planned={row.hours} className="col-span-3 mt-3" />
              </button>
              <Collapse open={isOpen}>
                <div className="pb-6 sm:pl-[calc(76px*0.62+1.5rem)]">
                  <div className="mb-4 flex flex-wrap items-center gap-2">
                    {timer?.courseId === row.courseId ? (
                      <button
                        type="button"
                        onClick={() => store.stopTimer()}
                        className="press flex h-10 items-center gap-2 rounded-full bg-ink px-4 text-sm font-semibold text-paper"
                      >
                        <Square className="size-3.5 fill-current" />
                        Stop timer
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => store.startTimer(row.courseId)}
                        className="press flex h-10 items-center gap-2 rounded-full bg-accent px-4 text-sm font-semibold text-on-accent hover:bg-accent-strong"
                      >
                        <Play className="size-3.5 fill-current" />
                        Start studying
                      </button>
                    )}
                  </div>
                  <p className="max-w-2xl text-[15px] leading-relaxed text-ink-soft">{reasonSentences(rest.join(", "))}</p>
                  <div className="mt-3 flex flex-wrap items-center gap-1.5 text-xs text-ink-soft">
                    <Chip>
                      {row.factors.gradeGap > 0.05 ? (
                        <>
                          <b>{row.factors.gradeGap.toFixed(1)} pts</b> above your current pace
                        </>
                      ) : (
                        "At or ahead of your pace"
                      )}
                    </Chip>
                    <Chip>
                      <b>{row.factors.upcomingWeight.toFixed(1)}%</b> due in {UPCOMING_WINDOW_DAYS} days
                    </Chip>
                    <Chip>
                      {Math.abs(row.factors.difficultyMultiplier - 1) < 0.005 ? (
                        "Normal difficulty"
                      ) : (
                        <>
                          <b>
                            {row.factors.difficultyMultiplier > 1 ? "+" : "−"}
                            {Math.round(Math.abs(row.factors.difficultyMultiplier - 1) * 100)}%
                          </b>{" "}
                          time for difficulty
                        </>
                      )}
                    </Chip>
                    <button
                      type="button"
                      onClick={() => p.navigate({ screen: "course", courseId: row.courseId })}
                      className="ml-1 inline-flex items-center gap-0.5 font-medium text-accent-ink hover:underline"
                    >
                      Open class <ArrowUpRight className="size-3.5" />
                    </button>
                  </div>
                  <div className="max-w-md">
                    <SessionList courseId={row.courseId} />
                  </div>
                </div>
              </Collapse>
            </li>
          );
        })}
      </ol>

      <div>
        <button
          type="button"
          aria-expanded={showHow}
          onClick={() => setShowHow((v) => !v)}
          className="flex w-full items-center justify-between py-4 text-sm text-ink-faint transition-colors hover:text-ink-soft"
        >
          How hours are split
          <ChevronDown className={cx("size-4 transition-transform duration-200", showHow && "rotate-180")} />
        </button>
        <Collapse open={showHow}>
          <p className="max-w-2xl pb-4 text-sm leading-relaxed text-ink-faint">
            Priority = ({PRIORITY_WEIGHTS.base} + {PRIORITY_WEIGHTS.gradeGap} x grade gap +{" "}
            {PRIORITY_WEIGHTS.upcomingWeight} x weight due soon) x difficulty. Hours follow each
            class&apos;s share of total priority, rounded to the half hour.
          </p>
        </Collapse>
      </div>

      <Recap courses={p.courses} />
    </div>
  );
}

function Chip({ children }: { children: React.ReactNode }) {
  return (
    <span className="tabular rounded-full bg-line-soft px-2.5 py-1 [&>b]:font-semibold [&>b]:text-ink">
      {children}
    </span>
  );
}

/** "due in 4 days + need 91.3% average…" → "Due in 4 days. Need 91.3% average…." */
function reasonSentences(text: string): string {
  return text
    .split(" + ")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(". ")
    .concat(".");
}

/** When to study: today's slice of each class's hours left this week. */
function Today({ plan, studied, onFocus }: { plan: ScreenProps["plan"]; studied: Map<string, number>; onFocus: () => void }) {
  const store = useStore();
  const timer = store.state.timer;
  const now = new Date();
  const blocks = todaysBlocks(plan.allocations, studied, now);
  const days = daysLeftInWeek(now);
  const total = blocks.reduce((s, b) => s + b.minutes, 0);
  const weekday = now.toLocaleDateString(undefined, { weekday: "long" });
  return (
    <div className="rise min-w-0" style={{ "--i": 1 } as CSSProperties}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="poster text-[40px] leading-none sm:text-[52px]">{weekday}</h2>
        <span className="text-[14px] text-ink-soft">
          {days === 1 ? "last day of the week" : `${days} days left this week`}
        </span>
      </div>
      {blocks.length === 0 ? (
        <p className="mt-3 border-t-2 border-line pt-3 text-[16px] text-ink-soft">
          {plan.totalAllocated > 0 ? "You've studied every planned hour this week. Nice work." : "Nothing planned yet."}
        </p>
      ) : (
        <>
          <p className="mt-1 text-[17px] font-semibold"><AnimatedDuration minutes={total} /> <span className="font-normal text-ink-soft">today keeps you on pace.</span></p>
          <ul className="arrive mt-3 divide-y-2 divide-line border-y-2 border-line">
            {blocks.map((b) => {
              const running = timer?.courseId === b.courseId;
              return (
                <li key={b.courseId} className="flex items-center gap-3 py-2.5">
                  <span className="min-w-0 flex-1 truncate text-[17px] font-semibold tracking-[-0.01em]">{b.courseName}</span>
                  <AnimatedDuration minutes={b.minutes} className="shrink-0 text-[15px] font-semibold text-ink-soft" />
                  <button
                    type="button"
                    aria-label={running ? `Stop timer for ${b.courseName}` : `Start studying ${b.courseName}`}
                    onClick={() => (running ? store.stopTimer() : store.startTimer(b.courseId))}
                    className={cx(
                      "press flex size-10 shrink-0 items-center justify-center rounded-full",
                      running ? "bg-ink text-paper" : "bg-accent text-on-accent hover:bg-accent-strong",
                    )}
                  >
                    {running ? <Square className="size-3 fill-current" /> : <Play className="size-3 fill-current" />}
                  </button>
                </li>
              );
            })}
          </ul>
          <button type="button" onClick={onFocus} className="press mt-4 inline-flex h-12 items-center gap-2 rounded-full bg-card px-6 text-[15px] font-semibold text-ink hover:bg-line-soft">
            Lock in for one <ArrowUpRight className="size-4" />
          </button>
        </>
      )}
    </div>
  );
}

/** A gentle look back at the week so far: time, work done, grades in, a streak and one win. */
function Recap({ courses }: { courses: ScreenProps["courses"] }) {
  const store = useStore();
  const r = weekRecap(courses, store.state.sessions ?? [], store.now);
  const [streak] = useState(() =>
    typeof window === "undefined" ? 0 : streakDays(parseFocusState(localStorage.getItem("gradepace-focus")).sessions, new Date()),
  );
  const diff = r.studiedMinutes - r.lastWeekMinutes;
  return (
    <section className="mt-12" aria-labelledby="recap">
      <h2 id="recap" className="poster text-[40px] leading-none sm:text-[52px]">So far</h2>
      <div className="mt-4 grid grid-cols-2 gap-x-6 lg:grid-cols-4">
        <Tile label="Studied">
          <AnimatedDuration minutes={r.studiedMinutes} />
          <TileNote>
            {r.lastWeekMinutes === 0 && r.studiedMinutes === 0 ? "Start a timer to log time"
              : r.lastWeekMinutes === 0 ? "First week logged"
              : diff >= 0 ? `${formatHours(diff)} hrs more than last week` : `${formatHours(-diff)} hrs under last week`}
          </TileNote>
        </Tile>
        <Tile label="Work done">
          <span><AnimatedNumber value={r.doneThisWeek} decimals={0} /> <span className="text-ink-faint">of {r.dueThisWeek}</span></span>
          <TileNote>{r.dueThisWeek === 0 ? "Nothing due this week" : r.allDone ? "All of it. Nice." : "due this week"}</TileNote>
        </Tile>
        <Tile label="Grades in">
          <AnimatedNumber value={r.gradedCount} decimals={0} />
          <TileNote>{r.averagePercent === null ? "None yet this week" : `averaging ${r.averagePercent.toFixed(1)}%`}</TileNote>
        </Tile>
        <Tile label="Focus streak">
          <span><AnimatedNumber value={streak} decimals={0} /> <span className="text-ink-faint">{streak === 1 ? "day" : "days"}</span></span>
          <TileNote>{streak ? "Keep it going today" : "One session starts it"}</TileNote>
        </Tile>
      </div>
      {r.best && r.best.percent >= 85 && (
        <p className="border-t-2 border-line pt-4 text-[17px] text-ink">
          <span className="font-semibold">One win:</span> {Math.round(r.best.percent)}% on {r.best.title} in {r.best.courseName}.
        </p>
      )}
    </section>
  );
}

function Tile({ label, children }: { label: string; children: React.ReactNode }) {
  const [value, note] = Array.isArray(children) ? children : [children, null];
  return (
    <div className="border-t-2 border-line pb-5 pt-3">
      <div className="text-[14px] font-semibold text-ink-soft">{label}</div>
      <div className="poster mt-1 text-[38px] leading-none sm:text-[44px]">{value}</div>
      {note}
    </div>
  );
}

function TileNote({ children }: { children: React.ReactNode }) {
  return <div className="mt-1.5 text-[13px] text-ink-faint">{children}</div>;
}
