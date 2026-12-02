Status: finished
Model and effort I ran as: Opus 5.5, medium

What I did: The app now shows the name Plansy everywhere a person sees it: home-screen and store name, store description, first-open wordmark, screen-reader labels, the age line and the offline message. The API address comes from `EXPO_PUBLIC_API_URL` at build time (staging, a tunnel, or local by default). There are two free Android test-build paths: a local Gradle build (`pnpm build:android:apk`/`:aab`) and an EAS `preview` profile. Neither puts a URL or key in the repo.

Files changed:
- apps/mobile/app.json (name Plansy, description, android.versionCode 1; scheme, slug and package unchanged)
- apps/mobile/eas.json (new: `preview` APK profile and `preview-aab`, EAS `preview` environment, no env values)
- apps/mobile/package.json (scripts `build:android:apk`, `build:android:aab`)
- apps/mobile/README.md (new section "Android test build (free)": settings table, Mac Gradle command, EAS command, config check)
- apps/mobile/src/shell/config.ts (`apiUrlFrom()` and `missingReleaseSettings()`, both pure and tested; blank counts as unset; trailing slash dropped)
- apps/mobile/src/shell/brand.tsx (new: `APP_NAME`, `PlansyWordmark` drawn from brand/v2/logo/plansy-wordmark-dark.svg)
- apps/mobile/src/shell/api.ts (offline message says Plansy)
- apps/mobile/src/features/onboarding/screens/FirstOpen.tsx (Plansy wordmark and screen-reader label)
- apps/mobile/src/features/onboarding/screens/Phone.tsx ("Plansy is for people 18 and over.")
- apps/mobile/src/features/plan/screens/Members.tsx (link-preview icon is read out as "Plansy app icon")
- Tests: apps/mobile/src/shell/__tests__/plansy-build.test.tsx (new), plus updated expectations in src/shell/__tests__/session.test.ts, src/features/onboarding/__tests__/screens.test.tsx and src/features/plan/__tests__/screens.test.tsx
- .handover/plb36-android.md

Tests run and result (in apps/mobile, after `pnpm install` and `pnpm --filter "@tonightly/mobile^..." build`):
- `pnpm test`: pass
  ```
   Test Files  23 passed (23)
        Tests  405 passed (405)
  ```
  (Before my change: 22 files, 391 tests, all passing. I added 14 new tests and changed 3 assertions.)
- `pnpm typecheck` (tsc app + node): pass, exit 0, no errors
- `pnpm lint` (eslint .): pass, exit 0, no problems
- Config check, `npx expo config --type public --json`: pass
  ```
  {'name': 'Plansy', 'slug': 'tonightly', 'scheme': 'tonightly', 'version': '0.0.1'} {'package': 'app.tonightly.dev', 'versionCode': 1, 'adaptiveIcon': {'backgroundColor': '#2A2140'}}
  ```
- Config check, `CI=1 npx expo prebuild --platform android --no-install`: pass ("Finished prebuild"; package.json "no changes"; the generated android/ folder was then deleted). From the generated AndroidManifest.xml and strings.xml:
  ```
  <category android:name="android.intent.category.BROWSABLE"/>
  <data android:scheme="tonightly"/>
  <string name="app_name">Plansy</string>
  applicationId 'app.tonightly.dev'   versionCode 1   versionName "0.0.1"   release signingConfig signingConfigs.debug
  ```
- JS bundle for Android with the env URL, `EXPO_PUBLIC_API_URL=https://staging-api.example.invalid/ npx expo export --platform android`: pass. It made a 12 MB Hermes bundle (`entry-….hbc`), and `grep -l staging-api.example.invalid` finds the address inside it.
- Gradle APK build: not run in the cloud. Installing the Android SDK needs its licences accepted, and the session's safety check refused to accept them on Nilay's behalf. The exact Mac command is below and in apps/mobile/README.md.

Exact command for the Mac (Android Studio with its SDK installed and licences accepted; Java 17 or 21):
```
pnpm install && pnpm --filter "@tonightly/mobile^..." build
cd apps/mobile
EXPO_PUBLIC_API_URL=https://<staging-api> EXPO_PUBLIC_PRIVACY_URL=https://<site>/privacy pnpm build:android:apk
adb install -r android/app/build/outputs/apk/release/app-release.apk
```

