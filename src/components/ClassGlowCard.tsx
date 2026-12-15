"use client";

import { useEffect, useState, type ReactNode } from "react";
import BorderGlow from "./BorderGlow";

/**
 * The class summary under the carousel, wrapped in React Bits' BorderGlow in
 * the class's own colour. Remount it per class (key) and the glow sweeps once
 * around the border as you land on that class; a mouse near the edge lights it too.
 */
export function ClassGlowCard({ hue, children }: { hue: number; children: ReactNode }) {
  const [surface, setSurface] = useState<{ bg: string; dark: boolean } | null>(null);
  const [reduce, setReduce] = useState(true);

  useEffect(() => {
    const root = document.documentElement;
    const read = () =>
      setSurface({
        bg: getComputedStyle(root).getPropertyValue("--card").trim() || "#ffffff",
        dark: root.dataset.theme === "dark",
      });
    read();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- motion setting is only readable after mount
    setReduce(window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    const watch = new MutationObserver(read);
    watch.observe(root, { attributes: true, attributeFilter: ["data-theme"] });
    return () => watch.disconnect();
  }, []);

  if (!surface) return <div className="rounded-3xl bg-card ring-1 ring-line">{children}</div>;

  const light = surface.dark ? 65 : 48;
  return (
    <BorderGlow
      animated={!reduce}
      backgroundColor={surface.bg}
      glowColor={`${hue} 80 ${light}`}
      colors={[`hsl(${hue} 80% ${light}%)`, `hsl(${hue + 35} 80% ${light}%)`, `hsl(${hue - 35} 80% ${light}%)`]}
      borderRadius={24}
      glowRadius={28}
      glowIntensity={surface.dark ? 0.9 : 0.5}
      edgeSensitivity={30}
      coneSpread={25}
    >
      {children}
    </BorderGlow>
  );
}
