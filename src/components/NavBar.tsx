"use client";

import { CalendarDays, CalendarRange, Gauge, House, ShieldCheck } from "lucide-react";
import type { CSSProperties } from "react";
import type { Route } from "@/lib/route";
import { cx } from "./ui";

const ITEMS = [
  { screen: "home", label: "Home", icon: House },
  { screen: "course", label: "Courses", icon: Gauge },
  { screen: "week", label: "Week", icon: CalendarRange },
  { screen: "calendar", label: "Calendar", icon: CalendarDays },
  { screen: "focus", label: "Focus", icon: ShieldCheck },
] as const;

/**
 * A floating glass dock on phones, a slim rail on desktop. One tangerine pill
 * flows from the old tab to the new one; during a screen change the bar stays live
 * above the sliding screens (see "Fluid glide" in globals.css).
 */
export function NavBar({ route, navigate, lastCourseId }: {
  route: Route;
  navigate: (r: Route) => void;
  lastCourseId: string | null;
}) {
  const index = Math.max(0, ITEMS.findIndex((i) => i.screen === route.screen));
  const go = (screen: (typeof ITEMS)[number]["screen"]) =>
    navigate(screen === "course" ? { screen, courseId: lastCourseId } : { screen });

  return (
    <nav
      aria-label="Screens"
      className={cx(
        "tabbar fixed z-30 flex",
        "inset-x-3 bottom-[max(env(safe-area-inset-bottom),10px)] mx-auto max-w-md justify-between rounded-full p-1.5",
        "lg:inset-x-auto lg:mx-0 lg:max-w-none lg:bottom-auto lg:left-4 lg:top-1/2 lg:w-[76px] lg:-translate-y-1/2 lg:flex-col lg:gap-1 lg:p-2",
      )}
    >
        {ITEMS.map(({ screen, label, icon: Icon }) => {
          const active = route.screen === screen;
          return (
            <button
              key={screen}
              type="button"
              aria-current={active ? "page" : undefined}
              onClick={() => go(screen)}
              className="press relative flex flex-1 flex-col items-center gap-0.5 rounded-full px-1 py-2 text-ink-faint transition-colors duration-300 hover:text-ink"
            >
              <Icon className="relative size-[20px]" strokeWidth={1.8} />
              <span className="relative text-[10.5px] font-semibold tracking-[0.01em]">{label}</span>
            </button>
          );
        })}
      {/* The pill covers the plain icons, and a dark copy of them shows only inside
          its outline, so each one changes color exactly where the pill touches it. */}
      <span aria-hidden className="tab-track pointer-events-none absolute inset-1.5 lg:inset-2" style={{ "--i": index, "--n": ITEMS.length } as CSSProperties}>
        <span className="tab-pill tab-indicator block rounded-full" />
        <span className="tab-ink absolute inset-0 flex text-on-accent lg:flex-col lg:gap-1">
          {ITEMS.map(({ screen, label, icon: Icon }) => (
            <span key={screen} className="flex flex-1 flex-col items-center gap-0.5 px-1 py-2">
              <Icon className="size-[20px]" strokeWidth={1.8} />
              <span className="text-[10.5px] font-semibold tracking-[0.01em]">{label}</span>
            </span>
          ))}
        </span>
      </span>
    </nav>
  );
}
