"use client";

import type { CSSProperties } from "react";
import { createPortal } from "react-dom";

const COLORS = ["var(--sun-1)", "var(--sun-2)", "var(--sun-3)", "var(--sun-4)", "var(--rays)"];
const PIECES = 36;
// Spread pieces without Math.random so renders stay pure (golden-ratio steps).
const frac = (n: number) => n - Math.floor(n);

/** A one-time burst of brand-colored confetti from the top. Hidden under reduced motion. */
export function Confetti() {
  if (typeof document === "undefined") return null;
  return createPortal(
    <div aria-hidden className="confetti pointer-events-none fixed inset-0 z-[70] overflow-hidden">
      {Array.from({ length: PIECES }, (_, i) => {
        const r = frac(i * 0.618034);
        const s = frac(i * 0.414214 + 0.3);
        return (
          <span
            key={i}
            className="confetti-piece"
            style={{
              "--x": `${(r * 100).toFixed(1)}vw`,
              "--drift": `${((s - 0.5) * 160).toFixed(0)}px`,
              "--spin": `${(360 + s * 540).toFixed(0)}deg`,
              "--delay": `${(s * 360).toFixed(0)}ms`,
              "--dur": `${(1700 + r * 900).toFixed(0)}ms`,
              background: COLORS[i % COLORS.length],
              width: i % 3 === 0 ? 7 : 9,
              height: i % 3 === 0 ? 14 : 9,
              borderRadius: i % 4 === 0 ? 999 : 2,
            } as CSSProperties}
          />
        );
      })}
    </div>,
    document.body,
  );
}
