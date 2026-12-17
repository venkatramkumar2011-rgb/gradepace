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
