# Separate screens + welcome page (bold redesign)

## Intent
Krishav wants GradePace to look "really cool, not bland": separate screens instead of one long scroll, plus a striking welcome page. References he supplied: Piemaker (deep green, one hot orange action, options on a curved arc around a half-circle), Unseen Studio (huge headline mixing an italic word with plain type, airy space), and a fluid gradient-blob layout (flowing colour shape, oversized numerals, vertical side nav). Same features and math; only structure and look change.

## Goals / non-goals / anti-goals
- Goals: four places (Welcome, Home, Course, This week); phone-first with a bottom tab bar, desktop side rail; fluid transitions between screens; the arc grade dial as the signature.
- Non-goals: new features (calendar planner is separate), changing grade math, changing account/Canvas behaviour.
- Anti-goals: a costume that hurts reading numbers fast; janky motion; anything that breaks the strict CSP.

## Approaches considered
1. **One page, in-app screen switching (chosen).** A tiny hash router (`#/`, `#/course/<id>`, `#/week`) inside the existing client app; screen changes wrapped in the View Transitions API. Keeps the single store/provider, so no reload or re-hydration between screens; back button works.
2. Next.js routes per screen. Cleaner URLs, but the store provider lives inside the page and would remount and re-read storage on every navigation (flicker), and account/guest gating would be duplicated per route.
3. Tabs with no URL state. Simplest, but no back button or deep links.

## Design
- **World:** deep green ground (dark: #0c2420 family; light: pale sage with deep-green ink), cream text, one orange accent (#ff6a2b family) for primary actions and the selected point on the dial. Status colours stay semantic. A fluid gradient blob (orange, coral, violet, blue; CSS blurred shapes with morphing radius, static under reduced motion) is the glow behind Welcome and This week.
- **Type:** Geist for UI; Bodoni Moda italic for the one emphasised word in big headlines (pinned by the Unseen Studio reference); wide-tracked small caps on the arc labels.
- **Nav:** bottom tab bar on phones (Home, Course, This week), vertical rail on desktop.
- **Home:** the summary sentence at display size, GPA + study budget, then classes as big tappable rows (name, status, needed %) leading to the Course screen; Add menu.
- **Course:** Piemaker layout. Course name + status top; a half-circle dial at the bottom: an arc showing current grade with the target tick; the class names curved along an outer ring, the selected one dotted; tapping another rotates the ring and switches course. Big "needed" number in the dial; orange Log grade; upcoming list, What if, graded below.
- **This week:** classes ranked by hours with giant 01 / 02 / 03 numerals, hours and bars, budget slider; blob behind.
- **Welcome:** full-screen blob hero, headline "Know the *grade* you need." (italic word in Bodoni), one line of subtext, Get started. Below: a live mini dial demo and a short how-it-works. In account mode the sign-up / sign-in panel sits here; in local mode it shows on first visit (remembered in localStorage) and Get started enters the app.
- Modals, data and all existing flows unchanged.

## Left to the builder
Exact sizes, easing values, blob colours within the family, copy for how-it-works.
