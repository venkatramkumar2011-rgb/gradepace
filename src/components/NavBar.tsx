"use client";

import type { CSSProperties } from "react";
import type { Route } from "@/lib/route";
import { useHeading } from "@/lib/useRoute";
import { ArchIcon, FlowerIcon, RaysIcon, SunriseIcon } from "./symbols";
import { cx } from "./ui";

const ITEMS = [
  { screen: "home", label: "Home", icon: ArchIcon },
  { screen: "course", label: "Courses", icon: FlowerIcon },
  { screen: "calendar", label: "Calendar", icon: SunriseIcon },
  { screen: "focus", label: "Focus", icon: RaysIcon },
] as const;

/**
 * A floating glass dock on phones, a slim rail on wide screens. One sun-yellow pill
 * flows from the old tab to the new one (see "Fluid glide" in globals.css).
 */
export function NavBar({ route, navigate, lastCourseId }: {
  route: Route;
  navigate: (r: Route) => void;
  lastCourseId: string | null;
}) {
  // The pill leaves the moment you tap, before the new screen is ready.
  const heading = useHeading() ?? route.screen;
  const index = Math.max(0, ITEMS.findIndex((i) => i.screen === heading));
  const go = (screen: (typeof ITEMS)[number]["screen"]) =>
    navigate(screen === "course" ? { screen, courseId: lastCourseId } : { screen });

  return (
    <nav
      aria-label="Screens"
      className={cx(
        "tabbar fixed z-30 flex",
        "left-[max(12px,env(safe-area-inset-left))] right-[max(12px,env(safe-area-inset-right))] bottom-[max(env(safe-area-inset-bottom),10px)] mx-auto max-w-md justify-between rounded-full p-1.5",
        "rail:right-auto rail:mx-0 rail:max-w-none rail:bottom-auto rail:left-[max(16px,env(safe-area-inset-left))] rail:top-1/2 rail:w-[76px] rail:-translate-y-1/2 rail:flex-col rail:gap-1 rail:p-2",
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
              <Icon className="relative size-[21px]" />
              <span className="relative text-[10.5px] font-semibold tracking-[0.01em]">{label}</span>
            </button>
          );
        })}
      {/* The pill covers the plain icons, and a dark copy of them shows only inside
          its outline, so each one changes color exactly where the pill touches it. */}
      <span aria-hidden className="tab-track pointer-events-none absolute inset-1.5 rail:inset-2" style={{ "--i": index, "--n": ITEMS.length } as CSSProperties}>
        <span className="tab-pill tab-indicator block rounded-full" />
        <span className="tab-ink absolute inset-0 flex text-on-accent rail:flex-col rail:gap-1">
          {ITEMS.map(({ screen, label, icon: Icon }) => (
            <span key={screen} className="flex flex-1 flex-col items-center gap-0.5 px-1 py-2">
              <Icon className="size-[21px]" />
              <span className="text-[10.5px] font-semibold tracking-[0.01em]">{label}</span>
            </span>
          ))}
        </span>
      </span>
    </nav>
  );
}
