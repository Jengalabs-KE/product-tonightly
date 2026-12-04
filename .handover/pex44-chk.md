# Hand-over: pex44-chk (targeted check 1), attempt 2

Status: finished
Model: opus, effort: high
Branch: claude/pex44-chk-a2-kfgn8p (base 1928c4ef, the tip of oracle/pex44)

## Result

The one major of round 2 (`.review/pex44-r2.md` finding 1) is **fixed**. Report: `.review/pex44-c1.md` (Fixed 1, Still open 0, Tests: pass).
The fix brought in no new blocker or major.

## The fix diff, read in full

```
$ git diff --stat 92ae0b19 1928c4ef
 .handover/pex44-fix2.md                           | 29 ++++++++++++++++
 apps/api/src/modules/ask/catalog.ts               | 12 ++++---
 apps/api/src/modules/ask/test/find-things.test.ts | 40 ++++++++++++++++++++++-
 apps/api/src/modules/ask/test/helpers.ts          | 24 ++++++++++++--
 4 files changed, 97 insertions(+), 8 deletions(-)
```

The passes that `passes()` builds now, by case (read from catalog.ts:494-506):

- No kids, no outdoors: one pass with the category and the words, as before.
- Kids, no words: the family pass (when allowed) and the kid-tag pass, as in the round 1 fix. Nothing changed.
- Outdoors, no words, no kids: the outdoor-tag pass, as before.
- Words plus kids, outdoors or both: the words pass first, then the kid and outdoor passes. Before the fix the words pass was dropped.
- Kids plus outdoors: the outdoor-tag pass is now added as well.

`seen` is filled before the hard-limit check, so a place or event that two passes find is checked and counted once. `hasWords` depends only on the place, so the order of the passes cannot change the result.

## Tests

Set-up: there was no running Docker daemon, so I started `dockerd` in this container. Then `pnpm install --frozen-lockfile --config.strict-dep-builds=false`, the build of huddle-engine and geo, and `pnpm exec supabase db start`, which starts the database container only and applies every migration. On a database-only stack, `scripts/test-db.sh` stops at "Copying the managed schemas failed" (`schema "private" does not exist`, from the auth dump). So I built `tonightly_b28` with the script's own CI path, `TEST_DB_FROM_TEMPLATE=1`, which copies the migrated `postgres` database. I then ran with `TEST_DB_REUSE=1`. I changed no script.

- All four Ask files, fresh database, from `apps/api`: `npx vitest run --config src/modules/ask/vitest.config.ts` (run at 09:08 UTC, 12:08 Nairobi):
  `Test Files  4 passed (4)`, `Tests  65 passed (65)`.
  All 17 find-things tests pass. They include "with kids: 3 family places among 45 others come back, and the same for outdoors", "a no-alcohol Ask over 12 bars and 3 restaurants gives the 3 restaurants, and counts the bars" (hard_limit 12), "an under-18 person at drinks venues does not use up the cards", "sold-out and postponed events do not use up the cards", and the three new word tests.
- A scratch probe: a vitest file that uses the repo's helpers, run on a fresh database. I deleted it afterwards and committed none of it. Count lines, on the fixed code:
  - `PROBE A: prb_choma alone 3 of 3; with kids 3 of 3, cards 3` (the reviewer's case 1, among 45 kid-friendly food places)
  - `PROBE B: food,prb_nyama alone 3 of 3; outdoors 3 of 3, cards 3` (the reviewer's case 2, with the `food` category, among 45 garden food places)
  - `PROBE C: word+kids+outdoors 3 of 3, cards 3` (food, a word, kids and outdoors, among 45 places that are both kid-friendly and garden. There are also 2 word-plus-kids places that are not outdoors, and both are dropped.)
  - `PROBE D: kids no-alcohol cards 3, hard_limit 12` and `PROBE D2: kids+outdoor no-alcohol cards 3, hard_limit 12` (3 food and 12 drinks places, all with the word and kids, and also garden in D2. Two to four passes find every bar, and each is still counted once.)
  - `PROBE E: event word alone 3 of 3; with kids 3 of 3, cards 3` (events: a word plus kids among 45 other kid events. This covers the event case the fix did not add.)
  - Every probe also checked that the reply had no duplicate card ids. None had.
- The same probe on the old `catalog.ts` (92ae0b19), on a fresh database, put back afterwards: A 0 of 3, B 0 of 3, C 0 of 3, D 0 cards, E 2 of 3. So the probe catches the bug, and the fix is what makes it pass.
- Not run, as briefed: the full suite, lint, typecheck and CI. The night-time event dates (round 2 minor 2) were not run between 00:00 and 05:00 Nairobi. The fix's unit test "the Explore day for a 00:47 Nairobi clock is still the day before" covers that date rule, and it passes.

## Notes (not counted: not new blockers or majors)

- More passes make round 2 minor 3 bigger. `hard_limit` is counted before the area, hours, kids and outdoor checks. With kids and outdoors set, the outdoor pass can bring up to 40 places that are not kid-friendly. With a no-alcohol limit, the bars among them are counted as "left out for your needs", although the kid check would drop them anyway. This is the same flaw as minor 3, only larger. It is not a wrong card.
- `hasWords` matches a substring. In my first probe the asked word "prb_both" matched the crowd's tag "prb-bothcrowd", so crowd places counted as matches. The fix's own test "a word with kids and outdoors together" uses `pex44-both` and `pex44-bothcrowd`, and its crowd has kids but no outdoor tag. The test passes only because the outdoor check drops the crowd; it does not test the outdoor search. My probe C, with a crowd that is kid-friendly and outdoor and has a tag that is not a substring match, covers that case. The substring match is older than this fix.
- Each pass still stops at 40 results. A word with more than 40 hits loses kid-friendly or outdoor matches beyond the top 40 of the words pass, unless the kid or outdoor pass happens to find them. This is older than both fixes, and the brief's measured cases do not reach it.
- A request now makes up to 4 searches for places and 4 for events. That is fine at this size.
- `scripts/test-db.sh` fails on a database-only Supabase stack (see Tests). On jenga-cloud the full stack is used, so this likely matters only for cloud sessions.
- Findings 3 and 4 of round 2 (minors) are still open, as the fix's brief said.
- The Docker database container (`supabase_db_tonightly`) and `dockerd` that I started live only in this container, which will be reclaimed.

## Founder said

(nothing)
