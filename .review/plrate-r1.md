# Review: plrate, round 1

Reviewer: plrate-rev1-a1 (opus, high). Fresh session; did not write this code.
Reviewed: `git diff c65455dd5...oracle/plrate` (oracle/plrate at 56f2511; 20 files, all inside the part's allowed paths), the build brief (runs/plrate-build-a1/brief.md), `.handover/plrate-build.md`, docs/product/06 "Display rules", docs/product/08 "How we use vendor data", design/prototype-v2/KIT.md `srcRating`, the API contract on oracle/p1wire (`PlaceRatings`, `getPlaceRatings`) and `private.place_vendor_ratings` (b27_01).

Round 1 earned (decision 144 (6)): yes.
- The build brief has "Done when" with a test per line (source label; never averaged; tests named).
- The builder pasted typecheck, test and lint results with counts for all three packages.
- The self-check goes through each Done-when line with test names, and lists its known limits.

Done when, checked:
- Each rating shows its source label: holds. Every row gets a non-empty `source` (Friends, Plansy Takes, the outside label); spoken text starts with it; the card line names its source. Tested in ranking, ui-web and ui-native.
- Ratings are never averaged together: holds. No function combines two sources; each row's value is `round1` of its own input. A fast-check property (300 runs) checks every row against its own input, plus a 3.0/5.0 case and 50 fixture-world vendor rows.
- Tests named in the hand-over: yes, and they match the files.
- Build brief rules: zero spend holds (keyless Google Maps and TripAdvisor search links). No personal data (made-up "Test Grill"). Vendor stays off (reads through `place_vendor_ratings`, which returns [] while paused). No `main` change. No workflow change. p1wire/p5kit not merged.

Round: 1
Findings: 10
Blockers: 0
Majors: 0
1. [minor] packages/ranking/src/ratings/index.ts:1 The goal ("the place page and cards show...") is not yet visible to anyone. Nothing is wired: no `outside` field on the getPlaceRatings route, no place page (web or phone), no card, no index re-export, no gallery entry. The part's file list did not allow it, and the builder says so. This is not a code bug, but the goal is not met until a wiring part lands. Fix: the orchestrator schedules the wiring part named in the build hand-over's "What is left" (API field via readOutsideRatings, apps/mobile PlaceScreen, web place page, card lists, the three src/index.ts re-exports, gallery). Do not count RS as done before then.
2. [minor] packages/ranking/vitest.config.ts:5 The new tests sit in src/ratings, but each package's default `vitest run` (and so `pnpm test` and turbo) only includes test/**. The ratings tests (20 + 12 + 12) run only with the hand-made configs, so a later change that blends ratings would pass the normal test run. Fix (in the wiring part, which may touch these files): add `src/ratings/**/*.test.{ts,tsx}` to the include in ranking, ui-web and ui-native, or move the tests under test/.
3. [minor] packages/ranking/src/ratings/bySource.ts:317 The card line for a vendor rating reads "★ 4.4 Google (1.2k)", and its spoken text says "on Google" (line 320). Neither says "via third-party data", which docs/product/08 "Clear label" asks for. KIT.md `srcRating` shows the short form, so the two docs disagree. Fix: decide which doc wins (Nilay or design). At least add "via third-party data" to the card's spoken text, or give the card a small "via" marker.
4. [minor] packages/ranking/src/ratings/bySource.ts:171 The Friends row says "2 friends", but the API's `friends.count` is `count(*)` of Takes by people you follow (oracle/p1wire takes.ts getPlaceRatings). One person can post several Takes on a place (`takes_author_target_idx` is not unique), so one friend who posted twice shows as "2 friends". Fix: have the API count distinct authors, or word it "2 Takes from friends".
5. [minor] packages/ranking/src/ratings/read.ts:28 docs/product/06 "Display rules" says each rating shows its count and spread on tap. The API returns `tonightly.spread` and the SQL returns `spread`, but parseOutsideRatings drops it and no row offers a spread. Fix: carry spread through and show it on tap, or record it as a later step in OPEN-ITEMS.
6. [low] packages/ranking/src/ratings/bySource.ts:186 A Takes result with state "rated" but an unreadable rating (out of range, NaN) is shown as "New on Plansy, 9 Takes so far". That calls a well-reviewed place new. Fix: in that case show a dash with the real count, not "New on Plansy".
7. [low] packages/ranking/src/ratings/read.ts:10 readOutsideRatings is tested only against a fake db, never against the real `private.place_vendor_ratings`. The shapes it assumes (as_of date text, numeric rating as a JSON number) are not checked. Fix: add a database test in the wiring part (switch vendor on in a test DB, read one fixture place).
8. [low] packages/ui-web/src/ratings/Ratings.tsx:63 The fixed id `tn-ratings-title` repeats if two blocks are on one page (for example a compare view), which breaks `aria-labelledby`. Fix: use React `useId()`.
9. [low] packages/ui-native/src/ratings/Ratings.tsx:28 The kits open `link.href` with no https check of their own. They trust ranking.safeHref, and `Linking.openURL` is fire-and-forget, so a failure becomes an unhandled rejection. Fix: check https in the kit as well, and add `.catch(() => {})`.
10. [low] .handover/plrate-build.md:35 The hand-over text names the assigned cloud branch, which contains the AI vendor's name (decision 146 asks for no vendor name in branch names). This comes from the cloud branch assignment, not the code. Fix: no code change; rename when merged, as CLAUDE.md already plans.
Tests: pass
Verdict: minors only

## Checks I ran (server, through the heavy-test gate, 2 Dec 2026, on oracle/plrate as it is)
Set-up: `pnpm install --frozen-lockfile` (packages installed; exits 1 on ERR_PNPM_IGNORED_BUILDS for esbuild/sharp, an existing setup issue), then `pnpm --filter @tonightly/geo build` and `pnpm --filter @tonightly/fixtures build` (local dist only, not committed).
- ranking: typecheck exit 0; lint exit 0; `pnpm test` Test Files 8 passed (8), Tests 85 passed (85); ratings config: Test Files 1 passed (1), Tests 20 passed (20); build exit 0
- ui-web: typecheck exit 0; lint exit 0; `pnpm test` Test Files 5 passed (5), Tests 294 passed (294); ratings config: Test Files 1 passed (1), Tests 12 passed (12); build exit 0
- ui-native: typecheck exit 0; lint exit 0; `pnpm test` Test Files 6 passed (6), Tests 348 passed (348); ratings config: Test Files 1 passed (1), Tests 12 passed (12)
- No other package changed, so no wider turbo run. No CI, no GitHub Actions. Not checked in a browser or on a device: nothing is wired yet (finding 1).
