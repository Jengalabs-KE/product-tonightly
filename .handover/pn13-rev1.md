# Hand-over: pn13 review, round 1

Status: finished
Model: opus, effort: high
Branch: claude/pn13-rev1-a1-z95phb (from origin/oracle/pn13 at 50efdf79)
Report: `.review/pn13-r1.md`. Verdict: minors only (5 findings: 0 blockers, 0 majors, 3 minor, 2 low). Tests: pass.

## Round 1 earned (decision 144 (6))

1. The build brief had a "Done when" with a test per case: yes. Each line copied into this review brief maps to a named test in the builder's self-check.
2. `.handover/pn13-build.md` has the pasted output of the touched tests: yes (`Test Files 7 passed (7)` / `Tests 185 passed (185)`, typecheck and lint results).
3. It has a self-check and known limits: yes, both sections are there.

## Build "Done when", line by line

- `production` carries the marker and nothing else in `env`; `preview` and `preview-aab` do not: holds (`eas.json`, `plansy-build.test.tsx`). See finding 1 (`preview-aab` still makes a store-format file without the marker) and finding 5 (EAS server variable precedence is not proven).
- Marker on and `EXPO_PUBLIC_PICKS_FIXTURE=1`, also with `dev` true: no made-up picks. Holds (`fixtureGate.ts`, `tillyPicks.test.tsx`, which mounts the shelf with the marker stubbed).
- Marker on and `EXPO_PUBLIC_TILLY=fixture`: Tilly is live. Holds (`tillyMode`, `ports.test.ts`). The second guard in `makeTilly` has no test (finding 4).
- Marker on and `EXPO_PUBLIC_TILLY=fixture`, or the route missing: no made-up posters or link reader results. Holds for the pure functions (`store-build.test.ts`). The Ask screen's own wiring has no test (finding 2).
- Marker off: dev, preview, screenshot and test behaviour unchanged. Holds: the marker-off cases in the new tests give the fixture as before, and the old cases still pass.
- Every other made-up review or rating path shut with a test, or named as a limit. Holds. My own search: every non-test file under `apps/mobile/src` and `apps/mobile/app` that names a fixture, sample or demo; every `EXPO_PUBLIC_*` switch the app reads; the UI kit's `SAMPLE_*` exports (only the picks fixture uses them); the `(dev)/kit` route (redirects outside `__DEV__`); `expo-updates` (not installed, so no over-the-air bundle can ship without the marker); the mobile web export (used only for local previews; `apps/web` is a separate app with its own gates, outside this part). `EXPO_PUBLIC_BOOKING_TEST_MODE` makes no reviews; the builder names it.
- `docs/store/eas-release.md` says demo reviews are staging only: holds. One line overclaims (finding 5).

## Other review points

- Marker read as a literal: `process.env.EXPO_PUBLIC_STORE_BUILD`, dot access, the same form as the app's other `EXPO_PUBLIC_*` reads, so the Expo bundler inlines it. Not checked with a real bundle (no EAS run; a local export was not run inside the test time).
- No profile extends `production`. Only the `production` submit profile exists.
- Closed ports when the route is missing: plain lines, no crash and no endless spinner. The Ask sheet's `PosterSheet` catches the rejection, shows `messageFor(e)` (the 404 message as written) and returns to the "choose" step. The Tilly sheet's `PosterCard` shows `POSTER_WORDS.noPort` for a null port. Dormant today: `createSubmission` is in `@tonightly/contracts`.
- `AskScreen.tsx` now imports from `useLinksAndPosters.tsx`: no import cycle (that file does not import the Ask screen). Fixture code (`world.json`, `fixturePosters`, `fixtureLinkReader`) is still in the bundle, as it was before, but no store-build path calls it.
- `seedDemo`: cannot write to a production database as wired. Its only caller, `preview-b17.mjs`, hard-codes `postgresql://...@127.0.0.1:54422/<private db>` and refuses `postgres`. The function itself has no host guard; the builder names this.
- Tests fail if the marker is ignored: yes for `fixtureGate`, `tillyMode`, `appPosterPort`, `appLinkReader` and `isStoreBuild`. No for the Ask screen wiring and the `makeTilly` guard (findings 2 and 4).
- `CLAUDE.md`: no secrets, personal data or hard-coded paths in the diff; `main` is not touched; no workflow file is touched; no CI run.

## Tests run (each inside `timeout 900`)

- `pnpm install --frozen-lockfile`: the packages were installed (1192 added). The command then exited 1 with `ERR_PNPM_IGNORED_BUILDS` (build scripts for esbuild and sharp not approved). This did not block the build or the tests.
- `pnpm --filter "@tonightly/mobile^..." build`: pass (fixtures, huddle-engine, geo, analytics: Done).
- `pnpm --filter @tonightly/mobile exec vitest run src/shell/__tests__/plansy-build.test.tsx src/shell/__tests__/storeBuild.test.ts src/features/tonight/__tests__/tillyPicks.test.tsx src/features/ask/__tests__/ports.test.ts src/features/ask/anywhere/__tests__/store-build.test.ts`:

```
 Test Files  5 passed (5)
      Tests  111 passed (111)
```

- `pnpm --filter @tonightly/mobile typecheck`: pass (`tsc --noEmit && tsc -p tsconfig.node.json`, no errors).
- `pnpm --filter @tonightly/mobile lint`: pass (`eslint .`, no output).

## Founder said

(nothing)
