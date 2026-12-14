---
name: GradePace
description: The grade you need, and where your study hours should go.
colors:
  paper: "#f6f6f7"
  card: "#ffffff"
  field: "#ffffff"
  line: "#e3e3e8"
  line-soft: "#eeeef1"
  ink: "#17181c"
  ink-soft: "#5b5d68"
  ink-faint: "#73757f"
  accent: "#2f55e4"
  accent-strong: "#2445c4"
  accent-soft: "#eaeffd"
  on-accent: "#ffffff"
  ok: "#18794e"
  ok-soft: "#e5f3eb"
  warn: "#9a5a00"
  warn-soft: "#fbf0dd"
  bad: "#c42f2a"
  bad-soft: "#fbe8e7"
  dark-paper: "#0f1012"
  dark-card: "#17181b"
  dark-line: "#2a2b31"
  dark-ink: "#ececf0"
  dark-ink-soft: "#a2a4af"
  dark-accent: "#7b96ff"
  dark-on-accent: "#0b1026"
typography:
  summary:
    fontFamily: "Geist, ui-sans-serif, system-ui, sans-serif"
    fontSize: "27px (34px from 640px)"
    fontWeight: 600
    lineHeight: 1.18
    letterSpacing: "-0.028em"
  stat:
    fontFamily: "Geist, ui-sans-serif, system-ui, sans-serif"
    fontSize: "26px (30px from 640px)"
    fontWeight: 600
    lineHeight: 1
    letterSpacing: "-0.035em"
  title:
    fontFamily: "Geist, ui-sans-serif, system-ui, sans-serif"
    fontSize: "17px"
    fontWeight: 600
    letterSpacing: "-0.015em"
  section:
    fontFamily: "Geist, ui-sans-serif, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 600
    letterSpacing: "-0.01em"
  body:
    fontFamily: "Geist, ui-sans-serif, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.6
  meta:
    fontFamily: "Geist, ui-sans-serif, system-ui, sans-serif"
    fontSize: "12-13px"
    fontWeight: 400
rounded:
  control: "8px"
  surface: "16px"
  sheet: "20px"
  pill: "999px"
spacing:
  card-x: "20px"
  stack: "16px"
  section: "40px"
components:
  button-primary:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.on-accent}"
    rounded: "{rounded.control}"
    height: "40px"
    padding: "0 16px"
  button-primary-hover:
    backgroundColor: "{colors.accent-strong}"
  button-secondary:
    backgroundColor: "{colors.card}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    height: "40px"
  button-ghost:
    textColor: "{colors.ink-soft}"
    rounded: "{rounded.control}"
    height: "32px"
  surface:
    backgroundColor: "{colors.card}"
    rounded: "{rounded.surface}"
  input:
    backgroundColor: "{colors.field}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    height: "36px"
  status-chip:
    rounded: "{rounded.pill}"
    padding: "2px 8px"
---

# Design System: GradePace

## Overview

The category standard, done carefully: a calm, quiet tool at the level of Linear, Things 3 and Flighty. Students open it when they are stressed about a grade, so it leads with one plain sentence ("You're averaging 91.4% (A-). Organic Chemistry needs 91.3% on what's left.") rather than a wall of stat cards. Everything else is one tap away. Light and dark are both first-class; the theme follows the device unless the student picks one.

## Colors

Restrained: cool neutrals plus one cobalt accent. Values live as CSS variables in `src/app/globals.css` (`:root` for light, `:root[data-theme="dark"]` for dark) and reach Tailwind through `@theme inline` (`bg-card`, `text-ink-soft`, ...).

### Primary
Cobalt (`accent` #2f55e4, dark #7b96ff): primary buttons, links, the selected state, focus rings, slider fill, the logged part of a course's runway. Nothing decorative.

### Neutral
`paper` is the page, `card` raised surfaces, `line` / `line-soft` hairlines, `ink` / `ink-soft` / `ink-faint` three text levels.

### Named Rules
- **Status colours mean status.** `ok`, `warn`, `bad` (with `-soft` backgrounds) only ever mark on track, stretch and out of reach. Never use them for decoration or emphasis.
- **One accent.** No second brand colour.

## Typography

One family: Geist (self-hosted through `next/font`), with tabular numerals for every number. No serif and no display face. Hierarchy comes from size and weight with negative tracking on large sizes, not from changing fonts.

### Hierarchy
summary sentence 27/34px semibold > stat numbers 26/30px semibold > course title 17px semibold > section heading 15px semibold > body 14px > meta 12-13px.

### Named Rules
- **No eyebrows.** No small uppercase tracked labels above headings. Section headings are sentence case.

## Layout

Max width 1152px (`max-w-6xl`). Below 1024px a single column: header, summary, courses. From 1024px a second 340px column, "This week", which sticks to the top. Cards pad 20px horizontally. Lists inside cards are full-bleed rows separated by space; only groups get a hairline.

## Elevation & Depth

Flat with hairlines. Surfaces get a 1px `line` border plus `--shadow-surface` (barely there in light, none in dark). Floating things (menus, sheets, toasts) get `--shadow-pop`. No glass, no blur.

## Shapes

Controls 8px, surfaces 16px, bottom sheets 20px top corners, status chips fully round.

## Components

### Buttons
Primary (cobalt), secondary (card + hairline), ghost (text only), danger (red outline). Every pressable element carries `.press`: scales to 0.97 on press over 160ms with a strong ease-out.

### Cards / Containers
`.surface`: card background, hairline, 16px radius. Course cards stack: title + status chip, now / needed / target, runway bar, one-sentence explanation, upcoming (first three, then "Show N more"), graded (collapsed).

### Inputs / Fields
36px, hairline border; on focus the border turns cobalt with a soft 3px cobalt ring. Labels above, 13px.

### Sheets
`Modal` is a bottom sheet on phones (grab handle, slides up on the iOS drawer curve, 380ms) and a centred dialog from 640px (scale 0.97 to 1, 200ms).

### Signature: the budget reflow
Dragging the study budget reflows every course's hours at once: numbers roll (520ms, quart ease-out) and bars glide on `--ease-out`.

## Do's and Don'ts

### Do:
- Lead each screen with the answer in plain words.
- Hide reasoning one tap away (`Collapse`) instead of showing it all.
- Theme browser surfaces too: selection, caret, focus ring, scrollbars.
- Honour reduced motion: sheets fade, nothing presses or slides.

### Don't:
- Don't add stat-card grids, eyebrows, gradient text or decorative dots.
- Don't use status colours as accents.
- Don't animate things people do dozens of times (typing, keyboard actions).
