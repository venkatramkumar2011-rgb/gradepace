# Separate Screens + Welcome Page Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Split GradePace into Home / Course / This week screens with a bold green-and-orange world, an arc grade dial, and a gradient-blob welcome page.

**Architecture:** One client page keeps the single store; a hash router (`src/lib/route.ts`) picks the screen and screen changes run inside `document.startViewTransition`. Pure geometry for the dial lives in `src/lib/dial.ts`. Screens are separate components under `src/components/screens/`.

**Tech Stack:** Next.js 16, React 19, Tailwind v4, next/font (Geist, Bodoni Moda), Node test runner.

**Spec:** `docs/superpowers/specs/2026-12-14-screens-and-welcome-design.md`

## Global Constraints

- Same features, data and grade math; existing 45 tests keep passing.
- Strict CSP: no external scripts/styles/fonts at runtime (next/font self-hosts).
- Orange accent only for primary actions and the selected dial point; status colours stay semantic.
- Every motion has a reduced-motion fallback.
- No em dashes in new UI copy.

## Review Focus

- Unknown or stale hash (`#/course/deleted-id`, `#/nope`): falls back to Home / first course, never a blank screen.
- Zero courses: Course and This week screens show the add-coursework empty state.
- One course: dial ring still renders, label centred, no rotation maths dividing by zero.
- Many courses (8+) with long names: labels stay on the arc without overlapping (spread capped, names truncated).
- Browsers without View Transitions: screen switch still works instantly.

---

### Task 1: Hash router

**Files:** Create `src/lib/route.ts`, `src/lib/route.test.ts`; modify `package.json` test glob (already `src/lib/*.test.ts`).

**Interfaces:**
- Produces: `type Route = { screen: "home" } | { screen: "course"; courseId: string | null } | { screen: "week" }`; `parseRoute(hash: string): Route`; `routeToHash(r: Route): string`; `useRoute(): [Route, (r: Route) => void]` (client hook; navigation wrapped in `document.startViewTransition` when available).

- [ ] Test `parseRoute`: `""`, `"#/"`, `"#/nope"` → home; `"#/course/abc"` → course abc; `"#/course"` → course null; `"#/week"` → week; `routeToHash` round-trips each.
- [ ] Run `npm test`, expect fail; implement; expect pass; commit.

### Task 2: Dial geometry

**Files:** Create `src/lib/dial.ts`, `src/lib/dial.test.ts`.

**Interfaces:**
- Produces: `labelAngles(count: number, selected: number, spread?: number): number[]` (degrees, 0 = top, selected label at 0, neighbours `spread` apart, default 26, clamped so the outermost sits within ±80); `gradeToAngle(pct: number): number` (0% → -90, 100% → +90, clamped); `arcPath(cx, cy, r, fromDeg, toDeg): string` (SVG path, 0 = top, clockwise).

- [ ] Tests: `labelAngles(1,0)` = `[0]`; `labelAngles(3,1)` = `[-26,0,26]`; `labelAngles(9,0)[8] <= 80`; `gradeToAngle(50)` = 0, `(0)` = -90, `(120)` = 90; `arcPath(0,0,10,-90,90)` starts `M -10 0`.
- [ ] Run fail, implement, run pass, commit.

### Task 3: World tokens, fonts, blob

**Files:** Modify `src/app/globals.css`, `src/app/layout.tsx`, `src/lib/theme.ts`, `src/app/manifest.ts`; create `src/components/Blob.tsx`.

- Light: ground #eef2ec, card #ffffff, ink #0f2a24, accent #ff6a2b (on-accent #fff). Dark (default feel): ground #0b211d, card #11302a, line #1f4239, ink #eef3e6, accent #ff7a3d (on-accent #1a0a02). Add `--font-display` (Bodoni Moda italic) and `.display-em` class.
- `Blob({ className })`: aria-hidden absolutely positioned blurred gradient shapes (orange, coral, violet, blue) with morphing border-radius keyframes; static under reduced motion.
- [ ] Lint + tsc clean; commit.

### Task 4: App shell + navigation

**Files:** Create `src/components/AppShell.tsx`, `src/components/NavBar.tsx`; modify `src/components/Dashboard.tsx` (becomes the shell's data/modals owner) .

**Interfaces:** Consumes `useRoute`. Shell renders header, the current screen, bottom tab bar (<1024px) / left rail (>=1024px), and existing modals.

- [ ] Stale course id in route → first course; zero courses → empty state on every screen.
- [ ] Commit.

### Task 5: Home, Course, This week screens

**Files:** Create `src/components/screens/HomeScreen.tsx`, `CourseScreen.tsx`, `WeekScreen.tsx`, `src/components/GradeDial.tsx`; modify `src/components/CourseCard.tsx` to export `UpcomingRow`, `WhatIfPanel`, `GradedList`.

**Interfaces:** `GradeDial({ courses: {id,name}[], selectedId, current, target, needed, status, onSelect(id) })` uses Task 2 helpers.

- [ ] Ring rotates (transform transition) to the selected course; labels are buttons; keyboard arrows move selection.
- [ ] Commit.

### Task 6: Welcome page

**Files:** Create `src/components/Welcome.tsx`; modify `src/components/AuthScreens.tsx` (Landing uses Welcome with the auth panel), `src/components/AppGate.tsx` (local mode: Welcome on first visit, flag `gradepace:welcomed`).

- [ ] Get started sets the flag and enters the app; account mode shows the auth panel in the welcome flow.
- [ ] Commit.

### Task 7: Verify

- [ ] Phone 375 + desktop 1280, light + dark, every screen; reduced motion; `npm test`, lint, tsc, impeccable detect; push to `redesign` (PR #2).
