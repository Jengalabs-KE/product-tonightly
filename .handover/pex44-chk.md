# Hand-over: pex44-chk (targeted check 1)

Status: finished
Model and effort: Opus 5.5, effort high
Branch: claude/pex44-chk-a1-ldvh1f
Report: `.review/pex44-c1.md`. Check 1: round 2's one major is **fixed**, 0 still open, `Tests: pass`.

## What I checked

The fix diff, read in full (`git diff 92ae0b19 1928c4ef`, commit 88525a64):

```
 .handover/pex44-fix2.md                           | 29 ++++++++++++++++
 apps/api/src/modules/ask/catalog.ts               | 12 ++++---
 apps/api/src/modules/ask/test/find-things.test.ts | 40 ++++++++++++++++++++++-
 apps/api/src/modules/ask/test/helpers.ts          | 24 ++++++++++++--
 4 files changed, 97 insertions(+), 8 deletions(-)
```

By reading `passes()` (catalog.ts:494-506), case by case:
- Word only, or nothing asked: one pass on the words, as before.
- Word plus kids: the word pass, then the family pass (only when there is no top category or it is `family`), then the kid-tag pass. The kid check at line 533 then keeps only the kid-friendly ones.
- Word plus outdoors: the word pass, then the outdoor-tag pass.
- Word plus kids plus outdoors: the word pass plus all three extra passes.
- No word plus kids, or no word plus outdoors: the same passes as before the fix. No word plus kids plus outdoors: the same as before, plus one more outdoor pass (it only adds places).
- Places and events each keep one `seen` set across all passes, so a place or event found by two passes is checked once. That means no duplicate card and no double `hard_limit` count.

## Tests run

The machine had no Docker. So, like fix2, I used a local PostgreSQL 16 on port 54422: PostGIS 3.4 from Ubuntu, pgvector 0.8.7 unpacked from the apt.postgresql.org .deb (Ubuntu's 0.6 has no `sparsevec`), and stand-ins for the Supabase roles and the auth, realtime and vault schemas. All 48 migrations applied. I ran with `TEST_DB_REUSE=1` and `TEST_DATABASE_URL`. First: `pnpm install --frozen-lockfile --config.strict-dep-builds=false` and `pnpm --filter @tonightly/huddle-engine --filter @tonightly/geo run build`.

- From `apps/api`, on a freshly built database: `timeout 900 npx vitest run --config src/modules/ask/vitest.config.ts` (the four Ask files):
  `Test Files  4 passed (4)`, `Tests  65 passed (65)`. This includes find-things.test.ts in full: the earlier cases (kids and outdoors with 3 family places among 45 others; no-alcohol over 12 bars with `hard_limit` 12; under-18 at drinks venues; sold-out and postponed events) and the three new word cases.
- The run started at 01:41 UTC, which is 04:41 in Nairobi. That is inside the 00:00-05:00 window where round 2's minor 2 broke two event tests. Both passed, so the `seedEvent` change works at night as well as in the day.
- My scratch probe (a vitest file using the repo's helpers, deleted and not committed), on a freshly built database. The count lines:
  ```
  PROBE A: alone 3 of 3, kids 3 of 3, cards 3          (round 2 case 1: prb_choma with kids, 45 other kid-friendly food places)
  PROBE B: without 3 of 3, outdoors 3 of 3, cards 3    (round 2 case 2: "food, prb_nyama" outdoors, 45 other garden food places)
  PROBE C: 3 of 3, cards 3                             (word + kids + outdoors, 45 others that are both kid-friendly and garden)
  PROBE D: cards 2, unique 2, hard_limit 4             (no-alcohol + word + kids: 2 food, 4 bars that both the word pass and the kid pass find)
  PROBE E: alone 3 of 3, kids 3 of 3, cards 3, unique 3  (events: word + kids, 45 other kid events, category "events")
  PROBE F: outdoors 3 of 3, cards 3                    (events: word + outdoors, 45 other garden events)
  Tests  6 passed (6)
  ```
  So the event version of the case, which fix2 did not add, also holds. In D, 4 bars found by two passes count as 4, not 8, and no card appears twice.
- My first two full runs were not clean, for reasons in my own set-up, not the code. Run 1: my auth stand-in lacked `auth.users.instance_id`, so `signIn` failed (28 failures). Run 2: the database still held run 1's places, so the tests got extra cards (12 failures). Rebuilding from zero fixed both. The 65 of 65 above is on a clean database. Also, the first version of probes E and F named the crowd `prb-kevcrowd`, which contains the asked word "prb kev" as text, so the word check rightly let the crowd through. I renamed it and re-ran.
- Not run, as briefed: the full suite, lint, typecheck, CI.

## Notes (not counted: none is new from the fix or a blocker or major)

- Still open from before the fix: with kids and outdoors and no word, a place that is not in category `family` but carries both a kid tag and an outdoor tag is found only if it is in the top 40 kid-tagged places or the top 40 outdoor-tagged places. fix2 did not cause this; its extra outdoor pass makes it a little better.
- Round 2 minor 3 (`hard_limit` counted before the other checks and over all search results) is still open, as briefed. The extra passes mean more places reach that count, so "Left out N places" can be larger for word plus kids or outdoors. This is the same minor, not a new finding.
- Round 2 minor 4 (hyphenated "kesho-kutwa") was left alone, as briefed.
- Nilay should still run the Ask tests once on jenga-cloud with Docker. Both fix2 and this check used a local Postgres with stand-ins.

## Founder said

(nothing)
