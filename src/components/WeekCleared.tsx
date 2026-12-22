"use client";

import { useEffect, useState } from "react";
import { haptic } from "@/lib/haptics";
import { weekRecap } from "@/lib/insights";
import { play } from "@/lib/sounds";
import { useStore } from "@/lib/store";
import type { Course } from "@/lib/types";
import { Confetti } from "./Confetti";

const CELEBRATED = "gradepace-week-cleared";

/** Every piece of work due this week is in: say so, and celebrate once a week. */
export function WeekCleared({ courses }: { courses: Course[] }) {
  const store = useStore();
  const recap = weekRecap(courses, store.state.sessions ?? [], store.now);
  if (!recap.allDone) return null;
  // Keyed by week, so it remounts (and can burst) the moment a week is cleared.
  return <Cleared key={recap.weekKey} weekKey={recap.weekKey} count={recap.dueThisWeek} />;
}

function Cleared({ weekKey, count }: { weekKey: string; count: number }) {
  const [burst] = useState(() => typeof window !== "undefined" && localStorage.getItem(CELEBRATED) !== weekKey);
  useEffect(() => {
    if (!burst) return;
    localStorage.setItem(CELEBRATED, weekKey);
    play("celebrate");
    haptic("success");
  }, [burst, weekKey]);
  return (
    <section className="rise cleared-card mt-6 px-5 py-4" aria-live="polite">
      {burst && <Confetti />}
      <h2 className="display text-[28px] leading-none">Week <span className="display-em text-accent-ink">cleared.</span></h2>
      <p className="mt-1.5 text-[15px] text-ink-soft">
        {count === 1 ? "The one thing due this week is done." : `All ${count} things due this week are done.`} That&apos;s the whole list.
      </p>
    </section>
  );
}
