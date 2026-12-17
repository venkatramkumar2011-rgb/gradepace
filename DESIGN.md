---
name: GradePace
description: Know the grade you need, where your study hours go, and lock in to do them.
colors:
  paper: "#f5eedd"
  card: "#fbf7ec"
  field: "#fffcf5"
  line: "#d8cfba"
  line-soft: "#e8e0cc"
  ink: "#0f2e40"
  ink-soft: "#33586d"
  ink-faint: "#556f7d"
  accent: "#f3946b"
  accent-ink: "#a9451a"
  sun-1: "#f3946b"
  sun-2: "#f5c6a8"
  sun-3: "#84b3ce"
  sun-4: "#16587b"
  dark-paper: "#0c2533"
  dark-card: "#123247"
  dark-ink: "#f5eedd"
typography:
  display: "Britney (Fontshare, ITF Free Font License), 700-800"
  wordmark: "Tanker (Fontshare, ITF FFL) + Britney Bold"
  body: "Geist"
rounded:
  control: "12px"
  surface: "22px"
  panel: "28px"
  pill: "9999px"
---

# Design System: GradePace

## The idea

A warm sun over a calm night. The logo is a rounded 12-bump sun filled with a tangerine, peach, sky and deep-blue gradient; the whole app is lit by that sun. Light mode is Merino paper in daylight; dark mode is night Venice with the sun glowing through. The palette is expected to change: every color is a token in `src/app/globals.css`, and the four `--sun-*` tokens drive every glow, ring, ray and gradient, so a new palette is a handful of lines.

## Type

- **Britney** for headlines and big numbers (`.display`, `.display-em`). It is the "Pace" of the logo, slanted and bold, so screens and logo speak with one voice. One emphasized word per headline is heavier and colored (`text-accent-ink` / `text-accent-mark`).
- **Tanker + Britney** for the wordmark (`<Wordmark />`): GRADE in Tanker, Pace in Britney Bold.
- **Geist** for everything you read and tap, with tabular numbers.

## Surfaces

- `.surface`: everyday cards. Soft top light, hairline border, tinted shadow, no blur (lists stay fast).
- `.glass-panel`: hero panels (Focus setup). Frosted with `backdrop-filter`, lit top edge.
- `.sheet-surface`: every modal. Bottom sheet on phones, centered card on larger screens.
- `.tabbar`: the floating glass dock (phone) / rail (desktop).
- Reduced transparency swaps glass for solid cards.

## Motion

Everything moves on a few shared curves: `--ease-out` for entrances, `--ease-drawer` (iOS sheet curve) for sheets and screen slides, `--spring` (slight overshoot) for the tab pill.

- **Screens** slide sideways toward the tab you tapped (View Transitions), with a little blur; the tab pill travels as its own shared element.
- **Sheets** rise from the bottom and follow your finger down; let go past a third of the way, or flick, and they close. Escape, the X and the backdrop all play the same exit.
- **Theme** changes grow out of the control you tapped as a circle (View Transition clip-path), 720 ms.
- **Focus** opens as a full-screen night sky: React Bits Light Rays from the top, a breathing sun behind a gradient progress ring.
- **Hold to confirm** (ending a Firm or Locked focus session): a fill sweeps slowly while pressed, snaps back fast on release.
- **Press feedback**: everything pressable scales to 0.97.
- Reduced motion: no slides, rays or breathing; screens and sheets just fade.

## Screens

Home (where you stand in one sentence, Focus shortcut, coming up, classes), Courses (one class on the grade dial), Week (study hours ranked), Calendar (month / week / day), Focus (how long, how strict, what to block, then the session).

## Rules

- Status colors (`ok`, `warn`, `bad`) only mean status.
- No white text on tangerine; text on accent is `on-accent`.
- Colors only through tokens. Never hard-code a hex in a component (the Focus overlay's white text on its own night background is the one deliberate exception).
