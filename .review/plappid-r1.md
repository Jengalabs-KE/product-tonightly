Round: 1
Findings: 5
Blockers: 0
Majors: 0
1. [minor] tests/e2e/mobile/flows/f01-onboarding.yaml:4 Fifteen Maestro flows still use `appId: ke.tonightly.app.dev`, a placeholder that never matched app.json, so none of them can launch the app now that the ID is permanent. The same line is in tests/e2e/mobile/flows/f02 to f09 (line 4 each), tests/e2e/mobile/subflows/sign-in.yaml:4, apps/mobile/src/features/explore/e2e/f02-home-and-ask.yaml:5, apps/mobile/src/features/explore/e2e/f03-place-page.yaml:3, apps/mobile/src/features/night/e2e/maestro/f07-the-night.yaml:7, apps/mobile/src/features/plan/e2e/maestro/f04-group-plan.yaml:5 and apps/mobile/src/features/plan/e2e/maestro/f05-booking.yaml:3. This was already wrong on main; the change fixed only f06-ask-and-chat.yaml. Fix: set `appId: com.jengalabs.plansy` in all fifteen.
2. [minor] tests/README.md:80 Says "App id for Maestro is `ke.tonightly.app.dev`. B36 sets the real identifiers." B36 has now set them. Fix: say the app ID is `com.jengalabs.plansy` (Nilay, 3 Dec 2026).
3. [minor] STATUS.md:789 Says the f06-concierge-chat flow's appId "should be `app.tonightly.dev`", the old ID. Anyone following it puts the old ID back. Fix: change it to `com.jengalabs.plansy`.
4. [minor] apps/mobile/README.md:65 `adb install -r` on a phone that still has an earlier test APK (package `app.tonightly.dev`) adds a second Plansy app instead of updating it; sign-in and settings do not carry over. Fix: add one line telling testers to remove the old build first (`adb uninstall app.tonightly.dev`).
5. [low] apps/mobile/src/shell/__tests__/plansy-build.test.tsx:200 The test title "keeps the Android package and iOS bundle id that sign-in and the stores already use" now says the opposite of what changed. Fix: rename it to "uses the permanent app ID com.jengalabs.plansy on Android and iOS".
Tests: pass
Verdict: minors only

## Checks under Step 2

- **New ID on both platforms, scheme unchanged.** Yes. apps/mobile/app.json:13 `ios.bundleIdentifier` and apps/mobile/app.json:17 `android.package` are `com.jengalabs.plansy`. apps/mobile/app.json:6 `scheme` is still `tonightly`. `npx expo config --type public --json` at 6120660 prints scheme `tonightly`, iOS `com.jengalabs.plansy`, Android `com.jengalabs.plansy`. The test pins both IDs (plansy-build.test.tsx:201-202) and the scheme (plansy-build.test.tsx:216-217).
- **Old ID `app.tonightly.dev` left behind.** Only in STATUS.md:789 (finding 3). Nothing in builds, deep links, auth redirects, push or scripts needs it:
  - Builds: apps/mobile/eas.json has no bundle ID; there is no android/ or ios/ folder in git (prebuild output is not committed).
  - Deep links: they use the `tonightly` scheme (apps/mobile/src/shell/links.ts:6), not the bundle ID. There is no apple-app-site-association, assetlinks.json or associated-domains setting.
  - Auth: sign-in is phone code only. There is no Google or Apple sign-in, no expo-auth-session and no redirect URI tied to the ID (Welcome.tsx:23 notes they come later).
  - Push: Expo push token only (apps/mobile/src/features/plan/ui/NotifyAsk.tsx:38). There is no google-services file, APNs topic or server-side allowlist of bundle IDs in apps/api or services.
  - Maestro: the one flow on the old ID is updated. Fifteen others use a different placeholder (finding 1).
  - Docs: apps/mobile/README.md is updated; tests/README.md:80 is not (finding 2).
- **Merge with `oracle/plansy-b36-icon-mac` (7eec42b).** Clean. That branch changes `adaptiveIcon` (app.json:24-26) and the splash `backgroundColor` (app.json:39), separate from the ID lines (13, 17). `git merge-tree --write-tree` of 6120660 with the icon branch writes a tree with no conflicts. 6120660 also merges cleanly onto the current origin/main (7eff3f8), which has moved five commits since its base.

## Test

`pnpm exec vitest run src/shell` in apps/mobile, in a separate worktree at 6120660, after building the workspace packages the tests import:

```
 Test Files  5 passed (5)
      Tests  51 passed (51)
```
