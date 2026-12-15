# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

High school and college students, equally. High schoolers juggle AP/honors classes and care about GPA for applications; college students live in syllabus-heavy courses with big weighted exams. Most visits are quick phone checks (right after a grade posts, between classes, in bed at night); planning sessions on a laptop (e.g. Sunday night, mapping out the study week) matter just as much.

## Product Purpose

GradePace tells a student, per course, what average they need on the remaining work to hit their target grade, and splits a weekly study-hour budget across courses based on that gap, upcoming weight and difficulty. Success: a student opens it, knows in seconds where they stand and what to study this week, and trusts the numbers.

## Positioning

Not a gradebook mirror: it works backwards from the grade you want to the hours you should spend. All grade math is deterministic (`src/lib/gradeEngine.ts`); no AI produces any number.

## Operating Context

Courses come in from Canvas (token-based sync, auto-updates while open), a paste from MiStar or any school portal, an AI or pattern-parsed syllabus, or manual entry. Optional free accounts sync across devices; guests keep data in the browser. Installs as a home-screen PWA; grade-alert push notifications for account users.

## Capabilities and Constraints

- Features: target-grade requirements, GPA and letter grade, weekly study allocation with a budget slider, What-if projections, Canvas import/sync, MiStar paste, syllabus import, backup/restore, accounts, push alerts, light/dark/auto theme.
- Next.js 16 + React 19 + Tailwind v4. Strict CSP in production (self-hosted scripts, styles and fonts only; inline scripts/styles allowed).
- Existing tests cover the engine, parsers and server; UI redesign must not change behavior.
- Undecided: calendar/planner integration (proposed, not yet approved).

## Brand Commitments

None binding. The user said nothing is off-limits visually ("go wild"); the name GradePace, the logo, colors and fonts may all change. Features and behavior stay.

## Evidence on Hand

Demo data in `src/lib/seed.ts` (Organic Chemistry, Intro to Psychology) is synthetic. No testimonials, user counts, or school partnerships exist; do not invent them.

## Product Principles

1. The number first: where you stand and what you need should read in one glance.
2. Honest math: show how a number was reached when asked; never fake precision.
3. Calm under pressure: students open this when stressed about a grade; the interface lowers the heart rate instead of raising it.
4. Thumb-first, desk-ready: every flow works one-handed on a phone and scales up to a planning session on a laptop.
