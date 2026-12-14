"use client";

import { ArrowRight, GraduationCap } from "lucide-react";
import Link from "next/link";
import { useState, type CSSProperties, type ReactNode } from "react";
import { Blob } from "./Blob";
import { GradeDial } from "./GradeDial";
import { ThemeToggle } from "./ThemeToggle";
import { cx } from "./ui";

// Sample classes for the live dial demo on this page (not real data).
const DEMO = [
  { id: "calc", name: "Calculus", current: 86.2, target: 90, needed: 93.4 },
  { id: "hist", name: "World History", current: 91.8, target: 90, needed: 87.5 },
  { id: "chem", name: "Chemistry", current: 79.4, target: 85, needed: 89.9 },
  { id: "span", name: "Spanish", current: 94.1, target: 93, needed: 91.2 },
];

const STEPS = [
  { lead: "Bring your classes in.", body: "Connect Canvas, paste from your school portal, or drop in a syllabus." },
  { lead: "See what you need.", body: "The exact average you need on everything left to hit your target." },
  { lead: "Spend your hours well.", body: "A study week that gives the most time to the classes that need it." },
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

  return (
    <div className="relative min-h-dvh overflow-x-clip">
      {/* Hero */}
      <section className="grain relative flex min-h-[100dvh] flex-col">
        <Blob className="-right-[30vw] top-[8vh] size-[115vw] [--blob-blur:60px] sm:-right-[12vw] sm:top-[-6vh] sm:size-[74vw] lg:size-[62vw]" />
        <header className="relative z-10 mx-auto flex w-full max-w-6xl items-center justify-between px-5 py-5 sm:px-8">
          <span className="flex items-center gap-2.5">
            <span className="flex size-8 items-center justify-center rounded-full bg-accent text-on-accent">
              <GraduationCap className="size-[17px]" strokeWidth={2} />
            </span>
            <span className="text-[17px] font-semibold tracking-[-0.02em]">GradePace</span>
          </span>
          <ThemeToggle />
        </header>

        <div className="relative z-10 mx-auto flex w-full max-w-6xl flex-1 flex-col justify-end px-5 pb-14 sm:px-8 sm:pb-20">
          <h1 className="rise max-w-[11ch] pb-1 text-[64px] font-semibold leading-[0.95] tracking-[-0.055em] sm:text-[112px] lg:text-[132px]">
            Know the <span className="display-em">grade</span> you need.
          </h1>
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
        <div className="relative overflow-hidden rounded-[28px] bg-card px-5 pb-0 pt-6 ring-1 ring-line sm:px-8">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="text-[13px] text-ink-faint">Try it, tap a class</div>
              <div className="mt-1 text-[28px] font-semibold leading-tight tracking-[-0.035em]">{demo.name}</div>
            </div>
            <dl className="tabular flex gap-5 text-right text-sm">
              <div>
                <dt className="text-ink-faint">Now</dt>
                <dd className="text-lg font-semibold">{demo.current.toFixed(1)}%</dd>
              </div>
              <div>
                <dt className="text-ink-faint">Target</dt>
                <dd className="text-lg font-semibold">{demo.target.toFixed(0)}%</dd>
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
          <h2 className="text-[40px] font-semibold leading-[1.02] tracking-[-0.045em] sm:text-[56px]">
            Less guessing, <span className="display-em text-accent-ink">more</span> knowing.
          </h2>
          <ul className="mt-10 space-y-7">
            {STEPS.map((s) => (
              <li key={s.lead}>
                <p className="text-xl font-semibold tracking-[-0.02em]">{s.lead}</p>
                <p className="mt-1 max-w-sm text-ink-soft">{s.body}</p>
              </li>
            ))}
          </ul>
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
