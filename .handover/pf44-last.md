# pf44-last

Status: finished

Model and effort: sonnet, medium (as set by the brief).

## What changed

- Branch made from `origin/oracle/pf44` with `origin/main` (01bb0f4c5) merged in. Two add/add conflicts, on the page
  and on `.handover/pf44-p1.md`: the `oracle/pf44` side taken whole, as the last check advised.
- `.review/pf44-r2.md` is on the branch (it came with `oracle/pf44`).
- Major 1 fixed in `docs/quality/HOURS-AND-RATINGS-2026-12-22.md`: the question is replaced by a short "Decided on
  22 December" note (reader built, source paused, not scheduled, trial stopped at the "limited view", nothing it
  reads shows in the app), and the line in "The short answer" is corrected.
- New test `scripts/test/hours-and-ratings-page.test.mjs`. It failed 3 of 3 on the old page and passes now.
- No app code, no change to the counting script, `STATUS.md` not edited.

## For the orchestrator

- **The readable copy is NOT updated and still asks the old question.** It is a document this session has no tool to
  edit (link at the top of the page). Someone with that tool should replace its question section with the "Decided on
  22 December" section of the page, and correct the matching line in "The short answer".
- **Do not paste the STATUS line in `.handover/pf44-p1.md`.** Use this one:

> PF44 (22 Dec): coverage counted on staging before the first fill: 0 of 9,161 Nairobi places have hours or a
> rating. Google Maps public pages: Nilay said go on 22 Dec; the reader is built, the source is paused and not
> scheduled, and nothing it reads shows in the app.

- **The plan/24 correction suggested in `.handover/pf44-p1.md` is also out of date.** The reader is built now.

## Tests run

`node --test scripts/test/hours-and-ratings-page.test.mjs`

```
# tests 3
# pass 3
# fail 0
# skipped 0
```

`scripts/test/coverage-hours-ratings.test.mjs` was not run: neither the script nor that test changed. No full suite.

## Done when

- Start from `origin/oracle/pf44` and merge current `origin/main`: done.
- Read the last check and copy it into the branch: done.
- Fix only the majors, each with a test that failed first: done for the one major, except the readable copy.
- Documents and the counting script only, no app code: done (plus the one new test).
- Minors listed as left: below.

## Left (from the last check, not fixed)

2. minor: the page does not say that ratings from Google pages would move search order if the source were switched
   on. The misleading "it would show nothing in the app" is gone with the major.
3. minor: the gap tables put hours for places not listed yet beside places listed today.
4. minor: the counting script prints "Counted before the first fill" when hours are loaded but no events.
5. low: `--db` with no value reads staging; an unknown city ends in a TypeError.
6. low: the source pick in the SQL leaves out the `private.own_market_on` filter.
7. low: "At most 2,664 places" is true for today's places only.
8. low: a place with special days only shows nothing about hours (a note for the app).
9. low: the "No rating" cell for search results is empty.

## Known limits

- The note on the page comes from the repository (`services/gmaps`, its migration, `DECISIONS.md`). Staging was not
  queried, no Google page was opened and no figure was re-counted.
- The reader's README says whether the "limited view" notice counts as a wall is the owner's call. The page reports
  the stop and asks nothing about it.
