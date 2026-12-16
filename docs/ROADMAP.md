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

- [ ] **A full, customizable calendar inside GradePace** (Krishav's pick for the next big feature):
  - Month, week and day views, with every assignment, test and study session on it.
  - Color-coded by class, with your own colors.
  - Add your own events too (practices, work, plans), not just schoolwork, so study time is planned around real life.
  - Drag things to move them; tap a day to see what's due and the grade each one is worth.
  - Study sessions from "This week" placed on it, rearrangeable.
  - Sync both ways with Google and Apple Calendar.
- [ ] A small celebration when every assignment in a week is done.
- [ ] Optional "Smart scan" with AI (`src/app/api/scan-grades`, already built) only as a fallback when on-device reading fails, or as a paid extra. It costs per scan, so not for everyone by default.
