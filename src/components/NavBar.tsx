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
 * slides (with a little spring) from the old tab to the new one; during a screen
 * change it rides the View Transition as its own shared element.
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
        "inset-x-3 bottom-[max(env(safe-area-inset-bottom),10px)] mx-auto max-w-md justify-between rounded-[30px] p-1.5",
        "lg:inset-x-auto lg:mx-0 lg:max-w-none lg:bottom-auto lg:left-4 lg:top-1/2 lg:w-[76px] lg:-translate-y-1/2 lg:flex-col lg:gap-1 lg:rounded-[32px] lg:p-2",
      )}
    >
      <span aria-hidden className="tab-track pointer-events-none absolute inset-1.5 lg:inset-2" style={{ "--i": index, "--n": ITEMS.length } as CSSProperties}>
        <span className="tab-pill tab-indicator block rounded-[24px]" />
      </span>
        {ITEMS.map(({ screen, label, icon: Icon }) => {
          const active = route.screen === screen;
          return (
            <button
              key={screen}
              type="button"
              aria-current={active ? "page" : undefined}
              onClick={() => go(screen)}
              className={cx(
                "press relative flex flex-1 flex-col items-center gap-0.5 rounded-[24px] px-1 py-2 transition-colors duration-200",
                active ? "text-on-accent" : "text-ink-faint hover:text-ink",
              )}
            >
              <Icon className="relative size-[20px]" strokeWidth={active ? 2.2 : 1.8} />
              <span className="relative text-[10.5px] font-semibold tracking-[0.01em]">{label}</span>
            </button>
          );
        })}
    </nav>
  );
}