Self-check against the brief:
- No user-visible string shows the old name (test): true. `plansy-build.test.tsx` › "no screen text, label or message in the app's code still says Tonightly" scans every non-test .ts/.tsx file in src/ and app/ (comments removed; the existing `.replace(/Tonightly/g, "Plansy")` guards allowed). I proved it catches a regression by putting the old offline message back: the test failed and named `src/shell/api.ts`. Rendered checks: "the first-open screen shows the Plansy wordmark and reads Plansy aloud", "the offline message names Plansy", "home screen and store: app.json name and description say Plansy", and the plan Members screen test asserts the role img "Plansy app icon" and no img named Tonightly.
- The API base URL comes from env (test): true. "uses EXPO_PUBLIC_API_URL when it is set", "falls back to the local API when it is unset or blank", "the app's API_URL is the value in the environment at build time" (stubs the env and re-imports config), and "a release build names the settings it is missing". The Android export above shows the URL baked into the real bundle.
- The Android test build command is documented and either ran or its config passes a check (pasted output): true. The commands are in the README section "Android test build (free)", and the expo config, prebuild and export outputs are pasted above. The Gradle step itself did not run here (licence acceptance; see Known limits).
- Deep links still open the app (test or config check): true. The tests "the scheme the phone registers is the one the link reader accepts" (app.json scheme == links.ts SCHEME == "tonightly") and "links from notifications and WhatsApp open their screen" cover it. The prebuild manifest shows the `tonightly` VIEW/BROWSABLE intent filter.
- Your own tests cover each line above (test names in the hand-over): true, all named above. Also "has a free EAS preview profile that makes an installable APK, and an AAB variant", "keeps addresses and keys out of the repo: no env values in eas.json", "keeps the Android package and iOS bundle id that sign-in and the stores already use" and "the wordmark is drawn, with the name only as its label".
- The hand-over says `Status: finished` and is pushed: true (this file, pushed to this attempt's branch).

Known limits:
- No APK or AAB was produced in the cloud (no Android SDK; licence acceptance is Nilay's). The config, prebuild and JS-bundle checks pass. The first real Gradle run is on the Mac.
- The release APK is signed with the debug key: fine for testers, not for Play. A Play upload key and listing are a later Mac step.
- A release APK only talks to https:// addresses. Android blocks plain HTTP in release builds, so a local `http://` API needs the dev build or a tunnel (README says so).
- The app icon and splash image are still the v1 moon bubble. They contain no text, so no old name shows, but they are not the v2 Plansy bubble-p or Cobalt colours. The icon swap belongs with the logo pass.
- The UI kit (packages/ui-native, outside this part's files) still has "Tonightly" in the default labels of `Mark`, `Wordmark` and `AppIcon` and in its `/kit` gallery title. The app no longer shows `Wordmark`. `Mark` is always used with `label={null}`. `AppIcon`'s label is hidden behind a "Plansy app icon" wrapper (it is still in the web DOM under aria-hidden). `/kit` is dev-only.
- Text that comes from the API (for example the ratings label "Rated on Tonightly" or a source "Tonightly checks") is changed by the existing `brandWords()` guard in Explore only. Other server text is the API's rename pass.

What is left or risky:
- Renames I did NOT make, because they would break sign-in, notification or WhatsApp links already sent, or the store identity (decision for Nilay):
  - The deep-link scheme `tonightly://`. It is used by services/notify templates, src/shell/links.ts and the night home-safe link. Moving to `plansy://` needs the app to register both schemes for a while, the notify templates to switch, and links.ts to accept both. Activity already accepts `plansy://take/...`.
  - The Android package and iOS bundle id `app.tonightly.dev`. Changing it makes a new app on the phone (testers lose their session) and a new store listing.
  - The Expo slug `tonightly` (EAS project name; not user-visible).
  - The storage keys `tonightly.*` on the phone. Renaming them would sign everyone out and lose drafts.
- The root .gitignore does not list `apps/mobile/android/` (or `ios/`). `build:android:apk` generates that folder, so the Mac should add `apps/mobile/android/` and `apps/mobile/ios/` to .gitignore (outside this part's files).
- EAS path B needs a free Expo account (`eas login`), which is Nilay's decision. No account was created.

## Founder said
nothing
