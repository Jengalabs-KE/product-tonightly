# pvai-fix1: opted-out addresses and the AI spend cap

Status: finished

Model: opus. Effort: medium.

Branch: `claude/pvai-fix1-uxdoev`, as assigned. CLAUDE.md (decision 146) says a branch name must not name the
AI vendor, so rename it when you land it. It holds the pvai build, current `main` and these fixes. The review is
copied to `.review/pvai-r1.md`.

## What changed
1. **Blocker, opted-out addresses.** The opt-out and the page are now put in one standard spelling before they are
   compared. The rules are in a new file, `services/agents/src/live/opt-out.ts`. `isOptedOut` (`ask/runtime.ts`)
   reads the rows and compares them there, so the page reader, the finder's caches and saved answers all use it.
   `TILLY_READER_OPT_OUT` uses it too. A `*` at the start or end of an opt-out now means "everything here".
2. **Minor 9, discovery.** `services/discovery/src/discovery/optout.py` follows the same rules, so the fetcher and
   the check before publishing do too. It also ignores letter case now. `norm_url` is unchanged, because duplicate
   matching uses it.
3. **Major, the spend cap.** The Take helper now says when a call failed after it was sent (`maybeBilled`). The route
   then keeps the estimate in the person's month, the daily breaker and the run's recorded cost. A call that was
   never sent still costs nothing.
4. **Minor 3.** In `ask/paid.ts`, a failed release no longer hides the booking's error or the "busy" answer. It is
   logged, and the estimate stays booked.
5. **Minors 6 and 7.** The agents README and the adapter's comments now say what the code does. A host that refuses
   JSON mode still gets a second request that is not booked: comment only.

No migration.

### Shared files touched
- `services/agents/src/index.ts`: exports `optedOut` and `OptOutRule`.
- `services/agents/README.md`: one paragraph.

## Tests run
Only the changed files and those beside them. The full suite was not run. The API tests used a throwaway local
Postgres 16 (PostGIS, pgvector 0.8.0) with all 132 migrations and stand-ins for the hosted schemas. It is not the
hosted Postgres.

- API: `optout-signs retry-budget settle-error stt-minimum ask.test level1 going-out tilly-picks`
  `Test Files  1 failed | 8 passed (9)` / `Tests  1 failed | 81 passed (82)`
  The failure is `level1`, "with every free host at its limit". It is minor 8: the review saw it fail the same way
  on `main`. I did not run `main` again.
- Agents: `opt-out live review call-cap openai-compat take-helper no-personal-data cost-map`
  `Test Files  10 passed (10)` / `Tests  249 passed (249)`
- Discovery: `test_basics test_store_freshness_takedown test_trends test_review_round1 test_writer
  test_search_trends test_partner test_seedapply`
  `331 passed, 61 skipped, 1600 warnings in 4.67s` (some of the skipped tests need a discovery database)
- Venue crawl, which builds on the discovery opt-out list: `test_gate test_load test_cli`: `72 passed in 2.73s`
- `tsc --noEmit` is clean in `apps/api` and `services/agents`. ESLint is clean on every changed TypeScript file.
- On the old code the new tests fail: 11 of 14 in `optout-signs`, the 5-tries case, the 2 new settle cases,
  2 in the agents files and 20 in `test_basics`.
- These ran before the last merge of `main` (one commit).

## Done when
- Both sides compared in the same standard form: yes.
- Tested through the page reader: yes. Opt-outs are added with the admin console's own database function, then the
  real `PoliteReader` is asked for the page, with a stand-in web. The page is read before the opt-out and refused
  after it, with no request sent. Every row of the review's table is covered in the agents test, the API test or both.
- Discovery's fetcher covered: yes, through `PoliteFetcher`, and again after the list is saved and loaded.
- A call that fails after it was sent keeps its estimate: yes. In the review's case (5 tries, a cap of 2.5 drafts)
  2 requests are sent, the month and the breaker each hold 2 estimates, and tries 3 to 5 never reach the host.
- Minors 3, 6 and 7: done, 7 as a comment.
- Review copied, no migration: yes.

## Known limits
- When two spellings could be one page, both are blocked. This can block a little more than staff meant. A web
  address opt-out with only a query after the site name covers the whole site.
- An opt-out that is not a web address at all matches nothing, and nothing warns staff. The console could refuse it.
- Every check reads the whole opt-out list. That is fine at today's size; cache it if the list grows to many thousands.
- Other jobs keep their own opt-out checks, in SQL or Python (`services/gmaps`, `services/ingest`,
  `services/vendor-import`, the database functions). I did not check them for the same spelling gap.
- Discovery's takedown command (`store.py`) still finds past items by the old spelling. The check before publishing
  uses the new one.

## What is left
- Minor 4: the settle fault in `finder/router.ts`. It needs an owner.
- Minor 5: `ilike` in the nightly opt-out check. It needs a migration.
- Minor 8: the failing `level1` test.
- The other opt-out checks listed under known limits.

## STATUS.md line (for the merge session)
pvai-fix1: opt-outs and pages are compared in one spelling in the Ask's reader and discovery's fetcher; a Take draft
call that fails after it was sent keeps its estimate, so retries stop at the cap. Left: the settle fault in
`finder/router.ts`, `ilike` in the nightly opt-out check, the `level1` test, and the other jobs' own opt-out checks.
