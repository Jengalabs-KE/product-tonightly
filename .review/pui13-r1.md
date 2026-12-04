Round: 1
Findings: 10
Blockers: 0
Majors: 4

Reviewed: `origin/oracle/pui13` at 898df4864fea7f3569b8683ca61a44d5f7dfe054, diff `origin/main...origin/oracle/pui13` (fork point e5260c04). Part hand-over `.handover/pui13-build.md`. Reviewer: fresh session, opus, effort high.

## Was round 1 earned?

- Build brief "Done when" with a test per edge case: **no**. Its first line is "0.4", the row's size, not a check (see finding 1). The plan row's own test column (titles at 17:00 and 23:00 city time; personalisation off shows no personal reason and the line says so; shots of 4 states) was used by the builder instead, and each has a test.
- Builder ran the touched tests, typecheck and lint and pasted the output: yes (`Tests 51 passed (51)` alone; `741 passed (741)` full app run; lint and typecheck pass).
- Self-check and known limits: yes, both present.

## The build's "Done when", line by line

- "0.4": not a check; cannot be judged. Taken as the plan row's test column instead:
  - Titles change at 17:00 and 23:00 city time: **met**. `tillyPicks.test.tsx:43-65` tests 04:59, 05:00, 16:59, 17:00, 22:59, 23:00 and the same instants in other offsets; `titles.ts` reads `cityParts` only.
  - Personalisation off: no personal reason shows and the line says so: **met on first load**, **not met after a withdrawal while Today stays open** (finding 3). Tests at `tillyPicks.test.tsx:164-197` and `:318-341`.
  - Shots of 4 states: **met**. 12 files in `.shots/pui13/` (ready, off, loading, empty, plus early and late titles, light and dark).
- "Every older test in the packages you touched still passes. Lint and typecheck pass.": **met by the builder's pasted output**; this review re-ran the changed test file and typecheck (see Tests).
- "The hand-over says Status: finished and is pushed.": **met** (`.handover/pui13-build.md`, `Status: finished`, on the branch).

## Findings

