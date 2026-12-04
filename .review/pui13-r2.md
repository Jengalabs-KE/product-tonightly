Round: 2
Findings: 4
Blockers: 0
Majors: 0

Reviewed: `origin/oracle/pui13` at 5d3a42924e7914dbd93da739cb4a0191bc441a12. The fix diff is `git diff 6c01460f origin/oracle/pui13 -- apps` (`TillyPicks.tsx`, `picks/TillyPicksView.tsx`, `picks/usePersonalised.ts`, new `picks/fixtureGate.ts`, `__tests__/tillyPicks.test.tsx`). Also read: `.handover/pui13-fix1.md` and `.review/pui13-r1.md`. Reviewer: a new session that did not write this code or review round 1. Model opus, effort high.

## Findings

1. [minor] `apps/mobile/src/features/tonight/picks/usePersonalised.ts:47` After a withdrawal, the old "on" answer stays until the new read comes back. So when the person returns from Settings, Today still shows personal reasons ("Like the rooftop bars you saved", "2 friends are going") for one `listConsents` round trip. `api.call` has no timeout. If that read hangs instead of failing, the reasons stay until the next focus or the next return to the front. The answer only falls to "off" when the read throws. One more edge: Settings (`settings/Privacy.tsx:95-108`) waits for its write before it shows "off". But if the person taps back while the write is still running, the re-read can return the old yes and keep it until the next focus. No personalised request goes out in that window: the request carries no personalisation field, and the server decides. A late reply cannot draw personal reasons either: `useAsync` drops a reply for an old key, and the personal lines also need `personalisation === "on"`. This is the same pattern as `explore/hub/location.ts`, but rule 7 says "takes effect at once". Fix: when Settings records a personalisation answer, tell the in-app listeners at once, the way `location.ts` does with `changed()`, and have the hook take the new answer without a network read. Also give the re-read a timeout that falls to "off". Add a test that holds the `listConsents` reply back and checks that no personal reason shows.

2. [minor] `apps/mobile/src/features/tonight/TillyPicks.tsx:81-88` A "Not for me" from the Why sheet reaches the port only when the 5-second timer ends or when the shelf unmounts. Take this case: the app goes to the background inside those 5 seconds, then the phone's system kills the paused app. The port is never told, and the pick comes back on the next launch, although the comment says "the choice stands". The kit card's own Not for me (`packages/ui-native/src/v2/exploreCard.tsx:133-160`) has the same gap. Fix: on AppState "background", tell the port about every pending hide at once and clear their timers. Do the same in the kit card. Add a test.

3. [low] `apps/mobile/src/features/tonight/TillyPicks.tsx:50` With no port in a release build, the shelf draws nothing. But `usePersonalisation` still calls `listConsents` on mount, on every focus of Today and every time the app comes to the front. Until pex35 lands, these calls are wasted. Fix: decide the port first and mount an inner component only when there is one, or give the hook an `enabled` flag.

4. [low] `apps/mobile/src/features/tonight/picks/port.ts:5,99` (and the header of `TillyPicks.tsx:10-11`) The comments still say "Today the port is the fixture" and "null when nobody gave one (the screen then uses the fixture)". Since the gate, that is true only in a dev build or with `EXPO_PUBLIC_PICKS_FIXTURE=1`. Fix: change the two comments to say that a release build with no port draws no shelf.

## Earlier findings (round 1 majors)

1. **Fixed (by the fix brief).** Finding 1 was the build brief's "Done when" reading "0.4". It was not a code finding. The fix brief has a real "Done when", and this round judged the code against it:
   - Release mount with no port: no shelf, no made-up venue, rating or friend line. **Met.** Test "a release-mode mount with no port ..." (`tillyPicks.test.tsx:550`).
   - A dev build or the explicit flag still draws the fixture, and with a port the shelf draws in release. **Met.** The dev case is tested only through the function's argument (`picksFixtureAllowed(true)`), because the vitest config sets `__DEV__` to false. The flag case is tested with a real mount. The code path is a single expression, so this is acceptable.
   - Consent withdrawn, then refocus: the personal reason is gone and the line says so. The same on AppState "active", and turning consent on is picked up on refocus. **Met** (three tests). A short window remains, see finding 1.
   - Why-sheet Undo inside 5 seconds restores the card and the port is not told. After 5 seconds the port is told once and no Undo shows. **Met** (two tests).
   - Titles still change at 17:00 and 23:00 city time, and the older tests pass. **Met.** `titles.ts` is untouched, and all 51 older tests pass.
