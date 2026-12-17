"use client";

import { CalendarDays, CalendarRange, Gauge, House } from "lucide-react";
import type { Route } from "@/lib/route";
import { cx } from "./ui";

const ITEMS = [
  { screen: "home", label: "Home", icon: House },
  { screen: "course", label: "Courses", icon: Gauge },
  { screen: "week", label: "This week", icon: CalendarRange },
  { screen: "calendar", label: "Calendar", icon: CalendarDays },
] as const;

/** Bottom tab bar on phones, a slim rail down the left on desktop. */
export function NavBar({ route, navigate, lastCourseId }: {
  route: Route;
  navigate: (r: Route) => void;
  lastCourseId: string | null;
}) {
  const go = (screen: (typeof ITEMS)[number]["screen"]) =>
    navigate(screen === "course" ? { screen, courseId: lastCourseId } : { screen });

  return (
    <nav
      aria-label="Screens"
      className={cx(
        "fixed z-30 flex border-line bg-paper/85 backdrop-blur-xl",
        "inset-x-0 bottom-0 justify-around border-t px-2 pb-[max(env(safe-area-inset-bottom),6px)] pt-1.5",
        "lg:inset-x-auto lg:bottom-0 lg:left-0 lg:top-0 lg:w-24 lg:flex-col lg:justify-center lg:gap-3 lg:border-r lg:border-t-0 lg:p-0",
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
            className={cx(
              "press group relative flex min-w-[4.5rem] flex-col items-center gap-1 rounded-xl px-3 py-1.5 transition-colors",
              active ? "text-ink" : "text-ink-faint hover:text-ink-soft",
            )}
          >
            <span
              className={cx(
                "flex h-8 w-12 items-center justify-center rounded-full transition-[background-color,transform] duration-300 [transition-timing-function:var(--ease-out)]",
                active ? "bg-accent text-on-accent" : "group-hover:bg-line-soft",
              )}
            >
              <Icon className="size-[18px]" strokeWidth={1.9} />
            </span>
            <span className="text-[11px] font-medium">{label}</span>
          </button>
        );
      })}
    </nav>
  );
}