1. [major] `.handover/pui13-build.md` (the build brief's "Done when") The brief's Done when reads "0.4", which is the row's size estimate, so the build brief has no "Done when" with a test per edge case; by the review brief's rule a missing one is a major. The builder noticed and worked to the row's test column, so the code has the evidence, but the gate itself was not there. Fix (orchestrator): for round 2, rewrite the build brief's Done when from row 133.13's test column, add the edge cases found here (withdrawal while Today is open, Undo after the Why-sheet Not for me, release build with no port), and judge against that.

2. [major] `apps/mobile/src/features/tonight/TillyPicks.tsx:46` with `TonightScreen.tsx:75` With no port given (the case on main until pex35), every build, release included, draws the fixture on Today for every person: made-up venues with a "Verified" seal (`fixture.ts:119`), a made-up "Rated 4.5 on Google, 860 ratings" (`fixture.ts:167`) and, for a person with personalisation on, "2 friends are going" (`fixture.ts:144,147`), a false claim about their friends. The builder flagged this as a known limit, but it breaks the repo's own rule for fixtures: `apps/mobile/src/features/ask/model/useTilly.ts:3-5` says "The app never shows made-up places unless EXPO_PUBLIC_TILLY=fixture is set on purpose", and `plan/data/bookingPort.tsx:8-11` gates its stand-in on `__DEV__` or an `EXPO_PUBLIC_` flag. It also attributes a made-up rating to a real third party. Fix: when no port is given and the build is not a dev build or an explicit `EXPO_PUBLIC_` fixture flag, render nothing (the same as the error state); keep the fixture for tests, shots and dev builds; add a test that a release-mode mount with no port draws no shelf.

3. [major] `apps/mobile/src/features/tonight/picks/usePersonalised.ts:112` The consent is read once per account (`personalisation:${who}`) and never again. Today is a tab and stays mounted, and Settings (`app/settings.tsx`) is pushed over it, so a person who withdraws personalisation in Settings (the very place the shelf's Why sheet sends them, `TillyPicks.tsx:132-135`) comes back to the same shelf still showing "Like the rooftop bars you saved" and "2 friends are going" until the app restarts or they pull to refresh. Turning it on has the same lag the other way. The picks key (`TillyPicks.tsx:96`) does not change either, so the personalised reply is not asked again. `explore/hub/location.ts:171-182` re-reads its consent on focus and on app-active for exactly this reason ("docs/legal/07 rule 7: a withdrawal (in Settings, B17) takes effect at once. Tabs stay mounted"). G8's "Nothing personal is used" can be got round in normal use. Fix: re-read the personalisation consent on focus and on AppState "active" as `location.ts` does, put the personalisation answer in the picks key so the reply is asked again, and add a test: yes, shelf shows personal reason, withdraw, refocus, personal reason gone.

4. [major] `apps/mobile/src/features/tonight/TillyPicks.tsx:77` Not for me from the Why sheet: after the 5 seconds the port is told (`tell(card)`), but the key stays in `hiddenKeys`. The kit card, whose own Undo state is still "shown", then draws "Hidden." with an Undo button for as long as the shelf is open (`packages/ui-native/src/v2/exploreCard.tsx:277-285`: Undo shows whenever its state is not "told"). Tapping that Undo later calls `undoHide`, which brings the card back on screen, while the port has already hidden it (the fixture leaves it out of the next load; pex35's server will too). The person sees the pick restored, and it is gone the next time. The test at `__tests__/tillyPicks.test.tsx:437-448` checks the port is told but not that Undo goes away. Fix: when the timer fires, mark the key as told and draw the row without Undo (as the card does for its own Not for me), and test that no Undo shows after 5 seconds.

5. [minor] `apps/mobile/src/features/tonight/TillyPicks.tsx:114` "See more" pushes `/explore?window=tonight`, but `ExploreScreen.tsx:41` reads only `feed`, `occasion`, `collectionId` and `title`, so it opens Explore home, not "Explore set to Tonight" as row 133.13 asks. The hand-over says so (pex41), but the test names at `tillyPicks.test.tsx:139` and `:381` claim "opens Explore set to Tonight". Fix: rename the tests to what they prove, and record in the plan that the Tonight part of row 133.13 lands with pex41.

6. [minor] `apps/mobile/src/features/tonight/picks/titles.ts:42` with `picks/PicksWhy.tsx:156` The off line says "Turn on in Why this?" (spec G8 words), but the Why sheet has no switch; it sends the person on to Settings. The builder chose this on purpose (turning it on records a consent) and listed it for checking, but the line now promises a switch that is not there. Fix: a founder or design call: either put the switch, with the consent words, in the sheet, or change the line (for example "Not personalised. Turn on in Settings.").

7. [low] `apps/mobile/src/features/tonight/picks/titles.ts:45` The empty state always says "Nothing new near you tonight." even when the shelf title says "Tonight in Westlands" or "in Nairobi". These are the spec's words, but they clash with the builder's own rule that "near you" shows only when measured from the person. Fix: use `nearText(where)` in the empty title.

8. [low] `apps/mobile/src/features/tonight/picks/TillyPicksView.tsx:57` After Not for me hides a card, the line still says "Three for tonight". Fix: count only cards not hidden.

9. [low] `apps/mobile/src/features/tonight/TillyPicks.tsx:33-40` The clock ticks every 60 seconds from mount, not on the minute, and is not refreshed when the app comes back to the front, so the title can flip up to a minute late at 17:00 and 23:00. Fix: also set `now` on AppState "active" and on focus.

10. [low] merge commit 898df486 Its message names the vendor in the branch name ("Merge claude/pui13-build-a1-..."), against repo rule 8 and decision 146. This is the orchestrator's merge, not the builder's code. Fix: rename the branch in the merge message when this part merges to main.

## Rules

- No secrets, `.env` or personal data in the diff. The fixture's venues and lines are made up and name no person (test at `tillyPicks.test.tsx:505`).
- No hard-coded machine paths. The shots script uses a port in 5180-5189 and refuses others.
- No GitHub Actions or workflow files touched. No `main` changes.
- Files touched are the row's two plus new files under `tonight/picks/` and the test; nothing else in the app changed.

## Tests run by this review (in `apps/mobile`, on 898df486)

Set-up: `pnpm install --frozen-lockfile --config.strict-dep-builds=false`, then `pnpm --filter @tonightly/analytics --filter @tonightly/fixtures --filter @tonightly/geo --filter @tonightly/huddle-engine build` (their types are needed by typecheck).

- `timeout 900 pnpm exec vitest run src/features/tonight/__tests__/tillyPicks.test.tsx`: `Test Files  1 passed (1)` / `Tests  51 passed (51)`.
- `timeout 900 pnpm typecheck` (`tsc --noEmit && tsc -p tsconfig.node.json`): pass, no errors.
- `timeout 900 pnpm exec eslint src/features/tonight`: pass, no output.
- Not run: the shots script `picks/dev/shots-pui13.mjs` (needs a browser and the internet for hotlinked photos; the shots were looked at as committed files only). The full app suite was not run (not required).

The passing tests do not cover findings 2, 3 and 4: no test mounts the shelf as a release build with no port, none withdraws the consent while Today stays open, and none checks that Undo goes after the 5 seconds.

Tests: pass
Verdict: fix needed