2. **Fixed.** `picks/fixtureGate.ts:7-9` allows the fixture only when `__DEV__` is true (guarded with `typeof`) or `EXPO_PUBLIC_PICKS_FIXTURE` is exactly `"1"`. The values `"0"`, `"false"` and `"true"` are all refused. `TillyPicks.tsx:48` uses the gate, and `:117` returns null after every hook has run, so the hook order is always the same. `TonightScreen.tsx:75` puts `<TillyPicks />` with no wrapper, heading or margin of its own, so no gap is left. No `.env`, `.env.example`, `eas.json` or `app.json` sets the flag (searched the whole repo). Evidence: on the old source, the release-mount test fails and draws "Tonight in Nairobi" with "Lantern House. Verified. ... Rated 4.6"; on the fix, it passes.
3. **Fixed** (a short window remains, see finding 1). `usePersonalised.ts:50-59` reads the answer again on focus and on AppState "active". A generation counter drops out-of-order replies (`:37,47`). A failed read gives "off" (`:43-45`). The answer is tied to the person who read it (`:26,60`), so after an account switch or sign-out it shows "loading", never the other person's yes. `TillyPicks.tsx:108` puts the answer in the picks key, so the reply is asked for again. `useAsync` (`explore/hub/useHub.ts:65,74,82-88`) drops a reply that arrives for an old key, so a late personalised reply is never drawn. Evidence: on the old source, all three consent tests fail; on the fix, they pass.
4. **Fixed.** `TillyPicks.tsx:61,83-87` adds the key to `toldKeys` when the timer fires. `TillyPicksView.tsx:80-85` then draws "Hidden." with no Undo instead of the kit card. Attacks checked:
   - Undo at the 5-second edge: if the timer wins, the key is already in `toldKeys`, so the row stays "Hidden." and the port has been told. The screen and the port agree.
   - Unmount during the timer: tells once (`:67-76`).
   - Two cards hidden at once: each has its own timer.
   - A refresh or a title change after "told": `toldKeys` is kept, and a card that comes back in a new reply still draws "Hidden." with no Undo.
   - The told row replaces the kit card. The kit card's own timer was never started on this path, so its unmount tells nothing a second time.

   Evidence: on the old source, "after 5 seconds the port is told once and no Undo shows" fails; on the fix, it passes. The "Undo inside 5 seconds" test passes on both, which is expected: that path already worked and the test guards it.

## Do the new tests prove what they claim?

- 5 of the 8 new tests fail on the old source. This was checked by putting the three source files back to their 6c01460f versions and running `vitest -t "finding"`: 5 failed, as the builder reported. The other three (flag mount, port given in release, Undo inside 5 seconds) are guards and pass on both.
- The test file replaces the global `expo-router` mock so it can fire focus by hand. The replacement mock runs the callback on mount and again when the callback changes, which is what `useFocusEffect` does on a focused screen. If some code in the tree used an expo-router export the mock leaves out, the test would fail loudly, not silently, so this is safe.

## Rules

- Only the five app files listed and the fix hand-over changed. No secrets, `.env` or personal data. Fixture names are made up. No hard-coded machine paths.
- No workflow files were touched and no GitHub Actions were run. `main` was not touched.
- No vendor name in the fix commits or in the files changed.

## Notes for Nilay (not findings)

- Preview builds from EAS (`eas.json` "preview") are release builds. Until pex35 gives a real port, testers on those builds will see no picks shelf on Today. To show the made-up shelf to testers, set `EXPO_PUBLIC_PICKS_FIXTURE=1` in the EAS "preview" environment. That is a choice for you, not a fix.

## Tests run by this review (in `apps/mobile`, on 5d3a429)

Set-up: `timeout 900 pnpm install --frozen-lockfile --config.strict-dep-builds=false`, then `timeout 900 pnpm --filter @tonightly/analytics --filter @tonightly/fixtures --filter @tonightly/geo --filter @tonightly/huddle-engine build`. Both pass.

- `timeout 900 pnpm exec vitest run src/features/tonight`: `Test Files  2 passed (2)` / `Tests  67 passed (67)`.
- `timeout 900 pnpm typecheck` (`tsc --noEmit && tsc -p tsconfig.node.json`): pass, no errors. This was run again on the clean tree after the old-source check.
- `timeout 900 pnpm exec eslint src/features/tonight`: pass, no output.
- Old-source check: `timeout 900 pnpm exec vitest run src/features/tonight/__tests__/tillyPicks.test.tsx -t "finding"` with the three source files at 6c01460f gave 5 failed and 3 passed. The files were then put back (`git status` clean).
- Not run: the explore and shell-walk suites (outside this brief's list), the shots script (needs a browser), anything on a device. No database is involved.

Tests: pass
Verdict: minors only
