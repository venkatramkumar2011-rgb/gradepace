"use client";

import { ArrowRight, Lock } from "lucide-react";
import Link from "next/link";
import { useLayoutEffect, useState, type CSSProperties, type ReactNode } from "react";
import { GradeDial } from "./GradeDial";
import { FocusPoster } from "./scene/FocusPoster";
import { PageScenery } from "./scene/PageScenery";
import { SkyBand } from "./scene/SkyBand";
import { useSize } from "./scene/useLive";
import { AnimatedNumber, cx } from "./ui";
import { useShort } from "@/lib/useShort";
import { LogoMark, Wordmark } from "./LogoMark";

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
  { lead: "Lock in.", body: "Focus sessions that keep the apps that pull you away out of reach until you're done." },
];

/**
 * The welcome page: a poster of the sun going into the sea, a live dial to play
 * with, and Focus's poster halfway through a session.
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
  const [hero, setHero] = useState<HTMLElement | null>(null);
  const [column, setColumn] = useState<HTMLElement | null>(null);
  const [frame, setFrame] = useState<HTMLElement | null>(null);
  const size = useSize(hero);
  const short = useShort() !== null;
  const archW = Math.min(useSize(frame).w, 400);
  // Leaving for the app starts it at the top, not wherever this page was scrolled to.
  useLayoutEffect(() => () => window.scrollTo({ top: 0 }), []);

  return (
    <div className="relative isolate min-h-app overflow-x-clip pb-36">
      <PageScenery />
      {/* Hero */}
      <section ref={setHero} className="relative flex min-h-app flex-col">
        <SkyBand grand own="noon" sunAt={short ? 0.85 : size.w >= 640 ? 0.72 : 0.62} sunUp={short ? 0.36 : undefined} horizon={size.h ? size.h - 128 : 0} column={column} />
        <header className="relative z-10 mx-auto flex w-full max-w-6xl items-center justify-between px-page py-5 short:py-3">
          <span className="flex items-center gap-2.5">
            <LogoMark className="size-9" />
            <Wordmark className="text-[25px]" />
          </span>
        </header>

        <div className="relative z-10 mx-auto flex w-full max-w-6xl flex-1 flex-col px-page pb-[150px] pt-3 sm:pt-8 short:pt-2">
          <div ref={setColumn} className="@container">
            <h1 className="rise poster text-[min(27cqi,max(168px,19cqi))] leading-[0.88] [@media(width<640px)_and_(height<680px)]:text-[23.5cqi] rail:landscape:text-[min(13.9cqi,19.5svh,176px)]">
              Know the <br className="rail:landscape:hidden" />grade <br className="hidden rail:landscape:block" />you need
            </h1>
            <p
              className="rise mt-5 max-w-[25ch] text-pretty text-[20px] font-semibold leading-snug tracking-[-0.01em] sm:max-w-[36ch] sm:text-[24px] [@media(width<640px)_and_(height<680px)]:mt-3 short:mt-3 short:max-w-[370px] short:text-[18px]"
              style={{ "--i": 1 } as CSSProperties}
            >
              What you need on the rest of every class, and where your study hours should go.
            </p>
            <div className="rise mt-7 flex flex-wrap items-center gap-3 short:mt-4" style={{ "--i": 2 } as CSSProperties}>
              <button
                type="button"
                onClick={onStart}
                className="press group inline-flex h-15 short:h-13 items-center gap-2 rounded-full bg-ink pl-8 pr-6 text-[18px] font-semibold text-paper"
              >
                Get started
                <ArrowRight className="size-5 transition-transform duration-200 [transition-timing-function:var(--ease-out)] group-hover:translate-x-0.5" />
              </button>
              {secondary && (
                <button
                  type="button"
                  onClick={secondary.onClick}
                  className="press inline-flex h-15 short:h-13 items-center rounded-full bg-card px-7 text-[17px] font-semibold text-ink hover:bg-line-soft"
                >
                  {secondary.label}
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Live demo + how it works */}
      <section className="relative mx-auto grid w-full max-w-6xl items-center gap-12 px-page pb-20 pt-14 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:gap-20 lg:pb-28 lg:pt-20">
        <div className="glass-panel relative overflow-hidden rounded-[28px] px-5 pb-0 pt-6 sm:px-8">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="text-[14px] text-ink-soft">Try it, tap a class</div>
              <div key={demo.id} className="swap-in poster mt-1 text-[34px] leading-none">{demo.name}</div>
            </div>
            <dl className="tabular flex gap-5 text-right text-sm">
              <div>
                <dt className="text-ink-faint">Now</dt>
                <dd className="poster text-[26px] leading-tight"><AnimatedNumber value={demo.current} suffix="%" /></dd>
              </div>
              <div>
                <dt className="text-ink-faint">Target</dt>
                <dd className="poster text-[26px] leading-tight"><AnimatedNumber value={demo.target} decimals={0} suffix="%" /></dd>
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
          <h2 className="poster text-[64px] leading-[0.9] sm:text-[84px]">Less guessing</h2>
          <ol className="mt-10 space-y-6">
            {STEPS.map((s, i) => (
              <li key={s.lead} className="grid grid-cols-[2.2rem_minmax(0,1fr)] gap-x-3">
                <span aria-hidden className="poster text-[38px] leading-[0.8] text-accent-mark">{i + 1}</span>
                <span>
                  <span className="block text-xl font-semibold tracking-[-0.02em]">{s.lead}</span>
                  <span className="mt-1 block max-w-sm text-ink-soft">{s.body}</span>
                </span>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Focus teaser: a session most of the way through. */}
      <section className="mx-auto grid w-full max-w-6xl items-center gap-x-16 gap-y-8 px-page pb-24 lg:grid-cols-[minmax(0,1fr)_400px]">
        <div>
          <h2 className="poster text-[92px] leading-[0.86] sm:text-[132px]">Lock in</h2>
          <p className="mt-4 max-w-md text-pretty text-[18px] leading-snug text-ink-soft">
            Every ray is a minute. Gentle lets you out with a tap, Firm makes you hold to quit, Locked means it&apos;s done when it&apos;s done.
          </p>
          <ul className="mt-6 flex flex-wrap gap-2 text-[15px] font-medium">
            {["TikTok", "Instagram", "YouTube", "Snapchat"].map((app) => (
              <li key={app} className="flex h-10 items-center gap-2 rounded-full bg-card px-4">
                <Lock className="size-3.5" />
                {app}
              </li>
            ))}
          </ul>
        </div>
        <div ref={setFrame} className="flex justify-center">
          {archW > 0 && (
            <div className="relative overflow-hidden rounded-[36px]" role="img" aria-label="A focus session with 13 minutes and 2 seconds left" style={{ width: archW, height: Math.round(archW * 1.5) }}>
              <FocusPoster id="welcome-focus" w={archW} h={Math.round(archW * 1.5)} top={26} horizon={Math.round(archW * 1.22)} shore={archW * 1.5 + 60}
                text={["13", "02"]} rays={45} lit={0.71} bloom={0.71} grow={0.71} />
            </div>
          )}
        </div>
      </section>

      {!children && (
        <section className="mx-auto w-full max-w-6xl px-page pb-16">
          <button
            type="button"
            onClick={onStart}
            className="press sun-button group inline-flex h-15 items-center gap-2 rounded-full pl-8 pr-6 text-[18px] font-semibold"
          >
            Get started
            <ArrowRight className="size-5 transition-transform duration-200 [transition-timing-function:var(--ease-out)] group-hover:translate-x-0.5" />
          </button>
        </section>
      )}

      {children && (
        <section id="account" className="relative mx-auto w-full max-w-6xl scroll-mt-6 px-page pb-20">
          <div className="mx-auto max-w-md rounded-[28px] bg-card p-6 shadow-[var(--shadow-pop)] ring-1 ring-line sm:p-8">
            {children}
          </div>
        </section>
      )}

      <footer className={cx("mx-auto flex w-full max-w-6xl gap-4 px-page pb-8 text-sm text-ink-faint")}>
        <Link href="/privacy" className="tap hover:text-ink">Privacy</Link>
        <Link href="/terms" className="tap hover:text-ink">Terms</Link>
      </footer>
    </div>
  );
}
