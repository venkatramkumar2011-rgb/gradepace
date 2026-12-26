# GradePace

A target-grade calculator combined with a weekly study-time allocator, with Canvas sync, grade alerts and free accounts.

```bash
npm install
npm run dev     # http://localhost:3000
npm test        # unit tests (Node's built-in runner)
npm run build
```

## Three ways it runs

- **Online with accounts** (the normal way, on Vercel with a database): visitors see a welcome page and can create a free account (email + password) or try it without one. Signed-in users' courses are saved to their account and follow them to every device; their Canvas token is kept on the server, encrypted; grade alerts work.
- **Guest** (on that same site, "Try it without an account"): courses stay in that browser only; Canvas and grade alerts need an account.
- **Laptop only** (`npm run dev` / `npm run local` with no database configured): single user, everything in the browser, Canvas works with the token kept in that browser. No sign-in.

## Deploying for everyone (Vercel)

1. `npm install`, then `npm run setup-secrets`. It writes `notifications.env` with `TOKEN_ENCRYPTION_KEY`, `CRON_SECRET` and the two `VAPID_*` keys. If you already have that file from earlier, keep it; don't make new keys.
2. `npx vercel login`, then `npx vercel` to create or link the project.
3. In the Vercel dashboard: **Storage → Upstash for Redis** (free) connected to the project, and **Settings → Environment Variables**: the contents of `notifications.env` on the **project** (not team-shared, or link them to the project), for **Production**.
4. `npx vercel --prod`.
5. cron-job.org job every 15 minutes: `https://<your-domain>/api/cron/check-canvas` with header `Authorization: Bearer <CRON_SECRET>`.
6. Check `https://<your-domain>/api/push/config` says `"enabled": true` and `https://<your-domain>/api/auth/me` says `"accounts": true`.

**Changing the address:** Vercel → project → Settings → **Domains** → edit the `*.vercel.app` name (if the name is free) or add your own domain. Update the cron-job.org URL to match. People who added the old address to their Home Screen need to add the new one.

