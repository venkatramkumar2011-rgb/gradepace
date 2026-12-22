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

Two features are written for GradePace itself, not from a plugin package:

- **Text reader** (grade scanning): `TextReader.swift` + `TextReaderPlugin.swift`
  on iPhone (Apple Vision), `TextReaderPlugin.java` on Android (ML Kit). The web
  side is `src/lib/nativeOcr.ts`; if the reader is missing or fails, the browser's
  Tesseract reader runs instead.
- **App blocking** (Android): `FocusBlockPlugin.java` starts `FocusBlockService.java`,
  which covers blocked apps with `FocusShield.java` until the session ends. The
  rules are in `FocusRules.java` (tested by `FocusRulesTest`). The web side is
  `src/lib/appBlock.ts`. It blocks apps, not websites in a browser. Google Play
  will ask why it needs usage access and the special-use foreground service.

- **Bar colors** (Android): `AppBarsPlugin.java`, called by `src/components/PhoneBars.tsx`,
  matches the space behind the clock and home bar to GradePace's theme.

To build and test Android without Android Studio, install a JDK 21 and Google's
command-line tools, set `JAVA_HOME` and `ANDROID_HOME`, then in `android/` run
`./gradlew :app:testDebugUnitTest :app:assembleDebug`. The app lands in
`android/app/build/outputs/apk/debug/`.

The iPhone launch screen is set in `Info.plist` (`UILaunchScreen`): the `LaunchLogo`
picture on the `Paper` color, which has a light and a dark version. The old
storyboard version showed a black screen, then no logo, on the simulator.

If the site moves to its own domain, change `server.url` and run `npm run app:sync`.

## Running it

```bash
npm run app:sync      # after changing capacitor.config.ts or adding a plugin
npm run app:ios       # opens Xcode: pick a simulator and press Run
npm run app:android   # opens Android Studio: pick an emulator and press Run
```

The simulator works with no developer account. To put it on your own phone,
sign in to Xcode with a free Apple ID (the app lasts 7 days, then reinstall).

## What needs a developer account

| Feature | What's needed | Who |
| --- | --- | --- |
| App Store | Apple Developer Program, $99/year | Repo owner or team |
| Google Play | Google Play Console, $25 once | Repo owner or team |
| Push notifications in the app | Apple: an APNs key from the developer account. Android: a Firebase project. Then add `@capacitor/push-notifications` and send to the device tokens next to the existing web push (`src/lib/push`). | After the accounts exist |
| Home Screen widget | A WidgetKit extension in Xcode (iOS) and an App Widget (Android), reading the next due item from shared storage (an App Group on iOS). | After the accounts exist |
| Blocking other apps during Focus | iOS: the Screen Time API (FamilyControls, ManagedSettings, DeviceActivity). Apple has to approve the **Family Controls** entitlement for the account first, and it only runs on a real device. Android: written with usage access and an overlay, no account needed to test it. | Apply once the Apple account exists |

Until then the web version keeps doing what it does now: Focus runs the timer,
streak and study log, and reminders use web push where the browser allows it.

## Before submitting

- Change `appId` in `capacitor.config.ts` (`com.gradepace.app` now) to the
  team's reverse domain, before the first store upload. It can't change after.
- App icons and splash screens: `npx @capacitor/assets generate` from a
  1024×1024 icon.
- Apple asks why an app isn't just a website. The study rooms, haptics, offline
  use and (later) widgets and Focus blocking are the answer.
