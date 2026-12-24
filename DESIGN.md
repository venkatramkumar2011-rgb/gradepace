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
  wordmark: "Tanker, with drawn arches for the A's"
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

The page follows the day outside: a blush sunrise, a golden day, an apricot sunset, then the same shore under a pink moon with cream type.

The scenery never stops at the first screen. Sunbeams lie across the sand, bougainvillea grows down both edges as you scroll, and the tide comes in at the bottom.

## The logo

A lotus on the sea in front of the rising sun, or the moon in dark mode (`<LogoMark />`). It is painted by the app's own scene engine: `scripts/logo-art` makes every icon and opening screen, so change it there and never by hand.

## Type

- **Tanker** (`.poster`) for headlines and big numbers. Huge, uppercase, tight. One per screen: your name on Home, the minutes on Focus.
- **The name** is GRADEPACE in Tanker with an arch for each A and a small sun inside it (`<Wordmark />`).
- **Geist** for everything you read and tap, with tabular numbers.

## Color

Sand and stucco for the page, ink for text, sun yellow for the one main action (always with ink on it), cobalt for links, bougainvillea pink for "ahead" and flowers. Sunset orange is for bars and rays. **No yellow at night**: buttons, bars, rays and the moon turn pink and violet (`--accent`, `--warm-1`, `--warm-2`). At sunrise and sunset only the sand and what sits on it change. Every color is a token in `src/app/globals.css`; scene palettes live in `src/components/scene/palettes.ts`.

## Theme

One picker, a whole day painted left to right (`SkyPicker`): **Auto** (the default) or always Sunrise, Day, Sunset or Night. Auto follows a sunrise and sunset worked out on the device (`src/lib/theme.ts`), blends from one sky to the next, and moves the sun across the picture. No location is asked for. `data-sky` on `<html>` is the sky, `data-theme` is light or dark.

## The painted scenes (`src/components/scene/`)

- `gl.ts`: one shared WebGL painter that draws into plain canvases. Skies, countable rays, sea, foam and grain.
- `flora.ts`: bougainvillea, hibiscus and lotus, drawn once and reused.
- `HomeScene`: an arch per class, and the coastline that is your average over time. The flowers climb from the ground and spill over the wall every time you come home.
- `CourseScene`: one class's grade history as the shore, with a dotted line to the goal.
- `WeekSun`: the calendar week as sun rays. Longer means more work; a flower is a test.
- `FocusPoster`: the timer, full bleed. Digits as wide as the screen stand in the sea in front of the sun; each ray is a set slice of time (`raysFor`), a flower grows up through the numbers, and bougainvillea climbs the edges until it meets at the top and fills the corners, never over the numbers.
- `SkyBand`: the sun and sea behind every other headline.
- `PageScenery`: what's behind the rest of every page: sunbeams, edge vines, the tide.
- `water.ts`: water you can touch. Taps ripple, a finger or mouse leaves a wake, scrolling sends the sea up the beach, tilting an Android phone leans it. Never two seas on screen at once.

Scenes play an intro once (Home every time), then tick slowly, stop when off screen or behind a sheet, and stay still for reduced motion.

### Keeping it fast
- Moving water is drawn straight to its own small WebGL canvas (`pane` in `gl.ts`), never drawn elsewhere and copied over every frame. In Safari that copy is what made the sea trail a second behind the page.
- Anything that follows the scroll does it in CSS (`animation-timeline: scroll()`), with a script only where that's missing.
- The carousel's WebGL, shaders and cards are made ahead of time while the app is idle (`Warmup.tsx`) and kept when you leave Courses.
- A number is plain text until it first changes (`AnimatedNumber`). A screenful of rolling digits that aren't rolling costs Safari two or three frames.
- No big blurs behind things that move.
- Time it in a real Safari, not only Chrome: they are slow at different things.

### The Home Screen widgets

The same arch, small, on iPhone and Android: rays lit up to the grade so far, flowers that only meet at the goal, the
number you need in Tanker on the sun. Nothing due is the sun fully out and the arch in full
bloom. On tinted and clear Home Screens it becomes a line drawing with the same rays. On the
Lock Screen, one ray is lit for each day left. A locked phone or "Hide grades" puts the rays
out and shows everyone the same flowers.

The wide size adds "After that": the next two things as plain rows with a line between them and
the day on the right, like every list in the app. No icons. iPhone uses Tanker and Geist, the same
files as the site. Android can't read Tanker's file, so the big type there is the phone's own
condensed bold.

## Surfaces

- Lists sit straight on the page with a line between rows. Cards are for forms and things you pick up.
- Settings for a screen are rows that say what's set now ("Blocking: 4 apps, firm") and open a sheet. No boxes to fill in on the page itself.
- Checking work off is a circle in the class's color. A flower is a test.
- `.surface`: soft top light, hairline border, no blur (lists stay fast).
- `.sheet-surface`: every modal. Bottom sheet on phones, centered card on larger screens.
- `.tabbar`: the floating glass dock (phone) / rail (desktop).
- Reduced transparency swaps glass for solid cards.

