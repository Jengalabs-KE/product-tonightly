Status: finished
Model and effort I ran as: claude-sonnet-5-5, medium
What I did: removed the "hide every live place" statement. Each "Let Tilly pick" world now has its own made-up area,
five places, a better decoy in a second area, and a tag only the organiser likes (with their consent), so the six
places reach the search's first page. No restore is needed: no other row is changed.
Files changed: apps/api/test/contract/plans-lifecycle.test.ts, .handover/pltord-fix2.md
Wiring files touched: none

## Tests run and result
On my own database `pltord2_api` (dropped afterwards), all through the heavy gate, on the final code (54f04597).
- Whole suite run 1, database rebuilt first (10:25 Nairobi): `Test Files  48 passed (48)`; `Tests  513 passed | 15 expected fail (528)`
- Whole suite run 2, `TEST_DB_REUSE=1` (10:30 Nairobi): `Test Files  48 passed (48)`; `Tests  513 passed | 15 expected fail (528)`
- `npx vitest run test/contract/plans-lifecycle.test.ts` (reused database): `Test Files  1 passed (1)`; `Tests  22 passed (22)`
- `pnpm turbo run typecheck lint --filter=@tonightly/api`: `Tasks:    4 successful, 4 total`

Decoy check on the final code (area condition removed from `tilly-pick.ts`, then restored, never committed):
```
× "Let Tilly pick" shows one place, stores nothing, and one tap makes a locked shape D plan
× limit-breaking pick: a place that breaks anyone's limit is never offered, and is refused at the tap
× nothing to pick: a plain message and no plan
AssertionError: expected [ …(5) ] to include '0371c6f2-798d-4291-b750-4bb8d9453ce2'
  > expect(w.places).toContain(p.place.id);
Test Files  1 failed (1)
     Tests  3 failed | 19 passed (22)
```

Failure on the way (fixed): my first version (bc165b81) passed one whole run (513 passed) and then failed the next on
the reused database: `plans-lifecycle.test.ts` "forged pick: a place Tilly did not propose cannot be recorded as
concierge_pick", `expected a proposal, got nothing`. Cause: without a `personalisation` consent row the database sets
`taste_profiles.personalisation` to false, so the tag counted for nothing and earlier passes were luck. 54f04597 adds
the consent row. A query on the twice-used database then showed all 6 own places in the first page of 20 for all 10
worlds of the last two runs (the first-page tag score applied).

## Self-check against the brief
- No other file's rows changed: the hide is gone; the tests only insert their own rows and update their own ids. The
  describe block's `afterAll` asserts that every place live before it is still live (passed in the runs above).
- A failing test leaves them unchanged: there is no statement on other rows, so nothing needs restoring.
- A pick outside the area fails the first test: decoy check above.
- All "Let Tilly pick" tests pass with other files' places present: both whole runs.
- No assertion removed or loosened, no test skipped; no product code in the diff: `git diff --stat` shows only the
  test file and this hand-over.
- Both whole-run counts pasted; this file says finished and is committed.

## Known limits
- Once plplace lands, the search itself will filter by area, so removing only the area condition in `tilly-pick.ts`
  will probably no longer fail these tests (not tried). The decoy then guards the two filters together.
- The first page depends on the search ranking a liked tag above other places. A large change to the search weights
  could crowd the five out again; the tests would then fail, not pass falsely.
- Each run leaves its own made-up areas (tiny shape, away from the places the tests I read seed), places, tags and
  consent rows in the test database, as other tests leave their places.
- `pickWorld`'s argument ("Kilimani", "Lavington", ...) is now only a label in the tag. plplace's change of the first
  test to "Karen" still works; its reason for the move no longer applies.

What is left or risky: the review's minor (drain batch size) and the approvals-standing clock fault, both out of scope.
Note: I ran `pnpm install --frozen-lockfile` here (it ends with the expected ignored-builds message).

## Founder said
nothing
