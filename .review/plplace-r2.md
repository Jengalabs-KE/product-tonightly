# Review: plplace, round 2

Round: 2
Findings: 1
Blockers: 0
Majors: 1
1. [major] apps/api/src/modules/plans/tilly-pick.ts:135 (also apps/api/src/modules/ask/suggest.ts:26 and :46) With `openAt` gone, the search no longer looks at the time at all: it returns the 30 best places by quality, taste and distance (browse score in `ranking.search`, supabase/migrations/20261201120100_b25_02_search.sql:677), and only then does the engine drop the ones closed for any part of the window. When the 30 best are closed, both callers answer "nothing" although open places exist further down. Shown on a local database (temporary test, not committed): an area with 31 closed places near the centre and one open place 20 km out, "Let Tilly pick" said `nothing`; the same with 3 open places, Tilly picks widened (0 of 31 not closed) and still got 50 candidates, 0 eligible, none of the 3 open ones, so the Plan would get "Nothing new fits everyone". This is normal use, not a forged case: bulk-filled places mostly carry hours, the ranking gives no weight to being open, and the engine needs the whole window (`checkPlace`, packages/huddle-engine/src/filters.ts:113). For a late window (drinks after 22:00, a night out past midnight) or an early one (brunch at 09:00), most of an area's best-ranked places are closed; "Let Tilly pick" with no area has the same limit across the city. The goal says the search must respect the opening time. Suggested fix, no migration needed: in both callers run the search twice, once with `openAt: window.start` (known-open places, however far down they rank) and once without (keeps unknown hours), and merge the ids before the engine scores them (the `openAt` rows first; in suggest.ts count the widening on the merged list). Or add a search option that keeps unknown-hours places and drops known-closed ones (needs a migration). Test for both callers: an area with 31 closed places ranked first and one open place ranked lower; the open place is offered.
Tests: pass
Verdict: fix needed

## Round 1's majors

1. **Unknown hours dropped by `openAt`: fixed, with tests.** Neither `tilly-pick.ts` nor `suggest.ts` passes `openAt` any more; nothing else in `apps/api/src` or `services/agents/src` relies on the SQL `openAt` filter (only `places/discovery.ts` passes `openNow`, for its own route, unchanged). Tests in `apps/api/src/modules/ask/test/tilly-unknown-hours.test.ts`: "offers a place with unknown hours in the chosen area, flagged" (Let Tilly pick; the confirmed pitch carries "opening hours not confirmed") and "offers a place with unknown hours in the Plan's area, flagged, and never a closed one" (Tilly picks). Both fail on the code before fix2 (checked, see below). But removing `openAt` brought finding 1 above.
2. **Wider-search candidates had no area, price or category: fixed, with a test.** `display` is now built from `rows`, which holds the area rows first and then only wider rows whose id is not already there, so the area row wins on a clash. Test: "carry their area, price and category when the Plan's area has only 2 places", which compares every candidate with its own database record; it fails before fix2. No separate clash test, and none is needed: both searches build `display` with the same `ranking.place_display`, so the two rows for one place cannot differ.

Round 1's attacks re-run here: a no-hours place in a fresh area is offered and flagged (new tests above, pass); a known-closed place is never offered by Let Tilly pick (new test, pass); the wider picks carry area and price (new test, pass).

## Answers to "Look for"

### 1. Does the fix do what the two majors ask, and nothing extra?
Yes, both majors are addressed as round 1 suggested (its first option: no `openAt` from these two callers). The one change beyond the brief is right and needed: without `openAt`, closed places in the area counted towards "fewer than 5", so an area of 5 closed places never widened and answered "nothing fits". The count now leaves out places the engine fails on hours (`suggest.ts:45`); test "still widens the search when the Plan's area holds only closed places" (fails without that change, per the builder; it passes on the old code only because the old SQL dropped the closed places). The cost is a second scoring pass when it widens, which is fine.

### 2. Bugs the fix brought
- A place known to be closed at the window cannot be picked by either caller. The engine checks the whole window, not only its start (`openFor` needs one opening range that covers the window), so a place open for only part of it fails ("closed for part of the time"), stricter than the old SQL check (start plus 60 minutes). Over midnight works: `openingAround` (apps/api/src/modules/plans/engine.ts:303) builds ranges from the day before to the day after and runs a range that ends before it starts past midnight. Checked with temporary tests: a place open 20:00-23:30 is not offered for a 19:30-22:00 window; for 22:00-01:00 a place open 18:00-02:00 is offered and one open 18:00-00:30 is not. `choosePicks` skips every candidate that is not eligible, and `savePicks` and `addConciergePitch` check the place again.
- The 30-row limit: finding 1 (major).
- Widening count: right for its purpose. It counts places not failing on hours; places failing another limit still count, but the search with `planId` already drops places that break members' diet, allergy, age, price or group-size limits (`ranking.place_breaks`), so this rarely matters.
- Wider picks keep members' hard limits (the wider search passes `planId`; the engine checks every member who is in) and the chosen kind (`kinds: ["place"]`). Neither search passes a category, before or after fix2.
- "Let Tilly pick" stays inside the chosen area: the search has `areaIds`, and the `live` query (`tilly-pick.ts:154`) holds the area again. Temporary test: an area with only a closed place, next to an area with an open one, gives `nothing`.

### 3. Tests
- Each new test controls its own data: it makes fresh areas with random slugs, so left-over places from other files (Kilimani, Karen) are never in them. "still widens..." accepts any eligible place outside the area, which can be another file's left-over, but it fails either way if the search does not widen (the area holds only closed places).
- Would they fail without the fix? Checked: with `suggest.ts` and `tilly-pick.ts` from e2bc7be0, the new file gives `Tests  3 failed | 2 passed (5)` (the two passes are the closed-place guard and the widening test, both true on the old code because its SQL dropped closed places), the same as the builder's count.
- The builder's shared-database failures are left-over rows, not fix2. On the database the ask tests had just used, `plans-lifecycle` gave `1 failed | 21 passed (22)`: the "Let Tilly pick" test in Karen got one of 24 Karen places left by the ask suite (all open 10:00-02:00, so they pass the old `openAt` filter too). The same run with the pre-fix2 `suggest.ts` and `tilly-pick.ts` on the same database fails the same test. Scenarios on that database passed here (`27 passed | 15 expected fail (42)`). The builder's counts (3 and 2) came from a database with more left-overs; the cause is the same. This is a test-isolation gap in `plans-lifecycle` (it uses the real Karen area), out of this round's scope.

### 4. Rules
No secrets, client data, personal data or hard-coded paths in the diff (made-up place names only). No AI vendor name in the code or in fix2's commit messages; commits are by `jenga-cloud`. `main` is untouched. No workflow change.

## Tests run (this session, branch as it is: oracle/plplace at 606f15a3)
From `apps/api`, each on a freshly built database (`TEST_DB_FROM_TEMPLATE=1`, own `TEST_DB_NAME` and `TEST_DATABASE_URL`), each under `timeout 900`, about 75 seconds in all:
- `npx vitest run --config src/modules/ask/vitest.config.ts`: `Test Files  5 passed (5)`, `Tests  57 passed (57)`
- `npx vitest run test/contract/plans-lifecycle.test.ts`: `Test Files  1 passed (1)`, `Tests  22 passed (22)`
- `npx vitest run test/scenarios`: `Test Files  7 passed (7)`, `Tests  27 passed | 15 expected fail (42)`
No GitHub Actions; never the full suite.
