# GradePace checklist

What's next, roughly in order. The end goal is a phone app; the website is the extra.

## Native app

- [ ] Wrap GradePace as an iPhone and Android app (Capacitor around the current web app is the shortest path; Expo if it's rebuilt natively).
- [ ] **Grade scanning with the phone's own text reader** instead of Tesseract.js. Both are free, run on the device and work offline, and read photos of a screen noticeably better:
  - [ ] iPhone: Apple's Vision framework (`VNRecognizeTextRequest`, accurate mode, English).
  - [ ] Android: Google ML Kit Text Recognition v2 (on-device Latin model).
  - Keep everything after the read the same: map each kit's word boxes to `OcrWord` (`src/lib/ocrLayout.ts`) and the table rebuilding, fixes, parser and review screen all carry over. Keep Tesseract.js for the website.
- [ ] Real push notifications through the app (APNs / FCM) for due-date reminders and grade alerts.
- [ ] A Home Screen widget: what's due next and the grade you need.
- [ ] **Focus mode that really blocks apps** (like Opal). The Focus tab already has the timer, three strictness levels, the app list, streaks and study logging; the phone app adds the blocking:
  - [ ] iPhone: Screen Time API (FamilyControls to pick apps, ManagedSettings to shield them, DeviceActivity to start and stop on schedule). Needs Apple's Family Controls entitlement, requested from Apple before App Store release.
  - [ ] Android: Usage Access plus an overlay (or an Accessibility service) that covers a blocked app with a "you're focusing" screen.
  - [ ] Map the ids in `src/lib/focus.ts` (`DISTRACTIONS`) to bundle ids / package names, and let people pick any installed app.
  - [ ] Scheduled focus: repeat on school nights (for example 7 to 9 pm, Sunday to Thursday) and start on its own.
  - [ ] Strictness on the phone: Gentle shows a reminder screen, Firm adds the 3-second hold, Locked can't be undone until the timer ends (emergency unlock breaks the streak).
  - [ ] Focus stats: hours focused per class per week, next to the study plan.

## Website and accounts

- [ ] Link Vercel to the GitHub repo so pushes to `main` deploy on their own (the repo owner has to authorize the Vercel GitHub app).
- [ ] Test the scanner on real MiStar screenshots and photos from a few different classes and phones; tune `ocrLayout.ts` with anything it misreads (add each case as a test).

## Ideas

- [x] **A full, customizable calendar inside GradePace** (Krishav's pick): the Calendar tab.
  - [x] Month, week and day views, with every assignment, test and study session on it.
  - [x] Color-coded by class, with your own colors.
  - [x] Your own events (practices, work, plans), one-off or repeating, so study time is planned around real life.
  - [x] Drag things to move them (press and hold on a phone); tap a day to see what's due and what it's worth.
  - [x] "Plan study time" places this week's study hours on free evenings, rearrangeable.
  - [x] Google and Apple Calendar: a private subscribe link for signed-in accounts (one-way, refreshes on its own) and a downloadable calendar file for everyone.
- [ ] Two-way Google Calendar sync (events made in Google show up in GradePace). Needs a Google Cloud app with the Calendar API, OAuth consent screen and Google's verification review, which Krishav would set up.
- [ ] Busy times from your other calendars when planning study time (also needs the Google sign-in above).
- [ ] A small celebration when every assignment in a week is done.
- [ ] Optional "Smart scan" with AI (`src/app/api/scan-grades`, already built) only as a fallback when on-device reading fails, or as a paid extra. It costs per scan, so not for everyone by default.

## A student's whole week (high school and college)

Thought through from a real week: classes, homework, tests, sports and jobs, friends, sleep. Ticked items already exist.

### Grades, now and next
- [x] The grade you need on what's left, per class, with honest math.
- [x] Canvas import, MiStar paste and camera scan, syllabus import.
- [ ] Final exam calculator front and center: "what do I need on the final for an A / B / C?" as its own quick tool.
- [ ] Weighted vs unweighted GPA, with honors / AP / IB / dual-enrollment boosts per school.
- [ ] Semester and cumulative GPA history, and a "what if I get these grades this term" projection.
- [ ] College: credit hours per class, so GPA weights by credits.
- [ ] Missing-work radar: anything past due and not turned in, at the top of Home.
- [ ] Grade-change alerts that say what changed ("Midterm 2 posted: 84%, class now 88.1%").

### Planning the week
- [x] Calendar with classes, own events, drag to move, study plan placed on free evenings.
- [ ] Class schedule (periods / lecture times and rooms) so the calendar knows when you're in class.
- [ ] Block or A/B day schedules for high schools that rotate.
- [ ] Today view: what's due, what to study, how long, in order, ready at 3 pm.
- [ ] Break big assignments into steps with mini due dates (essay: outline, draft, edit).
- [ ] Test prep countdown: study sessions spread over the days before a test, not crammed the night before.
- [ ] Sports, work and club schedules imported or repeating, so the plan works around them.

### Focus and habits
- [x] Focus sessions with strictness levels, app list, streaks and study logging.
- [ ] Real app blocking in the phone app (see Native app).
- [ ] Pomodoro mode (25 / 5 cycles) inside Focus.
- [ ] Study with friends: a shared focus room where everyone's timer shows, no chat.
- [ ] Gentle weekly recap: hours studied, grades moved, streak, one thing that went well.
- [ ] Sleep guard: warn when the plan pushes study past a bedtime you set.

### School life
- [ ] Teacher / professor contacts and office hours per class.
- [ ] Notes and links per class (study guides, Quizlet, Google Docs).
- [ ] Extracurriculars and volunteer hours log (for college apps and NHS).
- [ ] College students: tuition / scholarship GPA minimums with a warning when a class threatens it.
- [ ] Shared class codes so friends in the same class can share the syllabus setup.

### Polish and trust
- [ ] Onboarding that sets up the first class in under a minute, with the demo data clearly labeled.
- [ ] Offline-first everywhere (works in a dead-zone classroom), syncs when back.
- [ ] Accessibility pass: screen reader labels on the dial and calendar, larger text, color-blind-safe status colors.
- [ ] UI sounds from bencho.dev on a few moments only (session done, all work done), with an off switch.
- [ ] Haptics on the phone app for hold-to-end, tab switches and finishing a session.
- [ ] Final color palette (the team plans to change it): every color is a token in `src/app/globals.css`, the logo gradient is `--sun-1` to `--sun-4`.
