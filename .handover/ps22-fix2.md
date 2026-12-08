Status: finished
Model and effort I ran as: sonnet, medium
What I did: Bounded the Plan kind (rsvp, pitch, pick) in the recent level of the lift: recent = rest + min(plan, max(rest*share/(1-share), own normal Plan part)). TypeScript only.
Updated the comments and doc 21 to say so. Fixed "normal 15" to 16 in the test comment (finding 2).
Files changed: packages/ranking/src/trending.ts, packages/ranking/test/trending.test.ts, docs/product/21-trending-and-good-for.md, .handover/ps22-fix2.md
Wiring files touched: none
Tests run and result:
- Red run before the fix (3 of the 4 new tests fail; the flat one passes on the old code, as it should):
  - "one Plan of 8 + 1 save stays Reliable...": expected 2.444 to be close to 0.5555
  - "one Plan cannot top New and rising": expected 8.8 to be close to 2
  - "a Plan rise beyond the item's own usual Plan level...": expected 1.916 to be close to 1.355
  - `Tests  3 failed | 70 passed (73)`
- After the fix: vitest trending.test.ts + trendingJob.test.ts: `Test Files  2 passed (2)`, `Tests  81 passed (81)`
- `pnpm --filter @tonightly/ranking run typecheck`: pass (tsc --noEmit, no output)
- `pnpm --filter @tonightly/ranking run lint`: pass (eslint ., no output)
Finding table:
- Finding 1 (major, one Plan carries the lift): Plan part bounded in `riseLevels`; tests "one Plan of 8 + 1 save stays Reliable...", "one Plan cannot top New and rising", flat Plan case, bounded-rise case.
- Finding 2 (comment "normal 15" should be 16): fixed in trending.test.ts.
Self-check against the brief:
- Quiet place lift 10/18, in reliable, ranks below the doubled place (109/57): test asserts all three.
- New place with the Plan + 1 save: lift 2.0 (was 8.8), ranks below the busy new place (lift 10): test asserts.
- Flat case with Plan signals in history (4 saves + 100 RSVPs, same week): lift 1.000000, reliable: test asserts. The own-normal term is what keeps it at 1 (without it the Plan part would be cut to 3).
- Round 1 rise cases (dominant doubled, single-kind history, flat stays flat), floors, share-cap, no-baseline cases: all existing tests pass unchanged, no assertion edited.
- Floors, `heat`, `capSignalShare`, no-baseline score, row rules: not changed in code.
- Doc and comments: new lines quoted below.
  - doc 21 Lift, Recent: "with one bound: the **Plan part** (RSVPs, pitches and picks together) counts only up to `rest × 0.6 / 0.4` ... or the item's own usual Plan part ... whichever is more. So recent = rest + min(Plan part, that bound). One Plan cannot carry an item..."
  - doc 21: "in the lift only the Plan part is bounded, as above." Line 82 ("One Plan alone can never put an item on the list") is unchanged and still true.
  - code, riseLevels: "recent: ... with the Plan part (rsvp, pitch, pick) bounded: rest + min(plan, max(rest * share / (1 - share), own normal Plan part))"
  - code, maxSignalShare and weightedLevel comments updated the same way.
- No file outside the list: see `git diff --stat af4f48a..HEAD`; only the four files above.
Known limits:
- An item whose own history has a big Plan part keeps that Plan level in the lift (by design, so its usual level stays visible). A new Plan surge on top of a big usual Plan level is bounded to that usual level plus the share bound.
- The bound uses `maxSignalShare` from options; a share of 1 or more means no bound on the Plan part.
- Pgtap and database tests were not run (no SQL change; owed to the server gate).
What is left or risky: nothing

## Founder said
nothing
