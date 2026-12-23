"use client";

import { useEffect, useEffectEvent } from "react";
import { cardsFor } from "@/lib/classCards";
import type { TargetRequirements } from "@/lib/gradeEngine";
import type { Course } from "@/lib/types";
import { warmCards } from "../ClassCarousel";
import { useDark } from "../SkyTheme";
import { artist, warmPanes } from "./gl";
import { sprites } from "./flora";

/** After Home's flowers have grown, so nothing here can make them stutter. */
const SETTLED = 3400;

/**
 * Gets the other screens' pictures ready while nothing else is going on, a piece at a
 * time, so opening a tab is only ever showing something that's already painted.
 */
export function Warmup({ courses, requirements }: { courses: Course[]; requirements: Map<string, TargetRequirements> }) {
  const dark = useDark();
  const cards = useEffectEvent(() => warmCards(cardsFor(courses, requirements), dark));
  useEffect(() => {
    const steps = [() => { sprites(artist(), dark); }, () => warmPanes(1), () => warmPanes(2), () => { cards().catch(() => undefined); }];
    let i = 0;
    let timer = window.setTimeout(function next() {
      // Not while the app is in the background: phones may take new drawings away again.
      if (!document.hidden) steps[i++]?.();
      if (i < steps.length) timer = window.setTimeout(next, 120);
    }, SETTLED);
    return () => window.clearTimeout(timer);
  }, [dark, courses]);
  return null;
}
