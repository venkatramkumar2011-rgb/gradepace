"use client";

import { Lean } from "./Lean";
import { ArrowRight, Lock } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useLayoutEffect, useState, type CSSProperties, type ReactNode } from "react";
import { Blob } from "./Blob";
import { GradeDial } from "./GradeDial";
import { ThemeToggle } from "./ThemeToggle";
import { AnimatedNumber, cx } from "./ui";
import { LogoMark, Wordmark } from "./LogoMark";

// Sample classes for the live dial demo on this page (not real data).
const DEMO = [
  { id: "calc", name: "Calculus", current: 86.2, target: 90, needed: 93.4 },
  { id: "hist", name: "World History", current: 91.8, target: 90, needed: 87.5 },
  { id: "chem", name: "Chemistry", current: 79.4, target: 85, needed: 89.9 },
  { id: "span", name: "Spanish", current: 94.1, target: 93, needed: 91.2 },
];

// WebGL sun rays over the hero, loaded after first paint so the page shows instantly.
const LightRays = dynamic(() => import("./bits/LightRays"), { ssr: false });

const STEPS = [
  { lead: "Bring your classes in.", body: "Connect Canvas, paste from your school portal, or drop in a syllabus." },
  { lead: "See what you need.", body: "The exact average you need on everything left to hit your target." },
  { lead: "Spend your hours well.", body: "A study week that gives the most time to the classes that need it." },
  { lead: "Lock in.", body: "Focus sessions that keep the apps that pull you away out of reach until you're done." },
];

/**
 * The welcome page: gradient-blob hero with a mixed-type headline (Unseen Studio
 * and fluid-shape references), then a live dial to play with.
 * `children` is the sign-in panel on servers with accounts.
 */
