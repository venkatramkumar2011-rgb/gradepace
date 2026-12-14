---
version: 1
slug: "src-components-dashboard-tsx"
primary_target: "src/components/Dashboard.tsx"
related_targets: ["src/components/CourseCard.tsx","src/components/ui.tsx"]
---

Scope: the signed-in / guest dashboard (src/components/Dashboard.tsx) and every modal, auth and legal screen it shares components with. Mode: Operate.

Audience and job: high school and college students checking where they stand (phone, often at night) or planning the week (laptop). Task: read needed average per course, log grades, adjust weekly study hours.

## Direction contract

THESIS: The category standard, executed at Linear / Things 3 / Flighty craft, then simplified. Refuses the hero-metric dashboard of boxed stat cards; the page leads with one plain sentence about where you stand.

OWN-WORLD: Cool neutral ground (#f6f6f7 / #0f1012), white or near-black surfaces with 1px hairlines and a barely-there shadow, one cobalt accent (#2f55e4 / #7b96ff) for actions and selection only, green / amber / red strictly for on track / stretch / out of reach. Geist everywhere, tabular numerals, no serif, no uppercase eyebrows. Surfaces 16px radius, controls 8px, pills full.

STORY: Open the app, read one sentence (average, letter, the course that needs attention), see each course's now / need / target, log a grade in two taps, drag the weekly budget and watch hours reflow.

FIRST VIEWPORT: Slim top bar (mark + GradePace left; theme, backup, account right). Summary sentence at 2xl-3xl semibold with status-coloured numbers, then a quiet row: GPA and the study-budget slider. Below, "Courses" with sync status and one "Add" menu button; course cards follow. Desktop adds a right column "This week" with hours per course.

FORM: Canon (category standard), user's choice from direction round; seed key b5c556fb.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

Signature interaction: dragging the study budget reflows every course's hours (numbers roll, bars glide) in one motion. Motion grammar: press scale 0.97 at 160ms; sheets slide up on phones (drawer curve), scale-fade on desktop; disclosures expand by height; all collapse under reduced motion.
