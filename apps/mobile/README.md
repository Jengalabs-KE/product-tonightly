# Mobile app (Expo, iOS and Android)

One code base for iOS and Android (Expo SDK 58, expo-router). It also runs on the web for quick
checks. B12 built the shell: five tabs, sign-in by phone code, onboarding, and a stub screen for every
later flow. Status: done on `oracle/tonightly-mobile-shell`, waiting for the Mac device check.

## Run it

```bash
pnpm --filter @tonightly/mobile start      # Expo dev server on 127.0.0.1:5181 (simulators on this machine)
pnpm --filter @tonightly/mobile ios        # iOS simulator (Mac with Xcode)
pnpm --filter @tonightly/mobile android    # Android emulator
```

The app talks to the API (`apps/api`, port 5185 locally). Set `EXPO_PUBLIC_API_URL` for anything else.
Sign-in codes come from the API's mock SMS provider (fake numbers +254 000 ... only); the API prints them.

### Browser preview with the real API, on one port (5181)

```bash
TEST_DB_NAME=tonightly_mobile_test bash apps/api/scripts/test-db.sh    # its own database, never the shared one
pnpm --filter "@tonightly/api^..." build                                # packages the API imports
pnpm --filter @tonightly/mobile build:web                               # writes apps/mobile/dist
pnpm --filter @tonightly/mobile preview                                 # http://127.0.0.1:5181
```

`src/shell/dev/preview-server.mjs` serves the web build and runs the API in the same process under
`/api`. Dev-only routes: `GET /__dev/last-code?phone=+254000...` (the mock SMS code) and `GET /__dev/events`
(what `track()` sent). Then `node src/shell/dev/walk.mjs <outDir>` (from `apps/mobile`, `NODE_PATH=../../node_modules`)
walks first open → sign-in → onboarding → Tonight → tabs → sign out and back in, in light and dark at
393 × 852, saving a screenshot of every screen; `WALK_MODE=human` times it at a person's pace instead.
The latest screenshots are in `src/shell/dev/shots/`.

## Store screenshots (local, nothing uploaded)

One command runs the web build of the app on made-up Nairobi data and saves store-size PNGs of the
main screens. It needs no database, key, account or simulator.

```bash
pnpm install
pnpm --filter "@tonightly/mobile^..." build            # once: the made-up Nairobi (packages/fixtures) and the other packages
pnpm --filter @tonightly/mobile build:web              # writes apps/mobile/dist
pnpm --filter @tonightly/mobile store:shots            # writes apps/mobile/store-shots-out/
pnpm --filter @tonightly/mobile store:shots --dark     # also the dark theme (files end in -dark)
```

Chromium: playwright-core uses its own download; if there is none, set `CHROMIUM_PATH` to a Chromium
binary. Options: `--out <dir>` (or `STORE_SHOTS_OUT`), `--device ios-69,ios-ipad13,android-phone`,
`--screen today,explore,...`, `--port` (5180 to 5189, default 5188), `--dist`.

**What you get**, in `apps/mobile/store-shots-out/<device>/NN-name.png` (git ignores the folder):

| Folder | Size | From |
| --- | --- | --- |
| `ios-69` | 1320 x 2868 | 440 x 956 at 3x (iPhone 6.9 inch) |
| `ios-ipad13` | 2064 x 2752 | 1032 x 1376 at 2x (iPad 13 inch; `supportsTablet` is on) |
| `android-phone` | 1080 x 1920 | 360 x 640 at 3x (Play: sides 320 to 3840 px, long side at most twice the short) |

Screens: `01-today`, `02-explore`, `03-place`, `04-event`, `05-plan-vote`, `06-ask-tilly`, `07-me`
(no place page on the iPad: nothing scrolls there, so a grey "photos coming" badge would show).
Light theme. Both stores take PNG; there is no alpha channel in the files (App Store Connect refuses it).