export function Welcome({
  onStart, secondary, children,
}: {
  onStart: () => void;
  secondary?: { label: string; onClick: () => void };
  children?: ReactNode;
}) {
  const [demoId, setDemoId] = useState("calc");
  const demo = DEMO.find((d) => d.id === demoId)!;
  // Read the rays color from the theme once mounted (it follows the palette tokens).
  const [rays, setRays] = useState<string | null>(null);
  useEffect(() => {
    const id = requestAnimationFrame(() =>
      setRays(getComputedStyle(document.documentElement).getPropertyValue("--rays").trim() || "#f6c19f"),
    );
    return () => cancelAnimationFrame(id);
  }, []);
  // Leaving for the app starts it at the top, not wherever this page was scrolled to.
  useLayoutEffect(() => () => window.scrollTo({ top: 0 }), []);

  return (
    <div className="relative min-h-app overflow-x-clip">
      {/* Hero */}
      <section className="grain relative flex min-h-app flex-col">
        <Blob className="-right-[30vw] top-[8vh] size-[115vw] [--blob-blur:60px] sm:-right-[12vw] sm:top-[-6vh] sm:size-[74vw] lg:size-[62vw]" />
        {rays && (
          <div aria-hidden className="hero-rays pointer-events-none absolute inset-0">
            <LightRays raysOrigin="top-right" raysColor={rays} raysSpeed={0.45} lightSpread={1.1} rayLength={2.2} glow={0.4} haze={0.25} intro />
          </div>
        )}
        <header className="relative z-10 mx-auto flex w-full max-w-6xl items-center justify-between px-5 py-5 sm:px-8">
          <span className="flex items-center gap-2.5">
            <LogoMark className="size-9" />
            <Wordmark className="text-[19px]" />
          </span>
          <ThemeToggle />
        </header>

        <div className="relative z-10 mx-auto flex w-full max-w-6xl flex-1 flex-col justify-end px-5 pb-14 sm:px-8 sm:pb-20">
          <h1 className="rise display max-w-[11ch] pb-1 text-[60px] leading-[0.98] sm:text-[104px] lg:text-[124px]"><Lean>
            Know the <span className="display-em text-accent-ink">grade</span> you need.
          </Lean></h1>
          <p
            className="rise mt-6 max-w-md text-pretty text-lg text-ink-soft sm:text-xl"
            style={{ "--i": 1 } as CSSProperties}
          >
            What you need on the rest of every class, and where your study hours should go.
          </p>
          <div className="rise mt-8 flex flex-wrap items-center gap-3" style={{ "--i": 2 } as CSSProperties}>
            <button
              type="button"
              onClick={onStart}
              className="press group inline-flex h-14 items-center gap-2 rounded-full bg-accent pl-7 pr-5 text-base font-semibold text-on-accent shadow-[var(--glow)] transition-colors hover:bg-accent-strong"
            >
              Get started
              <ArrowRight className="size-5 transition-transform duration-200 [transition-timing-function:var(--ease-out)] group-hover:translate-x-0.5" />
            </button>
            {secondary && (
              <button
                type="button"
                onClick={secondary.onClick}
                className="press inline-flex h-14 items-center rounded-full px-6 text-base font-medium text-ink ring-1 ring-ink/20 transition-colors hover:bg-ink/5"
              >
                {secondary.label}
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Live demo + how it works */}
      <section className="relative mx-auto grid w-full max-w-6xl items-center gap-12 px-5 py-20 sm:px-8 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:gap-20 lg:py-28">
        <div className="glass-panel relative overflow-hidden rounded-[28px] px-5 pb-0 pt-6 sm:px-8">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="text-[13px] text-ink-faint">Try it, tap a class</div>
              <div key={demo.id} className="swap-in display mt-1 text-[32px] leading-tight"><Lean>{demo.name}</Lean></div>
            </div>
            <dl className="tabular flex gap-5 text-right text-sm">
              <div>
                <dt className="text-ink-faint">Now</dt>
                <dd className="display text-[22px]"><Lean><AnimatedNumber value={demo.current} suffix="%" /></Lean></dd>
              </div>
              <div>
                <dt className="text-ink-faint">Target</dt>
                <dd className="display text-[22px]"><Lean><AnimatedNumber value={demo.target} decimals={0} suffix="%" /></Lean></dd>
              </div>
            </dl>
          </div>
          <div className="mt-6">
            <GradeDial
              courses={DEMO}
              selectedId={demoId}
              current={demo.current}
              target={demo.target}
              needed={demo.needed}
              onSelect={setDemoId}
            />
          </div>
        </div>

        <div>
          <h2 className="display text-[44px] leading-[1.02] sm:text-[60px]"><Lean>
            Less guessing, <span className="display-em text-accent-ink">more</span> knowing.
          </Lean></h2>
          <ol className="mt-10 space-y-6">
            {STEPS.map((s, i) => (
              <li key={s.lead} className="grid grid-cols-[2.2rem_minmax(0,1fr)] gap-x-3">
                <span aria-hidden className="display tabular text-[30px] leading-none text-accent-mark"><Lean>{i + 1}</Lean></span>
                <span>
                  <span className="block text-xl font-semibold tracking-[-0.02em]">{s.lead}</span>
                  <span className="mt-1 block max-w-sm text-ink-soft">{s.body}</span>
                </span>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Focus teaser: a still frame of a running session. */}
      <section className="mx-auto w-full max-w-6xl px-5 pb-20 sm:px-8">
        <div className="focus-band relative grid items-center gap-10 overflow-hidden rounded-[32px] px-6 py-12 text-[#f5eedd] sm:px-12 lg:grid-cols-[minmax(0,1fr)_auto] lg:py-16">
          <span aria-hidden className="focus-sun" />
          <div className="relative">
            <h2 className="display text-[44px] leading-[1.02] sm:text-[64px]"><Lean>
              Lock <span className="display-em text-[var(--sun-1)]">in.</span>
            </Lean></h2>
            <p className="mt-4 max-w-md text-pretty text-lg text-white/75">
              Pick how long and how strict. Gentle lets you out with a tap, Firm makes you hold to quit, Locked means it&apos;s done when it&apos;s done.
            </p>
            <ul className="mt-6 flex flex-wrap gap-2 text-sm">
              {["TikTok", "Instagram", "YouTube", "Snapchat"].map((app) => (
                <li key={app} className="flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 ring-1 ring-white/15">
                  <Lock className="size-3.5" />
                  {app}
                </li>
              ))}
            </ul>
          </div>
          <div aria-hidden className="relative mx-auto grid size-[220px] place-items-center sm:size-[260px]">
            <svg viewBox="0 0 100 100" className="absolute inset-0 size-full -rotate-90">
              <defs>
                <linearGradient id="band-ring" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="var(--sun-2)" />
                  <stop offset="100%" stopColor="var(--sun-1)" />
                </linearGradient>
              </defs>
              <circle cx="50" cy="50" r="45" fill="none" stroke="rgb(255 255 255 / 0.12)" strokeWidth="3" />
              <circle className="band-ring" cx="50" cy="50" r="45" fill="none" stroke="url(#band-ring)" strokeWidth="3" strokeLinecap="round" pathLength="100" strokeDasharray="100" />
            </svg>
            <span className="display tabular text-[56px] leading-none sm:text-[64px]"><Lean>45:00</Lean></span>
          </div>
        </div>
      </section>

      {!children && (
        <section className="mx-auto w-full max-w-6xl px-5 pb-16 sm:px-8">
          <button
            type="button"
            onClick={onStart}
            className="press group inline-flex h-14 items-center gap-2 rounded-full bg-accent pl-7 pr-5 text-base font-semibold text-on-accent shadow-[var(--glow)] transition-colors hover:bg-accent-strong"
          >
            Get started
            <ArrowRight className="size-5 transition-transform duration-200 [transition-timing-function:var(--ease-out)] group-hover:translate-x-0.5" />
          </button>
        </section>
      )}

      {children && (
        <section id="account" className="relative mx-auto w-full max-w-6xl scroll-mt-6 px-5 pb-20 sm:px-8">
          <div className="mx-auto max-w-md rounded-[28px] bg-card p-6 shadow-[var(--shadow-pop)] ring-1 ring-line sm:p-8">
            {children}
          </div>
        </section>
      )}

      <footer className={cx("mx-auto flex w-full max-w-6xl gap-4 px-5 pb-8 text-sm text-ink-faint sm:px-8")}>
        <Link href="/privacy" className="hover:text-ink">Privacy</Link>
        <Link href="/terms" className="hover:text-ink">Terms</Link>
      </footer>
    </div>
  );
}
