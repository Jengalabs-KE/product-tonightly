Round: 1
Findings: 2
Blockers: 0
Majors: 0
1. [minor] docs/store/eas-release.md:47 (step 2) with apps/mobile/src/shell/__tests__/plansy-build.test.tsx:241-246 The doc and the new test contradict each other.
   - The doc tells Nilay to run `eas init`, which writes `extra.eas.projectId` and `owner` into app.json, and to leave that change uncommitted. Step 3 says the same for `ascAppId` and the Apple team: keep them in a local, uncommitted eas.json change.
   - The new test fails on exactly those local changes: `expo` must have no `owner` or `extra`, raw app.json must not contain `projectId`, and `submit.production.ios` must equal `{}` with no `ascAppId` or `appleTeamId`.
   - So once Nilay follows the doc, the doc's own "Check the setup without building" command (`pnpm turbo run lint typecheck test`, :86) fails on his Mac, and the failure reads like a leaked secret.
   - The Expo project id, the owner name and the App Store Connect app id are identifiers, not credentials. Keeping them out of git also means a build from any other checkout runs `eas init` again and can link a second project.
   - Suggested fix (Nilay's choice): either commit the project id, owner and `ascAppId` once they exist (the test then allows `extra.eas.projectId` as a UUID and a fixed owner), or keep them local and have the doc say the store-build test fails until that local change is put away.
2. [low] apps/mobile/app.json:19 `NSAllowsLocalNetworking: true` also goes into the store build, so App Store users' builds may make plain-HTTP calls to local-network addresses. Only testers on a laptop's Wi-Fi need that. Apple accepts it without a justification, so this is tidiness, not a rejection risk. Suggested fix: keep it only in the preview profile (an app.config that reads the EAS profile), or say in the doc that it is kept on purpose.
Tests: pass
Verdict: minors only

Reviewed: oracle/plseas at 670d349d (`git diff c22d8920...670d349d`: app.json, eas.json, plansy-build.test.tsx, docs/store/eas-release.md, plus the build hand-over).

## Round 1 earned (decision 144 (6))
Yes. The hand-over has the "Done when" self-check line by line (app ID and production profile, no secret, every permission has a purpose text, doc lists commands and what to supply), each with its test. It pastes the full mobile lint, typecheck and test run (`Test Files 41 passed (41)`, `Tests 631 passed (631)`) and lists its known limits.

## What held
- Scope matches the goal: a store build and submit config with no credentials. Nothing extra: no workflow file, no package or lockfile change, no code outside the test.
- No secret, key path, account id, address or e-mail is in eas.json or app.json (read by eye and enforced by the test). `production.env` is empty; the three build settings come from the EAS `production` environment, and a release build missing any of them already shows the missing-settings screen (apps/mobile/src/shell/RootLayout.tsx:27, `missingReleaseSettings` in config.ts:44).
- `environment` on a build profile is valid for the pinned `cli.version >= 16.0.0`. `distribution: store`, `buildType: app-bundle`, `track: internal`, `releaseStatus: draft` are standard keys, and a draft on the internal track reaches nobody by accident.
- The location plugin switches are real: expo-location 58.0.23's plugin removes `NSMotionUsageDescription` when `motionUsagePermission` is false (withLocation.js:210-235). It skips the temporary full-accuracy text when `locationFullAccuracyPermission` is false (:217). It adds ACTIVITY_RECOGNITION only when `isAndroidMotionActivityEnabled` (:252). The app never calls motion or temporary full accuracy (`git grep` for DeviceMotion, Pedometer, watchHeading, requestTemporaryFullAccuracy in apps/mobile: nothing), so nothing it uses is switched off.
- The permission test runs the real `expo config --type introspect`. It pins the exact set of iPhone usage keys and fails on any unmapped Android permission, so a new library permission cannot slip in silently. Nothing existing was weakened (only additions to the test file).

## Known, not counted
- No EAS build or submit has been run, so whether EAS accepts the profiles is unproven until Nilay runs one (the builder says so).
- `ITSAppUsesNonExemptEncryption` is left to Nilay (a legal answer); the doc says so.
- apps/mobile/README.md still describes only the preview profile (off limits for the build).
- The first Android upload by hand is Google Play's usual rule, not tested.

## Tests that ran (this Mac seat, load 21-36)
- `timeout 900 npx vitest run src/shell/__tests__/plansy-build.test.tsx` (in apps/mobile, worktree of 670d349d, using the main checkout's installed node_modules; no lockfile change touches the mobile app): `Test Files 1 passed (1)`, `Tests 26 passed (26)` (19 before plus the 7 new).
- `pnpm --filter @tonightly/mobile typecheck`: NOT valid here. A fresh `pnpm install` was not run (disk 98% full), and the borrowed install has no node_modules in packages/*. `tsc --noEmit` therefore gives "Cannot find module 'zod'" errors in packages/contracts and 37 errors elsewhere from the same cause, none in plansy-build.test.tsx. The builder's clean typecheck after building the packages stands; a server rerun can confirm it.
- The full suite was not run.
