# Review: plplace, round 1 (draft, tests not run yet)

Round: 1
Findings: 6
Blockers: 0
Majors: 1
1. [major] apps/api/src/modules/plans/tilly-pick.ts:137 (also apps/api/src/modules/ask/suggest.ts:31 and :37) Now that `openAt` reaches the SQL, every place with unknown opening hours is dropped before the group check (`ranking.open_from` returns null for `week_open` null, and the `where` treats null as false). The engine's own rule (packages/huddle-engine/src/filters.ts:112) is that unknown hours are a flagged unknown ("opening hours not confirmed"), not a failure, and the ranking README (assumption 2) says open data has no hours yet, so a strict rule empties results. With bulk-filled Nairobi places, "Let Tilly pick" and Tilly picks will often answer "Nothing fits everyone" while places exist in the area. Suggested fix: do not pass `openAt` to the search from these two callers (the engine already checks hours against the window and flags unknowns), or give the search a mode that keeps unknown-hours places and flags them as Right Now does; add a test with a no-hours place in the chosen area that is still offered.
2. [minor] apps/api/src/modules/ask/suggest.ts:46 The `display` map is built from `res.results` only, so picks that come from the wider search (fewer than 5 places in the area) have no area, price or category on their card. The area filter now works, so this branch really runs. Suggested fix: build `display` from both result lists (area result wins on a clash).
3. [minor] apps/api/src/modules/ask/suggest.ts:153 `planForPicks` lets in any approved member, including one whose state is `out`. The search now gets `planId`, and the ranking SQL refuses an `out` member with 42501, which `fromPostgres` does not map, so the route answers 500 "Something went wrong" (before the fix it ran). Same for a member who leaves between the check and the search. Suggested fix: require `state <> 'out'` in `planForPicks` (404 as now), and map P0002/42501 from the search to 404 as `places/discovery.ts` `fromRanking` does.
4. [minor] .handover/plplace-fix1.md:12 The scenario count does not add up with the branch: `apps/api/test/scenarios` on `oracle/plplace` has 7 files with 37 tests (23 `it`, 14 `it.fails`), but the hand-over reports `27 passed | 15 expected fail (42)`. The ask count (4 files, 52 = 33+4+3+12) and the plans-lifecycle count (22) do add up. Suggested fix: rerun the scenarios on the branch as it is and paste the real line.
5. [minor] apps/api/src/modules/ask/test/catalog-search.test.ts:76 The goal names city, filters and limit too, but only area, kinds and openAt have a test that fails without the fix; "keeps to the limit" passed before (the client slices to `limit`), and `planId` (members' hard limits through the search), city, categories and tags have no test. No test covers the behaviour change in finding 1 (a no-hours place with `openAt`). Suggested fix: add a `planId` test (a member's allergy drops a place), a city test, and make the limit test ask for more rows than the client would keep.
6. [low] apps/api/src/modules/ask/test/catalog-search.test.ts:10 `WORD` keeps only the a-f letters of a UUID and cuts to 8; about one run in twelve gets fewer than 8 letters, and in theory it can be just `zqx`. Still unlikely to clash, but a fixed-length word (map each hex digit to a letter) removes the doubt.
Tests: not run yet
Verdict: fix needed

## Round 1 earned? (decision 144 (6))

- Definition of done with a test per edge case: yes. The fix brief's "Done when" lists area, `kinds` and `openAt`, each with a test in `catalog-search.test.ts`.
- Tests and lint run, output pasted: yes, with counts (but see finding 4 for the scenario count). The set asked for (ask tests, scenarios, plans-lifecycle, typecheck, lint) covers all three callers: Tilly pick (plans-lifecycle "Let Tilly pick" block), Tilly picks / `suggest.ts` (ask.test.ts "Tilly picks for a Plan") and the ask finder `search`/`searchEvents` (ask and level1 tests). No caller's tests were missed. The places `/search` route uses `rankingFor`, which was already on `rankingDb`, and is unchanged.
- Self-check with known limits: yes.

Round 1 was earned.

(Full answers to every "Look for" point follow in the final version.)