**How it works.** `scripts/store-shots/` has the settings as data (`config.mjs`: devices, screens, the
fixed clock, forbidden words), the made-up world (`world.mjs`, built from the app's own test fakes),
a local server (`server.mjs`: the web build plus `/api`), the request filter (`net.mjs`), the PNG check
(`png.mjs`, `check.mjs`) and the runner (`run.mjs`). The clock is fixed (Friday 11 Dec 2026, 6:30pm in
Nairobi), animation is off and motion is reduced, so two runs give the same pictures.

**It fails (exit 1)** on a missing file, a wrong pixel size, an alpha channel, a page error, the error
screen, a spinner, any request to an address that is not the local server (those are blocked), or visible
text such as "coming soon", "opens soon", "loading", an empty-state or error title, or "fixture".

**Limits.** These are renders of the web build, not device captures: no native status bar, no native
map, web fonts and scrolling. The app has no tablet layout, so iPad pictures are the phone layout
stretched (the vote screen is half empty). Place and event pictures use the app's drawn illustrations,
not photos. Google Play takes 2 to 8 phone screenshots and Apple up to 10 per size, so upload either the
light or the dark set, not both. Final uploads may still need a device or simulator pass on the Mac.
Framing, captions and any upload are separate tasks.

## Android test build (free)

The app shows the name **Plansy** (home screen, store text, first-open screen, messages). The app ID is
`com.jengalabs.plansy` on iOS and Android (Nilay, 3 Dec 2026); it becomes permanent at the first store
upload. Links stay `tonightly://...`: renaming the scheme would break the links already sent in
notifications and WhatsApp messages. Nothing is uploaded to a store yet.

### Settings for a build

Set these in the shell (or in EAS) when you build. They are read at build time and never stored in the repo.

| Variable | What | Unset |
| --- | --- | --- |
| `EXPO_PUBLIC_API_URL` | The API: staging (`https://...`), or a tunnel to a laptop. | The local API, `http://127.0.0.1:5185`; a release build logs that it is missing. |
| `EXPO_PUBLIC_PRIVACY_URL` | The privacy notice on the landing site. | `http://127.0.0.1:5184/privacy`; logged as missing. |
| `EXPO_PUBLIC_WEB_URL` | The public site: the vote link in plan invites (`<site>/p/<code>`) and place and event sharing. | Invites carry `http://127.0.0.1:5180/p/...`, which only works on the sender's phone; logged as missing. Place and event sharing turn off. |
| `EXPO_PUBLIC_TAKES_PHOTO_BASE` | Take photos. | That feature stays off. |

A release APK only talks to `https://` addresses (Android blocks plain HTTP in release builds). For the
local API on an emulator, use the dev build instead: `pnpm --filter @tonightly/mobile android`.

### One command: a TEST APK for your own phone

This is a **test build only**. It is signed with the debug key, so it is not for the Play Store and not for
anyone else's phone. Nothing is uploaded or published, and it makes no new keys.

```bash
cd apps/mobile
export EXPO_PUBLIC_API_URL=https://<staging-api>
export EXPO_PUBLIC_WEB_URL=https://<site>
export EXPO_PUBLIC_PRIVACY_URL=https://<site>/privacy
export ANDROID_HOME=<the Android SDK folder>       # Android Studio: Settings, Android SDK shows the path
pnpm build:android:test-apk --dry-run              # prints the settings and commands, runs nothing
pnpm build:android:test-apk
```

- **The three settings are required.** Each must be a public `https://` address. A missing one, an `http://`
  one, or one that points at this computer (`localhost`, `127.x`) stops the script before anything is built:
  a phone could not reach it. The script prints only each address's host name, never the whole address.
- **The machine needs JDK 17 and the Android SDK.** If `java -version` is not 17 (or `JAVA_HOME` has no
  Java), or `ANDROID_HOME` is unset or not a folder, the script says which in plain words and builds nothing.
  Install them yourself from Android Studio (free); the script installs nothing.
- **What it runs**, in order: `pnpm install --frozen-lockfile`, `pnpm --filter "@tonightly/mobile^..." build`,
  `expo prebuild --platform android --clean --no-install`, then Gradle `assembleRelease` for arm64 only
  (`-PreactNativeArchitectures=arm64-v8a --max-workers=3`).
- **The result** is `apps/mobile/dist-apk/plansy-TEST-<version>-<yyyymmdd>.apk`. The script prints its path,
  size and SHA-256. `dist-apk/` holds its own ignore rule, so the APK never shows up in git.

Install it on your phone:

1. Copy the APK to the phone (USB cable, or a file you send to yourself), or run
   `adb install -r apps/mobile/dist-apk/plansy-TEST-<version>-<yyyymmdd>.apk` with the phone on USB.
2. If you copied it, open the file on the phone. Android asks to allow installs from that app (Files,
   Chrome): allow it for this one install.
3. Open **Plansy**. To check you have the file you built, compare its SHA-256 with the one the script printed.
4. Remove the APK when you are done testing. A later test build normally installs over it; if Android refuses, uninstall Plansy first.

### Path A: local Gradle build on the Mac (no account, no cost)

The same build by hand. Needs Android Studio (free) with its SDK, and Java 17 (what the one-command script
requires). Accept the SDK licences yourself in Android Studio.

```bash
pnpm install
pnpm --filter "@tonightly/mobile^..." build          # packages the app imports
cd apps/mobile
EXPO_PUBLIC_API_URL=https://<staging-api> EXPO_PUBLIC_PRIVACY_URL=https://<site>/privacy EXPO_PUBLIC_WEB_URL=https://<site> \
  pnpm build:android:apk
adb install -r android/app/build/outputs/apk/release/app-release.apk
```

`build:android:apk` runs `expo prebuild --platform android --clean` (writes `apps/mobile/android/`, a
generated folder: never commit it) and then `./gradlew assembleRelease`. The APK is signed with the
debug key: fine for testers, not for the Play Store. `pnpm build:android:aab` makes an AAB
(`android/app/build/outputs/bundle/release/app-release.aab`) the same way; a Play upload needs a real
upload key and is a later step on the Mac.

### Path B: EAS free plan (needs a free Expo account: Nilay's decision)

`eas.json` has a `preview` profile (installable APK, internal sharing) and `preview-aab`. It holds no
addresses or keys: they live in the EAS `preview` environment.

```bash
cd apps/mobile
npx eas-cli@latest login
npx eas-cli@latest env:create --environment preview --name EXPO_PUBLIC_API_URL --value https://<staging-api> --visibility plaintext
npx eas-cli@latest env:create --environment preview --name EXPO_PUBLIC_PRIVACY_URL --value https://<site>/privacy --visibility plaintext
npx eas-cli@latest env:create --environment preview --name EXPO_PUBLIC_WEB_URL --value https://<site> --visibility plaintext
npx eas-cli@latest build --platform android --profile preview
```

The free plan has a monthly build allowance and a queue. Add `--local` to build on the Mac instead of on
Expo's machines (still needs the login, uses no build allowance).

### Check the config without building

```bash
cd apps/mobile
npx expo config --type public --json                  # name Plansy, scheme tonightly, package com.jengalabs.plansy
npx expo prebuild --platform android --no-install     # then read android/app/src/main/AndroidManifest.xml
                                                      # and res/values/strings.xml (app_name Plansy); delete android/
EXPO_PUBLIC_API_URL=https://staging-api.example.invalid npx expo export --platform android --output-dir /tmp/b36
grep -l staging-api.example.invalid -r /tmp/b36        # the address is in the bundle
```

`src/shell/__tests__/plansy-build.test.tsx` checks the name, the address from env, the profiles and the
link scheme on every test run.

## How it is built

| Part | Where | Notes |
| --- | --- | --- |
| Router | `app/` | Every route file is one line that re-exports a screen from `src/shell` or `src/features/<flow>`. Later workstreams fill their `src/features/<flow>/` folder and never touch `app/`. |
| Tabs | `src/shell/tabs.ts`, `TabsLayout.tsx` | Tonight, Explore, Plan, Activity, Me (plan/04, docs/product/11), drawn by the UI kit's `TabBar`. |
| Session | `src/shell/session.ts` | Phone code through B09 (`otpStart`, `otpVerify`). Only the refresh token is kept, in the keychain (`expo-secure-store`). Refreshes one at a time, before the access token runs out; a generation counter drops a refresh that crosses a sign-in or sign-out; a 409 (the API's grace window) keeps the session; a refused token ends it on the phone. Sign-out always reaches the API and wipes what the phone kept for that account. |
| API client | `src/shell/api.ts` | `createClient` from `packages/contracts`, `x-device-id` on every call, answers checked against the contract in dev builds, one retry after a 401. |
| Analytics | `src/shell/analytics.ts` | `track()` from `packages/analytics`; the screen is a name from the tracking plan, never a path. Events sent: `app_opened`, `signup_started`, `allergy_set` (yes/no only), `taste_picked` (count), `consent_given`/`consent_declined` (type), `onboarding_completed`. |
| Links | `src/shell/links.ts`, `app/+native-intent.tsx` | Allow-list of the links B24's notifications send (`plan/<id>` and its 9 sections, `crew/<id>/new-plan`, `place/<id>`, `event/<id>`, `explore`, `tonight`, `sign-in`). Anything else opens Tonight. |
| Notifications | `src/shell/notifications.ts` | Android channels `plans` (high) and `ideas` (default); a tap opens the linked screen and calls `markNotificationOpened` once B09 adds that route. Asking for push is B14's (C-NOT, when someone creates or joins a Plan). |
| Consents | `src/shell/consents.ts`, `ConsentCard.tsx`, `consent.ts` | The exact words of `docs/legal/07` (C-LOC, C-CON, C-SEN, C-PER v1), a card with equal Yes and No, and `answerConsent()` that stores the ID and version. A test checks the words against the document. B13 and B14 reuse them for asks in context. |
| Shell parts | `src/shell/` | Error boundary (brand copy, "Try again", "Go to Tonight"), offline banner, `Screen` (safe area, keyboard, sticky bottom bar), stub screen, not-found page, dev-only UI kit gallery at `/kit`. |
| Onboarding | `src/features/onboarding/` | First open → Welcome → phone → code → persona → diet, faith and allergies (C-SEN tick) → budget, areas, taste → personalisation ask → Tonight. Location and contacts are asked at first use, each on its own screen (founder decision #31; B17), never in onboarding. |

## Privacy rules the code keeps

- The phone number lives in memory on the sign-in screens only; it is never stored, logged or tracked.
- Allergies, diet, faith and the C-SEN tick are never stored on the phone. They go to the API only after
  the separate, unticked box is ticked. Skip records a "no" only when nothing is saved yet (a "no" makes the
  API delete a saved profile).
- Budget, areas and taste picks stay on the phone, filed under the account, until the API has a place for
  them (STATUS.md requests). All of it is wiped when that account signs out.
- Our ask always comes before the phone's own permission pop-up; "no" never triggers it. Contacts are not
  read yet, so the phone is asked for them only when someone first invites from contacts (B14).

## Checks

```bash
pnpm --filter @tonightly/mobile lint
pnpm --filter @tonightly/mobile typecheck     # app (tsc) + the node-only integration test
pnpm --filter @tonightly/mobile test          # 72 unit and screen tests (react-native-web in jsdom)
pnpm --filter @tonightly/mobile test:api      # 3 tests against the real API on its own database (needs the local stack)
```

Bundle check without a simulator:
`npx expo export --platform ios --platform android --no-bytecode --output-dir <dir>`.
`--no-bytecode` is only needed on ARM Linux (the Hermes compiler ships as an x86 binary there); on a Mac
leave it off.

## Measured (30 Nov 2026, on the server)

- First open to Tonight, signed up by phone code with every step answered: 38.5 s at a person's pace
  (1.5 s per decision, typing at phone speed), 15 s at machine speed. Goal: under 60 s.
- Cold start of the web build to the first screen: 1.4 s; 3.8 s with the CPU slowed 4×. Phone cold start
  needs the Mac device check.
- JS bundle (Android and iOS, no bytecode): 8.4 MB. 5.9 MB of its source is Phosphor icons: the UI kit
  imports `phosphor-react-native` from its root, so every icon ships (B10 request in STATUS.md).

## Not done here (see STATUS.md)

- Maestro flow F-1 on the iOS simulator and an Android emulator, cold start and app size on devices:
  need the Mac.
- Google and Apple sign-in: need the founder's developer accounts; the buttons say "not switched on yet".
