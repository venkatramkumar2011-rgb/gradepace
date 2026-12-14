---
name: GradePace
description: Know the grade you need, and where your study hours should go.
colors:
  paper: "#eef2ec"
  card: "#ffffff"
  field: "#ffffff"
  line: "#d5dfd7"
  line-soft: "#e4ebe5"
  ink: "#0f2a24"
  ink-soft: "#46605a"
  ink-faint: "#5f746e"
  accent: "#ff6a2b"
  accent-strong: "#ff8148"
  accent-soft: "#ffe6da"
  accent-ink: "#b93d0a"
  on-accent: "#1d0b02"
  ok: "#13744a"
  ok-soft: "#dff1e7"
  warn: "#866500"
  warn-soft: "#f7efcc"
  bad: "#c22d28"
  bad-soft: "#fbe6e4"
  dark-paper: "#0a201b"
  dark-card: "#0f2b25"
  dark-line: "#1e4138"
  dark-ink: "#eef3e6"
  dark-ink-soft: "#a7bcb2"
  dark-accent-ink: "#ff8f5e"
  blob-orange: "#ff6a2b"
  blob-coral: "#ff3d6e"
  blob-violet: "#7b5cff"
  blob-blue: "#3a6bff"
  blob-peach: "#ffb36b"
typography:
  hero:
    fontFamily: "Geist, ui-sans-serif, system-ui, sans-serif"
    fontSize: "64px / 112px / 132px (phone / sm / lg)"
    fontWeight: 600
    lineHeight: 0.95
    letterSpacing: "-0.055em"
  display:
    fontFamily: "Geist, ui-sans-serif, system-ui, sans-serif"
    fontSize: "40px, 44px, 48px, 52px, 56px, 64px, 68px, 84px, 88px"
    fontWeight: 600
    lineHeight: 1.04
    letterSpacing: "-0.045em"
  display-em:
    fontFamily: "Bodoni Moda, Didot, serif"
    fontStyle: italic
    fontWeight: 500
  headline:
    fontFamily: "Geist, ui-sans-serif, system-ui, sans-serif"
    fontSize: "22px, 26px, 28px, 30px, 34px"
    fontWeight: 600
    letterSpacing: "-0.03em"
  title:
    fontFamily: "Geist, ui-sans-serif, system-ui, sans-serif"
    fontSize: "17px, 18px, 19px"
    fontWeight: 600
    letterSpacing: "-0.02em"
  body:
    fontFamily: "Geist, ui-sans-serif, system-ui, sans-serif"
    fontSize: "13px, 14px, 15px"
    fontWeight: 400
    lineHeight: 1.6
  caps:
    fontFamily: "Geist, ui-sans-serif, system-ui, sans-serif"
    fontSize: "9px, 11px"
    fontWeight: 500
    letterSpacing: "0.16em"
rounded:
  control: "8px"
  panel: "16px"
  stage: "28px"
  pill: "999px"
spacing:
  card-x: "20px (32px from 640px)"
  section: "48px"
  rail: "96px"
components:
  button-cta:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.on-accent}"
    rounded: "{rounded.pill}"
    height: "56px"
  button-primary:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.on-accent}"
    rounded: "{rounded.control}"
    height: "40px"
  button-secondary:
    backgroundColor: "{colors.card}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    height: "40px"
  log-fab:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.on-accent}"
    rounded: "{rounded.pill}"
    size: "56px"
  panel:
    backgroundColor: "{colors.card}"
    rounded: "{rounded.panel}"
  dial-stage:
    backgroundColor: "{colors.card}"
    rounded: "{rounded.stage}"
  input:
    backgroundColor: "{colors.field}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    height: "36px"
---

# Design System: GradePace

## Overview

A bold, warm study tool for high school and college students, built from three references the team chose:

- **Piemaker:** deep green, one hot orange action, and options on a curved arc around a half circle.
- **Unseen Studio:** huge headlines that mix one italic word with plain type.
- **A fluid gradient shape:** a slowly morphing colour blob, plus oversized numerals.

The app has four places:

- **Welcome:** the gradient-blob hero and a live dial demo.
- **Home:** one big sentence about where you stand, then your classes as large rows.
- **Course:** one class at a time on the grade dial.
- **This week:** study hours ranked with giant 01 / 02 / 03 numerals.

