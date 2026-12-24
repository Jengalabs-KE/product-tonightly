# Store release with EAS: build and submit

This page is for Nilay. It says how to turn the Plansy app into a build for the Apple App Store and Google Play, and what you must supply first.

Nothing here has been run. No build was started, nothing was uploaded, no account was made. The files only hold the settings.

## What is set

App ID is `com.jengalabs.plansy` on both phones (iOS `bundleIdentifier`, Android `package`). It is in `apps/mobile/app.json`.

Build profiles are in `apps/mobile/eas.json`:

| Profile | Makes | For |
| --- | --- | --- |
| `preview` | Android APK, shared by link | Testers. Already there. |
| `preview-aab` | Android AAB | Test of the store file. Already there. |
| `production` | Store build: AAB for Android, signed app for iPhone | Google Play and the App Store. New. |

Submit profile `production` sends the Android build to the internal test track as a draft, so nobody gets it by accident. The iPhone side sends to App Store Connect (TestFlight first).

The profiles hold no address, key, password or account id. The only values in them are the two build markers below. The test `src/shell/__tests__/plansy-build.test.tsx` fails if anything else is added.

## Demo reviews are staging only

Made-up reviews, ratings, places, posters and pages are for staging, preview, dev and test builds. The store build never shows them. Nilay decided this at the launch review ("Staging only").

- Made-up content shows only in a dev build, or in a build marked exactly `EXPO_PUBLIC_PREVIEW_BUILD=1`. With that marker missing or misspelt it is blocked. The `preview` profile sets it (`preview-aab` inherits it, so never send a `preview-aab` file to a store track).
- The `production` profile in `eas.json` sets `EXPO_PUBLIC_STORE_BUILD=1`. No other profile sets it. It blocks made-up content even if the preview marker is also set.
- With the marker on, the app ignores every made-up-data switch: `EXPO_PUBLIC_PICKS_FIXTURE`, `EXPO_PUBLIC_TILLY=fixture`, `EXPO_PUBLIC_U1=fixtures` (the `/u1` screens are not there), and the dev-build rule. Tilly is always live. The picks shelf draws only from a real source. Pasted links get the one plain "can't read this page" line. Posters go to the real submission route; if that route is missing, the "Send us an event" sheet says it is not switched on yet. It never fills in a made-up event.
- Setting those variables in the EAS `production` environment cannot bring made-up data back. The marker is in git, so it cannot be left off by mistake.
- No seed of made-up Takes is ever run against the production database. The seed tools (`seedDemo` in `features/me/dev/seed.ts`, `packages/fixtures` seed) are for a private preview or staging database only.

## What changed in `app.json` for the stores

- iPhone build number `1` added. Android already had version code `1`.
- iPhone no longer allows plain-HTTP calls (`NSAllowsArbitraryLoads` is off). The app's real API is `https` only. Testers on the same Wi-Fi can still reach a laptop (`NSAllowsLocalNetworking`). Expo's default allows all plain-HTTP calls, and Apple asks you to justify that.
- Motion tracking and the "precise location" prompt are switched off. The app never uses them, but the location library added a stock sentence for each ("Allow Plansy to detect your current motion activity"). A purpose text that does not match what the app does can get a review rejected.

The permissions the app asks for, each with a purpose text, are:

| Permission | Where the text lives | Used for |
| --- | --- | --- |
| Contacts (read only) | `expo-contacts` plugin | Find friends on Plansy. Numbers are scrambled on the phone. |
| Location, while the app is open | `expo-location` plugin | Show what is near, and fair meeting places. No history kept. |
| Microphone | `expo-audio` and `expo-image-picker` plugins | Hold to talk, 60 seconds, for a review or search. |
| Photos you pick | `expo-image-picker` plugin | Photos on reviews and takes. The camera is never opened. |

Blocked on Android: write contacts, camera, draw over other apps. The test checks the list of permissions in the finished app. A new permission without a purpose text fails the test.

## What you must supply

