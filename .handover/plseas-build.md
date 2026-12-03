Status: finished
Model and effort I ran as: sonnet, high

## What I did
Checked `eas.json` and `app.json` as they were, and added only what was missing for a store build. Nothing was built, uploaded or signed up for.

- `eas.json`: new `production` build profile (store distribution, Android AAB, EAS `production` environment, no env values) and a `submit.production` profile (Android: internal track, draft; iPhone: empty). `preview` and `preview-aab` are untouched.
- `app.json`: added `ios.buildNumber` "1". Hardened iPhone network rules (`NSAllowsArbitraryLoads` false, `NSAllowsLocalNetworking` true), because Expo's default allows all plain HTTP. Switched off three things the app never uses in the `expo-location` plugin: `motionUsagePermission`, `locationFullAccuracyPermission`, `isAndroidMotionActivityEnabled`. Before this, the finished iPhone file carried two stock sentences ("detect your current motion activity", "precise location") that did not match the app.
- Test: a new "store build" block in `plansy-build.test.tsx` (7 tests).
- Doc: `docs/store/eas-release.md` (new): what is set, permission table, what Nilay must supply, commands, checks, what is not done.

## Files changed
- apps/mobile/eas.json
- apps/mobile/app.json
- apps/mobile/src/shell/__tests__/plansy-build.test.tsx
- docs/store/eas-release.md (new)
- .handover/plseas-build.md (new)

## Test count lines
- `pnpm install --frozen-lockfile --config.strict-dep-builds=false`: installed; it ended with the notice "Packages awaiting approval: esbuild, sharp" (a pnpm notice, nothing missing).
- `pnpm turbo run lint typecheck test --filter=@tonightly/mobile`: did not start here. Turbo could not start its package builds in this container ("Exec format error", `@tonightly/geo#build` and `@tonightly/fixtures#build`, before any code ran). I ran the same three scripts by hand inside `apps/mobile` instead, after `pnpm --filter "@tonightly/mobile^..." build` made the packages it imports.
- `pnpm lint` (eslint .): pass, no output.
- `pnpm typecheck` (tsc --noEmit && tsc -p tsconfig.node.json): pass, no output. (Before the package builds it showed errors only about unbuilt `@tonightly/analytics`, `fixtures`, `geo`; none in my files.)
- `pnpm test` (vitest run): Test Files 41 passed (41); Tests 631 passed (631). `plansy-build.test.tsx` alone: 26 passed (19 before, 7 new).

## Self-check against "Done when"
- A test asserts the app ID on both platforms and the production profile: yes. "the app ID is com.jengalabs.plansy on both platforms, and the production profile builds that app for the stores" checks `bundleIdentifier`, `package`, and the production profile (store distribution, `production` environment, AAB, no `extends`). A second test checks the submit profile.
- No secret, key path with a value or account id committed: yes. Test "commits no secret, key path, account id or address" fails on `ascAppId`, `appleId`, `appleTeamId`, `serviceAccount`, key file types, `projectId`, `owner`, `extra`, any URL, or email in `eas.json` or `app.json`. I also read both files by eye. No `serviceAccountKeyPath` is in the file; the Google key goes to EAS with `eas credentials`.
- Every permission the app asks has a purpose text: yes. The test resolves the finished app the way a build does (`expo config --type introspect`), requires the iPhone usage keys to be exactly contacts, location when in use, microphone and photos (each over 60 characters, none a library stock sentence), and fails on any Android permission that is not mapped to one of those texts or on a short list of silent ones (internet, audio settings).
- The doc lists the commands and what the founder must supply: yes, `docs/store/eas-release.md` sections "Commands" and "What you must supply".

## Known limits
- Not run: any build, submit or `eas` command. Whether EAS accepts the profiles is unproven until Nilay runs a build. The profile keys used are standard (`distribution: store`, `buildType: app-bundle`, `track`, `releaseStatus`).
- `ITSAppUsesNonExemptEncryption` is not set. It is a legal answer for Nilay (the app uses only standard HTTPS); the doc says so. Apple will ask on each upload until it is set.
- `ascAppId`, Apple team, Android service account key, Expo project id are all left to Nilay. `eas init` writes the project id into `app.json`; the doc says not to commit it. Push tokens need that id.
- `appVersionSource` stays `local`, with no `autoIncrement`, so version numbers are raised by hand (doc says so). Switching to remote counting is a later choice.
- The prices of the Apple and Google developer accounts and the free EAS build allowance are named as costs but not quoted; the doc points to the official pages. I did not look them up.
- The "first Android release must be uploaded by hand" line in the doc is from Google Play's usual rule, not tested here.
- `apps/mobile/README.md` was off limits, so its "Path B" text still names only the preview profile. The new doc covers production.
- The iPhone network change means a release build will not call plain-HTTP addresses outside the local network. The README already says a release build uses `https` only.

## What is left
- Nilay: the items under "What you must supply" in `docs/store/eas-release.md`, then one real `preview` or `production` build to prove the profiles.
- A later part could link the new doc from `apps/mobile/README.md`.

## Founder said
nothing
