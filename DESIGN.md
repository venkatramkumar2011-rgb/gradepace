---
name: GradePace
description: Know the grade you need, where your study hours go, and lock in to do them.
colors:
  paper: "#f8edd5"
  card: "#fffaf0"
  field: "#fffdf8"
  line: "#e2d3b5"
  line-soft: "#efe2c6"
  ink: "#15110f"
  ink-soft: "#5f5447"
  ink-faint: "#736756"
  accent: "#ffc91f"
  accent-ink: "#1b3fd6"
  accent-mark: "#e2571c"
  bloom: "#c00f66"
  dark-paper: "#111741"
  dark-card: "#1b2360"
  dark-ink: "#fdf1dc"
typography:
  display: "Tanker (Fontshare, ITF Free Font License)"
  wordmark: "Tanker + Britney Bold (Fontshare, ITF Free Font License)"
  body: "Geist"
rounded:
  control: "12px"
  surface: "22px"
  panel: "28px"
  pill: "9999px"
---

# Design System: GradePace

## The idea

A Mediterranean poster you can use. White arches, bougainvillea, a big sun with rays, and the sea. Every picture shows something real: flowers grow as a grade nears its goal, the shoreline is the grade graph, sun rays count minutes or days. If a drawing doesn't show anything, it stays small or goes.

Night is the same place after dark: indigo sky, a lilac moon, cream type.

## Type

- **Tanker** (`.poster`) for headlines and big numbers. Huge, uppercase, tight. One per screen.
- **Tanker + Britney** for the wordmark only (`<Wordmark />`).
- **Geist** for everything you read and tap, with tabular numbers.

## Color

Sand and stucco for the page, ink for text, sun yellow for the one main action (always with ink on it), cobalt for links, bougainvillea pink for "ahead" and flowers. Sunset orange is for bars and rays. Every color is a token in `src/app/globals.css`; scene palettes live in `src/components/scene/palettes.ts`.

## Theme

Light, Dark, or **Time of day** (the default): dawn, day, sunset and night follow a sunrise and sunset worked out on the device (`src/lib/theme.ts`). No location is asked for.

## The painted scenes (`src/components/scene/`)

- `gl.ts`: one shared WebGL painter that draws into plain canvases. Skies, countable rays, sea, foam and grain.
- `flora.ts`: bougainvillea, hibiscus and lotus, drawn once and reused.
- `HomeScene`: an arch per class, and the coastline that is your average over time.
- `CourseScene`: one class's grade history as the shore, with a dotted line to the goal.
- `WeekSun`: the calendar week as sun rays. Longer means more work; a flower is a test.
- `FocusArch`: the timer. Each ray is a set slice of time (`raysFor`).
- `SkyBand`: the sun and sea behind every other headline.

Scenes play an intro once, then tick slowly, stop when off screen, and stay still for reduced motion.

### The iPhone widget

The same arch, small: rays lit up to the grade so far, flowers that only meet at the goal, the
number you need in Tanker on the sun. Nothing due is the sun fully out and the arch in full
bloom. On tinted and clear Home Screens it becomes a line drawing with the same rays. On the
Lock Screen, one ray is lit for each day left. A locked phone or "Hide grades" puts the rays
out and shows everyone the same flowers.

## Surfaces

- Lists sit straight on the page with a line between rows. Cards are for forms and things you pick up.
- `.surface`: soft top light, hairline border, no blur (lists stay fast).
- `.sheet-surface`: every modal. Bottom sheet on phones, centered card on larger screens.
- `.tabbar`: the floating glass dock (phone) / rail (desktop).
- Reduced transparency swaps glass for solid cards.

## Motion

Shared curves: `--ease-out` for entrances, `--ease-drawer` for sheets and screen slides, `--spring` for the tab pill.

- **Screens** slide sideways toward the tab you tapped (View Transitions).
- **Sheets** rise from the bottom and follow your finger down.
- **Theme** changes grow out of the control you tapped as a circle.
- **Hold to confirm** ends a Firm or Locked session: fills slowly, snaps back fast.
- **Press feedback**: everything pressable scales to 0.97.
- Reduced motion: no slides or moving water; screens and sheets just fade.

## Screens

Home (the class to work on, arches, coastline, what's next), Courses (one class: glass carousel and what you need), Week (study hours), Calendar (rays / month / week / day), Focus (the arch, then the session).

## Rules

- Status colors (`ok`, `warn`, `bad`) only mean status.
- Text on yellow is always ink (`on-accent`), never white.
- UI colors only through tokens. Scene code may use its own palette.
- No tile patterns and no petals drifting over content.
- "Hide grades" must also hide anything that gives a grade away: points behind, bloom height, lit rays.