You choose and pay for these. None goes into git.

1. **Expo account** (free). Run `npx eas-cli@latest login`. The free plan has a monthly build allowance and a queue. Check the limits on expo.dev/pricing before a big week.
2. **Expo project link.** `eas init` creates the project on your account and writes its id into `app.json` (`extra.eas.projectId`, plus `owner`). Do not commit that change. A build from your Mac uses the file as it is on disk, so it works uncommitted. Push notifications need this id too.
3. **Apple Developer Program** (paid, yearly; check the price on developer.apple.com/programs). Needed for any iPhone build for the App Store or TestFlight. EAS asks for your Apple ID at build time and makes the certificates for you. It also needs your Apple team and the App Store Connect app id (`ascAppId`) at submit time. EAS prompts for them. If you want them saved, put them in a local, uncommitted `eas.json` change.
4. **Google Play Console** (one-time fee, paid; check the price on play.google.com/console). Make the app in the console first, with the same package name.
5. **Google service account key** for submit. Make it in Google Cloud, give it release rights in Play Console, then give it to EAS with `eas credentials` (Android, Google Service Account Key). EAS keeps it. The file path never goes in git.
6. **The three build settings**, kept in the EAS `production` environment (same names as `preview`, see `apps/mobile/README.md`):
   - `EXPO_PUBLIC_API_URL`: the live API, `https`.
   - `EXPO_PUBLIC_PRIVACY_URL`: the app's privacy notice (`https://<site>/privacy/app/`).
   - `EXPO_PUBLIC_WEB_URL`: the public site, for invite links.
7. **Store forms** you answer in each console: privacy label (App Store Connect), Data safety form (Play), age rating, store texts and screenshots. Answer them from the permission table above and the privacy notice.
8. **Encryption answer for Apple.** The app only uses standard HTTPS. Apple asks about this on every upload unless `ITSAppUsesNonExemptEncryption` is set. This is your legal answer, so it is not set in the file. Decide it, then add it to `app.json` under `ios.infoPlist`.

## Commands

Run all of these from `apps/mobile`. Use `npx eas-cli@latest` in front of each one if EAS is not installed.

```bash
# once
npx eas-cli@latest login
npx eas-cli@latest init
npx eas-cli@latest env:create --environment production --name EXPO_PUBLIC_API_URL --value https://<live-api> --visibility plaintext
npx eas-cli@latest env:create --environment production --name EXPO_PUBLIC_PRIVACY_URL --value https://<site>/privacy/app/ --visibility plaintext
npx eas-cli@latest env:create --environment production --name EXPO_PUBLIC_WEB_URL --value https://<site> --visibility plaintext
npx eas-cli@latest credentials          # Android: add the Google service account key; iPhone: let EAS make certificates

# each release: raise the numbers in app.json first (version, ios.buildNumber, android.versionCode)
npx eas-cli@latest build --platform android --profile production
npx eas-cli@latest build --platform ios --profile production
npx eas-cli@latest submit --platform android --profile production --latest
npx eas-cli@latest submit --platform ios --profile production --latest
```

Add `--local` to a build to make it on the Mac instead of on Expo's machines. It still needs the login and uses no build allowance. A local iPhone build needs a Mac with Xcode.

Google Play lets the API send only after the first release exists. Upload the first AAB by hand in Play Console, then use `eas submit` from the second one on.

Raise the numbers by hand for every upload. `appVersionSource` is `local`, so EAS does not count for you. Both stores refuse a number they have already seen.

## Check the setup without building

```bash
cd apps/mobile
npx expo config --type public --json
npx expo config --type introspect --json     # the finished iPhone text and the Android permission list
pnpm turbo run lint typecheck test --filter=@tonightly/mobile
```

## Not done here

- No build, no upload, no account, no certificate, no key.
- No icon, screenshot or store text check. That is a later step.
- Push notifications on a phone need the Expo project id from step 2 and the push keys from Apple and Google. Not set up here.