Dark is the signature: deep green with cream text. Light is the same world in pale sage.

## Colors

The palette is greens plus one orange. Tokens live in `src/app/globals.css` (`:root` for light, `:root[data-theme="dark"]` for dark) and reach Tailwind through `@theme inline`.

### Primary
Orange `accent` (#ff6a2b) is used for:

- the main action (Get started, the Log grade button, primary buttons)
- the selected nav tab
- the dial's grade arc
- the rank-1 numeral
- the slider fill

Text on orange is near-black (`on-accent`), never white. Orange text on the page uses `accent-ink`.

### Neutral
`paper` is the page, `card` covers raised surfaces, `line` / `line-soft` are hairlines, and `ink` / `ink-soft` / `ink-faint` are three text levels.

### The blob
Orange, coral, violet and blue radial gradients, blurred and slowly morphing (`<Blob />`). It is atmosphere only. It appears behind the Welcome hero and the This week title, with fine grain on the hero.

### Named Rules
- **Status colours mean status.** `ok`, `warn` and `bad` only mark on track, stretch and out of reach.
- **One orange.** The blob is the only place other hues appear.

## Typography

- **Geist** is used everywhere, with tabular numerals.
- **Bodoni Moda italic** (`.display-em`) marks exactly one word in a big headline ("Know the *grade* you need.", "This *week*", the average on Home). The Unseen Studio reference pins this.
- **Wide-tracked caps** (`.caps`) are only for class names on the dial ring.

### Hierarchy
1. Hero: 64-132px
2. Display: 40-88px (screen titles, the Home sentence, week numerals)
3. Headline: 22-34px
4. Title: 17-19px
5. Body: 13-15px (18-20px for lead lines)
6. Meta and caps: 9-12px

### Named Rules
- **One serif word per headline.** Never a full line, never body text.
- **No eyebrows.** Week ranks are content, not section labels.

## Layout

- **Width:** max 1152px.
- **Phone nav:** a translucent tab bar at the bottom (Home, Courses, This week).
- **Desktop nav:** from 1024px it becomes a 96px rail on the left.
- **Hero headlines:** left-aligned and low in the viewport, with the blob drifting off the right edge.
- **Overflow:** the page clips horizontal overflow so the blob never widens it.

## Elevation & Depth

Surfaces are flat with 1px rings. Floating layers (menus, sheets, the sign-in panel) use `--shadow-pop`. The one main orange action on a screen gets a soft orange glow (`--glow`).

## Shapes

| Element | Radius |
| --- | --- |
| Controls | 8px |
| Panels and rows | 16px |
| Stages (dial card, demo card, sign-in card) | 28px |
| CTAs, the Log grade button, the logo mark, nav pills, chips | Fully round |

## Components

### Grade dial (signature)
`GradeDial` is a half circle:

- The inner arc fills to the current grade, with an ink tick at the target.
- Class names in caps ride the outer ring, with the selected one at the top over a dot.
- The needed average sits in the middle.

Tapping another name swings the ring (620ms, ease-in-out) and refills the arc. Arrow keys move the selection.

### Screens
Screens use hash routes (`#/`, `#/course/<id>`, `#/week`) in one page, so data never reloads. Switching screens is a View Transition: the old screen blurs up and out while the new one rises in. Switching class on the dial skips the crossfade so the dial's own motion reads.

### Buttons
- **Hero CTA:** orange pill, 56px.
- **Log grade button:** round orange button on the course stage. It scrolls to the next assignment and opens its score box.
- **Controls:** primary, secondary and ghost, at 8px radius.
- **Press feedback:** everything pressable scales to 0.97 on press.

### Rows
- **Home rows:** name and status on the left, a big "needed" number on the right.
- **Week rows:** giant numeral, name, status, a bar with no track, and hours. Tap a row to see why.

## Do's and Don'ts

### Do:
- Lead each screen with a huge plain statement.
- Keep reasoning one tap away.
- Stagger entrances (60ms steps).
- Honour reduced motion: the blob freezes, the dial snaps, screens just fade.

### Don't:
- Don't put the blob behind data you need to read.
- Don't put white text on orange.
- Don't use orange decoratively, or status colours as accents.
- Don't use two serif words in one headline.
