"use client";

import { useEffect } from "react";
import type { TargetRequirements } from "@/lib/gradeEngine";
import { homeWidget, widgetSnapshot } from "@/lib/homeWidget";
import type { Course } from "@/lib/types";

/** Keeps the phone's Home Screen widget up to date while the app is open. */
export function HomeWidgetSync({ courses, requirements, now }: {
  courses: Course[]; requirements: Map<string, TargetRequirements>; now: Date;
}) {
  const snapshot = homeWidget() ? JSON.stringify(widgetSnapshot(courses, requirements, now)) : null;
  useEffect(() => {
    if (snapshot) homeWidget()?.update({ snapshot }).catch(() => {});
  }, [snapshot]);
  return null;
}

/** Signed out: the Home Screen forgets the grades too. */
export function HomeWidgetClear() {
  useEffect(() => {
    homeWidget()?.clear().catch(() => {});
  }, []);
  return null;
}