| Variable | Needed for |
|---|---|
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` (or `KV_REST_API_*`, set by Vercel's Upstash integration) | Accounts, saved courses, rate limits, alerts. Without them the site runs in laptop-only mode. |
| `TOKEN_ENCRYPTION_KEY` | Saving Canvas connections to accounts (32 random bytes, base64). Changing it disconnects everyone's Canvas. |
| `CRON_SECRET`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | Grade alerts. `VAPID_SUBJECT` defaults to the site's address. |
| `ANTHROPIC_API_KEY` (optional) | AI syllabus reading for signed-in users (20 a day each). Guests and everyone else get the built-in parser. |
| `GRADEPACE_CONTACT_EMAIL` (optional) | Shown on the Privacy and Terms pages. |

## Accounts and security

- **Passwords** are hashed with scrypt and a per-user salt; at least 10 characters, common passwords refused. 10 wrong passwords lock an account for 15 minutes; sign-in, sign-up and reset are also rate-limited per IP.
- **Sessions** are random 256-bit tokens in an `HttpOnly`, `SameSite=Lax`, `Secure` cookie, valid 30 days; only their SHA-256 is stored. Changing or resetting the password signs out every other device; "Sign out other devices" does it on demand.
- **Forgot password:** a one-time recovery code is shown at sign-up (no email service needed); using it sets a new password and issues a new code.
- **Canvas tokens** for accounts are encrypted with AES-256-GCM (`TOKEN_ENCRYPTION_KEY`) and never sent back to the browser. Disconnecting deletes the token and turns off alerts.
- **Every request that changes data** must come from the site's own pages (Origin check), and has a size limit and rate limit. Saved data is validated and capped on the server.
- **Headers:** Content-Security-Policy (own scripts, styles, fonts and connections only; no framing), HSTS, `X-Content-Type-Options`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, no `X-Powered-By`.
- **Two devices editing at once:** each save names the version it was based on; if another device saved in between, the newer copy is kept and shown instead of being overwritten.
- **Privacy:** `/privacy` and `/terms` pages; users can download their data or delete their account (with password) from the account menu; 13+ confirmation at sign-up; signing out clears the cached copy from that device.

Code: `src/lib/server/` (auth, storage, request checks; unit tested), `src/app/api/auth/*`, `src/app/api/state`, `src/lib/account.tsx`, `src/lib/serverStorage.ts`, `src/components/AuthScreens.tsx`, `src/components/AccountMenu.tsx`.

## AI syllabus import (optional)

Copy `.env.example` to `.env.local` and set `ANTHROPIC_API_KEY`. `/api/parse-syllabus` then sends the pasted text or uploaded PDF to Claude and gets schema-validated JSON back. Without a key (or if the call fails) it falls back to a built-in pattern parser, and the review screen says which one ran.

## Canvas import

"Connect Canvas" asks for your school's Canvas address and a personal access token (Canvas → Account → Settings → New Access Token). It imports each selected course's assignment groups, weights, drop-lowest rules, due dates and posted grades. Courses graded by total points get weights from each group's share of points. The sync icon on a Canvas course re-imports it, keeping your target, difficulty, hand-added assignments and any grade you logged before Canvas posted one.

The token goes from the browser to `/api/canvas`, which forwards it only to the Canvas host you entered. It is never stored on the server; it is kept in the browser only if you tick "Remember".

**Automatic updates.** With "Stay connected and update automatically" ticked (the default), the token is kept in this browser and linked courses re-sync on their own: every time the app opens, when it comes back to the foreground (if the last update is over a minute old), and every 15 minutes while it stays open. New assignments and newly posted grades show up in a "New from Canvas" note, and the status next to "Courses" shows when the last update ran, with a button to update now. If Canvas stops accepting the token, it shows "Reconnect Canvas". Updates only happen while GradePace is open; a closed app can't check Canvas. New courses (a new term) still need to be added once from Connect Canvas. Code: `src/components/CanvasAutoSync.tsx`, change detection in `summarizeCanvasChanges` (`src/lib/canvas.ts`, unit tested).

**Late work, realistically.** Canvas tells GradePace how each assignment is handed in (online, on paper, nothing to submit, another tool), whether it was turned in, and whether it's marked missing. A missing-work grade Canvas posts on something you can't hand in on Canvas doesn't count until you confirm it; with "Count missing work as 0" on, past-due work only becomes a 0 when it's handed in online and Canvas marks it missing, or when you confirm it. Turned-in work waits for its grade. Anything that needs a yes or no shows in a "Really missing?" card on Home (with undo), and grade alerts ask instead of announcing such a grade. Rule: `lateCheck` / `missingQuestions` in `src/lib/gradeEngine.ts`, tested.

## What if

Tap **What if** on a course to drag hypothetical scores for each upcoming assignment (or all of them at once) and see the projected final grade and how it compares with your target. It starts at the average you need, and nothing is saved. The math is `projectFinalGrade` in `src/lib/gradeEngine.ts`.

## Phone notifications (grade alerts)

When Canvas posts a grade or a new assignment, GradePace can send a notification to your phone, even while the app is closed. That needs the app online, so this runs on three free services:

- **Vercel** hosts GradePace at an `https://` address.
- **Upstash Redis** (a small database) remembers each device's notification subscription, its Canvas token (encrypted with `TOKEN_ENCRYPTION_KEY`) and the last grades it saw.
- **cron-job.org** calls `/api/cron/check-canvas` every 15 minutes. That check fetches each watched course, compares it with what it saw last time, and sends one notification per course that changed.

### Setup (once, about 20 minutes)

1. **Create the keys.** In the `gradepace` folder run `npm install`, then `npm run setup-secrets`. It writes `notifications.env` (keep it private) and prints the header you'll need in step 5.
2. **Put the app on Vercel.** Make a free account at vercel.com, then in the `gradepace` folder run `npx vercel` and accept the defaults. It prints your project's address.
3. **Add the database.** In the Vercel dashboard open your project → Storage → Create Database → **Upstash for Redis** (free plan) → connect it to the project. That adds the database settings automatically.
4. **Add the keys.** Project → Settings → Environment Variables → paste in the contents of `notifications.env` (or use Import .env). Then run `npx vercel --prod` so the live site picks them up.
5. **Schedule the check.** Make a free account at cron-job.org → Create cronjob:
   - URL: `https://<your-project>.vercel.app/api/cron/check-canvas`
   - Schedule: every 15 minutes
   - Advanced → Headers: `Authorization` = `Bearer <CRON_SECRET>` (the line the setup script printed)

   Use "Test run"; a working setup answers with something like `{"devices":0,"checked":0,…}`. A `401` means the header is wrong; a `503` lists the settings that are missing.
6. **Turn alerts on, on your phone.** Open your `https://…vercel.app` address. On iPhone (iOS 16.4 or later) add it to the Home Screen first (Safari → Share → Add to Home Screen) and open it from that icon. Connect Canvas with "Stay connected" ticked, tap the bell next to "Courses", then **Turn on alerts** and allow notifications. A "Grade alerts are on" test notification arrives within seconds.

Turning alerts off (same screen) deletes the device's entry and its Canvas token from the server. Up to 25 devices can sign up (`MAX_PUSH_DEVICES`). Courses linked later are added to the alerts automatically. If Canvas stops accepting the token, the phone gets one "reconnect" notification and checks pause until you reconnect in the app.

Code: `src/lib/push/` (change detection and wording in `notify.ts`, the per-device check in `check.ts`, both unit tested), `src/app/api/push/*`, `src/app/api/cron/check-canvas`, the `push` handler in `public/sw.js`, and `src/components/NotificationsModal.tsx`.

## On your phone

GradePace installs as a home-screen app (a progressive web app): its own icon, full screen with no browser bar, and it opens offline once installed. Courses are saved on each device separately; use **Backup** (the ⇄ icon at the top) to save a file on one device and restore it on another.

**Put it online (works anywhere, needed for offline use and Android install):**

1. Make a free account at vercel.com.
2. In the `gradepace` folder run `npx vercel` and answer the prompts (the defaults are fine). Run `npx vercel --prod` for the final address.
3. Optional: add `ANTHROPIC_API_KEY` in the Vercel project's Settings → Environment Variables for AI syllabus reading.

**Or use it over home Wi‑Fi (no account):** run `npm run local` on your computer, find the computer's local IP address, and open `http://<that address>:3000` on the phone. The computer must stay on, and offline mode doesn't work this way.

**Add to the home screen:** iPhone: open the address in Safari → Share → Add to Home Screen. Android: open it in Chrome → ⋮ menu → Install app / Add to Home screen.

## Paste from MiStar (or any school portal)

MiStar Student Connection has no API that students can use, so GradePace reads grades you copy from it instead. Open a class's assignments page, select the grades table from its header row down, copy, and paste it into "Paste from MiStar". The parser (`src/lib/gradePaste.ts`) understands tab-separated or space-aligned tables, scores like `18/20`, `18 out of 20` or `90%`, separate Score/Possible/Percent columns, `M`/Missing (counted as zero), `Ex`/Excused (left out), blank scores (not graded yet), category weight lines such as `Tests 40%`, and category headings above groups of rows. Choose "Update <course>" to refresh an existing course: assignments are matched by title, grades are updated and new ones added. Everything runs in the browser; nothing pasted is sent anywhere.

## Scan from MiStar (photos, read on the device)

"Scan MiStar grades" reads screenshots or photos of a class's assignments page right in the browser, so it's free per scan and photos are never uploaded. It uses [Tesseract.js](https://github.com/naptha/tesseract.js) (Apache-2.0), which the site serves itself from `public/ocr` (copied from `node_modules` by `scripts/copy-ocr.mjs` before `dev` and `build`, and not committed). The first scan downloads about 7 MB; after that it's cached.

How a picture becomes grades:

1. `src/lib/ocrImage.ts` scales the picture to a good size, flips dark mode, straightens a tilted photo (projection-profile deskew) and applies an adaptive threshold, which keeps text readable under glare, shadows and shaded table rows.
2. Tesseract finds every word with its position (sparse-text mode).
3. `src/lib/ocrLayout.ts` rebuilds the table from word positions: rows from line heights, columns from the strips of whitespace that run through every row, with blanks kept in place. It fixes digit look-alikes (`1O` → `10`), half-read headings (`Sc`, `8c:` → `Score`), names unreadable headings from what their column holds, splits weight lines (`Tests 50% Labs 30%`), drops low-confidence scraps from the photo's edges, and fills a misread "points possible" from the same category.
4. Cells left blank in mostly-filled columns get a second, single-line read of just that cell (a lone `50`, `M` or `Ex` is easy to miss on a whole page).
5. The text goes through the same parser as pasting, photos of the same class are joined (overlapping rows counted once), and every class is reviewed before it's added. Numbers the reader wasn't sure of are flagged.

`src/app/api/scan-grades` is an optional AI reader (Claude) for the same job. The app doesn't use it; it only works with `ANTHROPIC_API_KEY` set, and costs money per scan. See `docs/ROADMAP.md`.

## Calendar

The Calendar tab shows every assignment's due date, your own events and planned study time in month, week or day view. Classes get a color each (change them under the calendar's ⋯ menu), and anything can be dragged to another day or time (on a phone, press and hold first). Moving one day of a repeating event moves just that day.

"Plan study time" takes the hours from "This week" that you haven't studied yet and places them as 30 to 60 minute blocks on the evenings left this week, around your events, heaviest classes first. Planning again replaces the blocks that haven't started.

All of it is pure logic in `src/lib/calendar.ts` (tested in `calendar.test.ts`), saved with the rest of your data. Calendar → ⋯ → "Google & Apple Calendar" offers:

- **Your Google Calendar inside GradePace** (signed-in accounts): paste the calendar's "Secret address in iCal format" (Google Calendar on a computer → Settings → your calendar → Integrate calendar), or an Apple / Outlook subscription link. Its events show on the calendar read-only (tap for details, change them in Google), refresh when the app opens or comes back and every 10 minutes, and count as busy when study time is planned (unless marked free there). School Google accounts can have that address turned off by the school. The address is stored encrypted (`TOKEN_ENCRYPTION_KEY`) and never sent back to the browser; the server fetches it for its owner only, from calendar.google.com, iCloud or Outlook hosts only, follows redirects only to those, refuses anything over 8 MB or not iCalendar, and keeps no copy. The browser expands the feed in its own time zone (`src/lib/icsExpand.ts`: time zones, daily/weekly/monthly/yearly repeats with intervals, COUNT/UNTIL, skipped and moved occurrences, "last weekday of the month", cancelled and multi-day events; tested in `icsExpand.test.ts`), keeping the 6,000 soonest of the last 4 months and next year and a half. Code: `src/lib/server/externalCalendar.ts`, `src/app/api/calendar/external`, `src/lib/externalCalendar.ts`.

- **A calendar file** (`.ics`) for anyone, a one-time copy.
- **A private subscribe link** for signed-in accounts: `/api/calendar/feed/<token>` serves the same file fresh, so Google or Apple Calendar keeps it updated (Google refreshes subscribed calendars every several hours). The token is random; only its hash maps to the account in KV, and "New link" or "Turn off" makes the old link stop working. It's one-way: changes made in Google don't come back (see `docs/ROADMAP.md`).

## Layout

| Path | Purpose |
| --- | --- |
| `src/lib/gradeEngine.ts` | Pure, deterministic math: `calculateTargetRequirements`, `allocateWeeklyStudyHours`. The grading model is documented at the top of the file. |
| `src/lib/gradeEngine.test.ts` | Unit tests for the engine |
| `src/lib/types.ts` | Data models (courses, categories, assignments) |
| `src/lib/storage.ts` | `StorageAdapter` interface and the localStorage implementation. Swap in a Supabase/Postgres adapter here. |
| `src/lib/store.tsx` | React Context store and actions |
| `src/lib/syllabusSchema.ts`, `syllabusFallback.ts` | Output schema and the no-key fallback parser |
| `src/app/api/parse-syllabus/route.ts` | Syllabus parsing endpoint |
| `src/app/manifest.ts`, `public/sw.js`, `src/lib/backup.ts` | Home-screen install info, offline support, and backup files (unit tested) |
| `src/lib/gradePaste.ts`, `src/components/PasteGradesModal.tsx` | Grades-paste parser (unit tested) and its review screen |
| `src/lib/canvas.ts`, `src/app/api/canvas/route.ts` | Canvas mapping/merge logic (unit tested) and the server-side proxy |
| `src/components/` | Dashboard UI |