## Motion

Shared curves: `--ease-out` for entrances, `--ease-drawer` for sheets and screen slides, `--spring` for the tab pill.

- **Screens** fade through each other, the new one drifting in from the side of the tab you tapped. The tab bar's pill moves the moment you tap. This is plain CSS, not View Transitions: Safari froze for a third of a second taking its pictures of a page this big (`useRoute.ts`).
- **Sheets** rise from the bottom and follow your finger down. However you close one (X, Save, Cancel, swipe), it slides all the way off the screen, keyboard up or not (`offScreen`).
- **Sections** further down fade in over the first 130 px you scroll them into view, so nothing readable stays grey.
- **Sky** changes grow out of the control you tapped as a circle.
- **The account button** stretches from its own circle into the menu, and folds back into it.
- **Hold to confirm** ends a Firm or Locked session: fills slowly, snaps back fast.
- **Press feedback**: everything pressable scales to 0.97.
- Reduced motion: no slides or moving water; screens and sheets just fade.

## Screens

The header is only the date and a round button with your initial. Everything about you and the app (name, sky, Canvas, settings, account) is behind that button.

Four tabs, and each thing lives in one of them:

- **Home**: hello, by name (`src/lib/greeting.ts`), arches (a second row when they don't fit in one, never off the side), coastline, then one list of what's next. It never opens with what's going wrong. Nothing to set up or start here.
- **Courses**: one class. Glass carousel, what you need, its work. A card is one color, one flower, the name and the grade, nothing else, and neighbors never share either. The words keep well clear of the edges, where the glass bends. Always three whole cards, none cut off. Tapping a side card switches to it; tapping the middle one enlarges it.
- **Calendar**: Week (the sun and its rays), Month, Day. Day is a student's planner: a to-do list you check off, then the day hour by hour with school folded into one block and free time you can tap to fill. Study hours for the week are set in "Plan my study time".
- **Focus**: the only place a timer starts. A poster you set: the minutes, one row of round buttons, Lock in. What's blocked, scheduled and who's with you are plain rows below that open a sheet. Friends are little suns whose rays fill in. Several classes can share a session (`ClassMix`): drag the cuts in a block, or give each Pomodoro round its own class. Each class keeps its color, and its own minutes.

### Screen sizes
GradePace fits every iPhone and iPad, both ways up, and an iPhone Duo folded, open or half open.

- **Tall** (phones, the Duo folded, iPads upright): things stack, and the tab bar is at the bottom.
- **`rail:`** (1024 px and wider, or short): the tab bar stands along the left edge.
- **`short:`** (600 px and wider, 700 px or less tall, on its side: a phone turned, a Duo open): things sit side by side. The numbers in Focus are beside the controls, the week's sun is beside its heading, and Home's arches are lower. In code, `useShort()`.
- The scenery always reaches every edge of the glass. Words and buttons keep clear of the notch, the clock and the home bar with `px-page` and `px-float`. On a Duo the clock is at the **right** (84 px), not the top, so never pad only the top.
- Flowers fill the space beside the words and stop there. The sun and moon stay below the words, so text is never on a pale moon.
- Measure with a `ResizeObserver` or a media query's `change`. The window's `resize` comes too early when a Duo unfolds.
- Pop-ups stay above the on-screen keyboard, with the field you're typing in and the buttons in view, also after a turn (`useKeyboardRoom`). With a phone on its side there's room for one field, so the whole sheet scrolls.
- iPhones and iPads draw date and time boxes their own way: too wide, and blank when empty. The fix and the "Pick a date" hint are in `globals.css`; check new ones on a real simulator, since a computer's browser never shows it.
- A picture that ends partway down the page thins its flowers out before it ends (`climb`'s `foot`), and the page's own flowers go all the way down, behind the home bar.

## Rules

- Status colors (`ok`, `warn`, `bad`) only mean status.
- Text on yellow is always ink (`on-accent`), never white.
- UI colors only through tokens. Scene code may use its own palette.
- Say it once. No line that explains what the screen already shows; hints are only for things you couldn't guess, can't undo, or need to know about your privacy.
- A class or assignment name is never cut off with "…". It wraps, then shrinks (`fitText.ts`, `.whole`).
- Deleting anything asks first (`confirmFirst`) and can be undone after (`offerUndo`).
- Only say "Offline" after checking: Safari's own flag is wrong sometimes (`online.ts`).
- No tile patterns and no petals drifting over content.
- "Hide grades" must also hide anything that gives a grade away: points behind, bloom height, lit rays.
