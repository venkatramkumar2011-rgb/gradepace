# GradePace on iPhone and Android

The phone apps are made with [Capacitor](https://capacitorjs.com). The `ios/`
and `android/` folders are real Xcode and Android Studio projects.

## How it works

GradePace has server routes (accounts, Canvas sync, class codes, study rooms),
so the app can't be a static export. Instead the app opens the live site,
`https://gradepace-xi.vercel.app` (set in `capacitor.config.ts`). That means:

- Every deploy updates the app right away. No App Store update is needed for
  normal changes.
- After the first launch the service worker (`public/sw.js`) keeps it working
  offline. `native-shell/index.html` only shows if the very first launch has no
  connection.
- Native features come from Capacitor plugins. Haptics (`@capacitor/haptics`)
  is already wired up: `src/lib/haptics.ts` uses it inside the app and falls
  back to `navigator.vibrate` on the web.

These features are written for GradePace itself, not from a plugin package:

- **Text reader** (grade scanning): `TextReader.swift` + `TextReaderPlugin.swift`
  on iPhone (Apple Vision), `TextReaderPlugin.java` on Android (ML Kit). The web
  side is `src/lib/nativeOcr.ts`; if the reader is missing or fails, the browser's
  Tesseract reader runs instead.
- **App blocking** (Android): `FocusBlockPlugin.java` starts `FocusBlockService.java`,
  which covers blocked apps with `FocusShield.java` until the session ends. The
  rules are in `FocusRules.java` (tested by `FocusRulesTest`). The web side is
  `src/lib/appBlock.ts`. It blocks apps, not websites in a browser. Google Play
  will ask why it needs usage access, the special-use foreground service and exact alarms.
  - Focus times that start by themselves work with the app closed. `FocusRunner.java`
    decides what runs, `FocusTimes.java` does the clock math (tested by `FocusTimesTest`),
    and `FocusWakeReceiver.java` wakes up for the alarm, a restart, an app update or a new
    time zone. It follows the same rules as the iPhone's `FocusState`; change both together.
  - Android only lets a closed app start blocking from an exact alarm, which people turn on
    once under "Alarms & reminders". Without it, the focus time is a notification to tap.
    Force-stopping the app clears its alarms until it's opened again, and some brands do
    that when an app is swiped away.

- **App blocking** (iPhone): Apple's Screen Time. `ScreenTimePlugin.swift` asks for
  permission, opens Apple's list of apps, and starts and stops blocking. Three small
  extensions work with the app closed: `FocusMonitor` (wakes up when a session or break
  starts or ends), `FocusShield` (what a blocked app shows) and `FocusShieldAction` (its
  buttons). They share `ios/App/Shared`: `FocusRules.swift` is what to block and when,
  with no Apple parts, tested by `npm run test:ios`; `FocusWall.swift` puts the shields
  up and sets the timers. Apple never says which apps were picked, only how many, so
  the TikTok and Instagram buttons don't show on iPhone.

- **Home Screen widget**: what's due next and the grade that class needs. The site makes
  a small list (`src/lib/homeWidget.ts`) and hands it over while the app is open
  (`HomeWidgetPlugin` on both phones). iPhone: `ios/App/GradePaceWidget`, also on the
  Lock Screen. Android: `NextUpWidget.java`. Signing out clears it, and "hide grades"
  hides them there too.
  - It's drawn like the app: the class's arch, rays lit up to the grade, and
    flowers that meet at the goal. A widget can't run the scene engine, so its pictures
    are painted ahead of time by `scripts/widget-art/page.tsx` (how to run it is at the
    top of that file). Then `python3 scripts/widget-art/share.py` copies them to Android and
    makes the arch on both "this app is blocked" screens. The measurements there, in
    `GradePaceWidget.swift` and in Android's `ArchPicture.java` must match.
  - The iPhone lettering is `src/fonts/Tanker-Regular.woff2` and `Geist-Variable.woff2`,
    bundled as they are. Tanker's license doesn't allow changing or converting the file,
    and Android can't read this kind, so Android uses its own condensed bold. Geist is
    open source (SIL Open Font License 1.1; the notice is inside the file).

- **Bar colors** (Android): `AppBarsPlugin.java`, called by `src/components/PhoneBars.tsx`,
  matches the space behind the clock and home bar to GradePace's theme.

To build and test Android without Android Studio, install a JDK 21 and Google's
command-line tools, set `JAVA_HOME` and `ANDROID_HOME`, then in `android/` run
`./gradlew :app:testDebugUnitTest :app:assembleDebug`. The app lands in
`android/app/build/outputs/apk/debug/`.

The iPhone launch screen is set in `Info.plist` (`UILaunchScreen`): the `LaunchLogo`
picture on the `Paper` color, which has a light and a dark version. (Testing a change to
it? The simulator keeps the old picture: run `xcrun simctl spawn booted launchctl stop
com.apple.splashboard`, delete the app's `Library/SplashBoard`, and install again.)
Android's is `res/drawable/splash_icon.xml` on `@color/paper`; it must fill its box, because a size in dp there comes out too big and gets cut off. The old
storyboard version showed a black screen, then no logo, on the simulator. Both stay up until
the site has painted (`LaunchCover` in `CapacitorView.swift`, `MainActivity.java`).

The website saved to an iPhone's Home Screen opens on a picture too: `public/launch`, one
per screen size, day and night, listed in `src/lib/launch.ts`. Repaint them with
`node scripts/launch-art.mjs` (dev server running) when the welcome page's sky changes.
iPhone saves one picture when the icon is added, by whether the phone is in dark mode
then, so an icon from before needs adding again. It ignores the pictures without the
`apple-mobile-web-app-capable` tag in `src/app/layout.tsx`. The loading screen after it is
`.launch-sky` in `globals.css`, with its horizon and sun in the same place. Styles are packed
into the page (`inlineCss` in `next.config.ts`), because waiting for them showed white.

If the site moves to its own domain, change `server.url` and run `npm run app:sync`.

## Running it

```bash
npm run app:sync      # after changing capacitor.config.ts or adding a plugin
npm run app:ios       # opens Xcode: pick a simulator and press Run
npm run app:android   # opens Android Studio: pick an emulator and press Run
```

The simulator works with no developer account. To put it on a real iPhone, sign in
to Xcode (Settings, Accounts) and pick your team for all five targets under Signing &
Capabilities. App blocking needs a paid Apple Developer account. With a free Apple ID,
first delete the `com.apple.developer.family-controls` lines from the four
`.entitlements` files that have them: everything except blocking then works, and the
app lasts 7 days before it needs reinstalling.

## What needs a developer account

| Feature | What's needed | Who |
| --- | --- | --- |
| App Store | Apple Developer Program, $99/year | Repo owner or team |
| Google Play | Google Play Console, $25 once | Repo owner or team |
| Push notifications in the app | Apple: an APNs key from the developer account. Android: a Firebase project. Then add `@capacitor/push-notifications` and send to the device tokens next to the existing web push (`src/lib/push`). | After the accounts exist |
| Blocking other apps during Focus on iPhone | On your own phone: a paid Apple Developer account. For TestFlight and the App Store, Apple also has to approve **Family Controls (Distribution)** for the app and its three Screen Time extensions: `com.gradepace.app`, `.FocusMonitor`, `.FocusShield` and `.FocusShieldAction`. Ask early, it can take weeks. Android needs no account to test. | Account holder |

In a browser, Focus runs the timer, streak and study log, and reminders use web push
where the browser allows it.

## Before submitting

- Change `appId` in `capacitor.config.ts` (`com.gradepace.app` now) to the
  team's reverse domain, before the first store upload. It can't change after. On
  iPhone, change the four extensions' bundle ids and the App Group to match
  (`FocusWall.swift`, `WidgetSnapshot.swift` and the `.entitlements` files).
- App icons and opening screens come from `scripts/logo-art` (how to run it is at the top of
  `page.tsx`). `@capacitor/assets` isn't needed.
- Apple asks why an app isn't just a website. The study rooms, haptics, offline
  use, the widget and Focus blocking are the answer.
