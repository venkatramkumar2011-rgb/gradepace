# GradePace checklist

What's next, roughly in order. The end goal is a phone app; the website is the extra.

## Native app

- [x] Wrap GradePace as an iPhone and Android app (Capacitor around the current web app is the shortest path; Expo if it's rebuilt natively). Done with Capacitor: `ios/` and `android/` open the live site (see `docs/NATIVE_APP.md`).
- [ ] **Grade scanning with the phone's own text reader** instead of Tesseract.js. Both are free, run on the device and work offline, and read photos of a screen noticeably better:
  - [x] iPhone: Apple's Vision framework (`ios/App/App/TextReader.swift`). Built with Xcode and tested in the app on a virtual iPhone 18 Pro: every score and weight right on a blurry and a tilted dark made-up gradebook. A real iPhone and real MiStar pictures still to try.
  - [x] Android: Google ML Kit Text Recognition v2 (`TextReaderPlugin.java`). Tested in the app on a virtual Pixel 8: every score and weight right on 7 made-up gradebooks, blurry and tilted ones included. Real MiStar pictures still to try.
  - Keep everything after the read the same: map each kit's word boxes to `OcrWord` (`src/lib/ocrLayout.ts`) and the table rebuilding, fixes, parser and review screen all carry over. Keep Tesseract.js for the website.
- [ ] Real push notifications through the app (APNs / FCM) for due-date reminders. **Blocked:** needs the Apple Developer account (APNs key) and a Firebase project.
- [x] A Home Screen widget: what's due next and the grade you need. iPhone: small, wide and Lock Screen (`ios/App/GradePaceWidget`). Android: resizable (`NextUpWidget.java`). Both have the painted arch. Both tested on virtual phones, light and dark; the days roll over at midnight with the app closed.
  - [x] iPhone: the Mediterranean look, matching the app (December 2026).
  - [x] Android: the same look (December 2026).
- [ ] **Focus mode that really blocks apps** (like Opal). Built on both phones; what's left is trying it on a real iPhone and getting Apple's approval for the App Store.
  - [ ] iPhone: built with Apple's Screen Time (`ios/App/Shared/FocusWall.swift` and three extensions; see `docs/NATIVE_APP.md`). Pauses, breaks, Locked, and focus times that start with the app closed. The rules are tested (`npm run test:ios`) and Apple's permission question shows on the virtual iPhone. **Still to do:** see it block an app (needs someone to enter the phone's passcode at the permission step), and request the Family Controls entitlement for TestFlight and the App Store.
  - [x] Android: start a scheduled focus time with the app closed (`FocusRunner.java`). Tested on a virtual Pixel 8 with the app swiped away: starts to the second, and carries on after a restart or an app update. Android asks for one more setting, "Alarms & reminders"; without it you get a notification to tap instead.
  - [x] Android: Usage Access plus an overlay that covers a blocked app with a "you're focusing" screen (`FocusBlockService.java` and friends). Tested on a virtual Pixel 8: Gentle, Firm, Locked, breaks, the timer ending and a restart. Real phones still to try: some brands stop background services.
  - [x] Let people pick any installed app. Android lists the phone's apps; iPhone uses Apple's own list, which keeps the picks private.
  - [x] Scheduled focus: repeat on school nights (for example 7 to 9 pm, Sunday to Thursday) and start on its own. The site offers or starts it while the app is open (`ScheduledFocus.tsx`), and both phone apps block on time with it closed.
  - [x] Strictness on the phone: Gentle shows a reminder screen, Firm adds the 3-second hold, Locked can't be undone until the timer ends (emergency unlock breaks the streak).
  - ~~Focus stats~~ (dropped: not needed).

## Website and accounts

- ~~Link Vercel to the GitHub repo so pushes to `main` deploy on their own.~~ Not possible for the live site: it's on Krishav's Vercel, and for a repo on a personal GitHub account Vercel only lets the owner connect it ([their docs](https://vercel.com/docs/git/vercel-for-github#personal-account-repositories)). The owner's own Vercel projects do build every push, but they're separate copies. The live site is deployed by hand with `vercel deploy --prod` after each push.
- [ ] Test the scanner on real MiStar screenshots and photos from a few different classes and phones; tune `ocrLayout.ts` with anything it misreads (add each case as a test).

## Ideas

- [x] **A full, customizable calendar inside GradePace** (Krishav's pick): the Calendar tab.
  - [x] Month, week and day views, with every assignment, test and study session on it.
  - [x] Color-coded by class, with your own colors.
  - [x] Your own events (practices, work, plans), one-off or repeating, so study time is planned around real life.
  - [x] Drag things to move them (press and hold on a phone); tap a day to see what's due and what it's worth.
  - [x] "Plan study time" places this week's study hours on free evenings, rearrangeable.
  - [x] Google and Apple Calendar: a private subscribe link for signed-in accounts (one-way, refreshes on its own) and a downloadable calendar file for everyone.
- [x] A small celebration when every assignment in a week is done ("Week cleared" on Home, confetti and a chime once a week).
- ~~Optional "Smart scan" with AI (`src/app/api/scan-grades`, already built) only as a fallback when on-device reading fails, or as a paid extra. It costs per scan, so not for everyone by default.~~ Dropped: no paid scans.

## A student's whole week (high school and college)

Thought through from a real week: classes, homework, tests, sports and jobs, friends, sleep. Ticked items already exist.

### Grades, now and next
- [x] The grade you need on what's left, per class, with honest math.
- [x] Canvas import, MiStar paste and camera scan, syllabus import.
- [x] Final exam calculator: "what do I need on the final for an A / B / C?" from Home or any class, or by hand.
- [x] Weighted vs unweighted GPA, with honors / AP / IB / dual-enrollment boosts per school.
- [x] Semester and cumulative GPA history, and a "what if I get these grades this term" projection.
- ~~College: credit hours per class, so GPA weights by credits.~~ Dropped.
- [x] Missing-work radar: anything past due with no grade, at the top of Home.
- ~~Grade-change alerts.~~ Dropped: students enter the grades themselves.

### Planning the week
- [x] Calendar with classes, own events, drag to move, study plan placed on free evenings.
- [x] Today view on Home: what's due today and tomorrow, then how long to study each class, with a start button.
- [ ] **Planning, all inside the Calendar** (one feature, not separate screens; all done except Google sync):
  - [x] Class schedule (periods or lecture times and rooms), including block or A/B days that rotate, so the calendar knows when you're in class.
  - [x] Sports, work and club schedules, imported or repeating, so the plan works around them.
  - [x] Break big assignments into steps with mini due dates (essay: outline, draft, edit).
  - [x] Test prep countdown: study sessions spread over the days before a test, not crammed the night before.
  - [x] Sleep guard: warn when planned study runs past a bedtime you set.
  - [x] Busy times from your other calendars: paste Google Calendar's "Secret address in iCal format" (or an Apple / Outlook subscription link) under Calendar → ⋯ → Google & Apple Calendar. Its events show read-only on the calendar, refresh on their own and count as busy when study time is planned. No Google Cloud setup needed (December 2026).
  - [ ] Two-way Google Calendar sync (GradePace writing into Google, editing Google events here): needs a Google Cloud app with the Calendar API, OAuth consent screen and Google's verification review, which Krishav would set up. **Blocked** on the Google Cloud setup. The read-only connection above plus the subscribe link already cover both directions one way each.

### Focus and habits
- [x] Focus sessions with strictness levels, app list, streaks and study logging.
- [ ] Real app blocking in the phone app: built, waiting on a real iPhone and Apple's approval (see Native app).
- [x] Pomodoro mode (25 / 5 rounds) inside Focus; breaks don't count as study time.
- [x] Study with friends: a shared focus room where everyone's timer shows, no chat.
- [x] A little celebration on Home when the whole week is done. (The Week tab and its recap were folded into Calendar on Dec 22, 2026, to keep things simple.)

### School life
- [x] Teacher / professor contacts and office hours per class.
- [x] Notes and links per class (study guides, Quizlet, Google Docs).
- [x] College students: tuition / scholarship GPA minimums with a warning when a class threatens it.
- [x] Shared class codes so friends in the same class can share the syllabus setup.

### Polish and trust
- [x] Onboarding that sets up the first class in under a minute, with the demo data clearly labeled.
- [x] Offline-first everywhere (works in a dead-zone classroom), syncs when back.
- [x] Accessibility pass: screen reader labels on the dial and calendar, larger text, color-blind-safe status colors.
- [x] UI sounds on a few moments only (session or Pomodoro round done, week cleared), with an off switch in Settings. Our own Web Audio tones for now: Bencho sounds need a Pro plan to download; swap them in through `src/lib/sounds.ts` if that changes.
- [x] Haptics on the phone app for hold-to-end, tab switches and finishing a session.
- [x] Full Settings, in sections: your school's letter scale (presets or custom), plus/minus, rounding, GPA out of 4, 5 or 100, missing work as 0, how grades show and how many decimals, default goal and categories for new classes; term and finals dates (Home counts down), school hours and school days; planner limits (daily cap, no-study days, earliest time, block and break length, test prep days and length, weekly hours); reminder timing, quiet hours, focus nudges; week start, default calendar view, 12/24-hour time, class times; less motion, hide tips, Home card order; hide grades until tapped; focus defaults; backup; start a new school year; erase everything.
- [x] Final look: Mediterranean arches with the painted sun, sea and flowers (December 2026). Every color is a token in `src/app/globals.css`.
