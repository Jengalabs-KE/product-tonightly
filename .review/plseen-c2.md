# plseen targeted check 2 (after review round 2)

Check: 2
Fixed: 2
Still open: 0
Tests: pass

Scope: only the round 2 fix, commit 04ea497 (`apps/api/src/modules/seen/feed.ts`, `apps/api/src/modules/seen/test/seen.test.ts`), against the two majors in `.review/plseen-r2.md` and `.handover/plseen-fix2.md`.

## Each round 2 major

1. Major 1 (Takes and visits on a live event with no venue were hidden): **fixed.** Both event branches in feed.ts:90-93 and :101-104 now show an event when it is live and either has no venue (`place_id is null`) or its venue is live. This matches the rule used elsewhere (b25_03_feeds.sql:276). The parentheses close correctly. Test: the takedown test now has a Take `nvt` on a venue-less live event and checks it shows before and after the takedowns (seen.test.ts:259-263, :277). **The test catches the bug:** with the old feed.ts (04ea497^) put back, it fails at seen.test.ts:264. With the fix, it passes.
2. Major 2 (the takedown test failed, so the visit half was unproven): **fixed.** `follow(them, me)` was added (seen.test.ts:240), so the shared visit `hv` shows before the takedown and drops after its place is hidden. The test now passes on a real database.

Round 2 minor 3 (missing cases) and low 4 (`goneTake` name) are fixed in the same test: `vgt` (live event, venue removed, drops) and `otherTake`. Low 5 (merge message names a vendor branch) was not changed. It is an old commit and history is not rewritten. It goes to OPEN-ITEMS with the round's other minors.

## What the fix might have broken (6 extra attacks, temporary file, deleted, not committed)

All behaved correctly:
- A visit on a venue-less live event shows, with an event target and the event title (hydration uses left joins, feed.ts:131-133).
- A visit on a live event whose venue is hidden drops out, and returns when the venue is live again.
- A removed or hidden venue-less event drops out of both Takes and visits.
- Venue-less events do not get round the follow rule: a stranger's Take and visit, and a one-way follow's visit, stay out.
- An unshared visit and a deleted Take on a venue-less event stay out.
- 25 Takes on events at a removed venue, then one live Take: one page, `nextPage` null.

(Note: a "removed" place cannot be set live again. The B21 trigger `private.admin_keep_removed` keeps removed rows removed, so that restore case was tested with "hidden".)

## Checks that ran (this container, real database)

- Seen database suite, from apps/api: `npx vitest run --config src/modules/seen/vitest.config.ts` on a local Supabase stack (all migrations applied, database `tonightly_seen` copied from the migrated `postgres`, `TEST_DB_REUSE=1`): **2 files, 19 tests, 19 passed.**
- Mutation run with feed.ts before the fix: 18 passed, 1 failed (the takedown test, seen.test.ts:264). That is the expected result.
- `tsc --noEmit` in apps/api: exit 0, no errors (after building @tonightly/huddle-engine and @tonightly/geo).
- `eslint src/modules/seen`: exit 0, clean.
- Not run: the rest of the API suite, web and mobile tests. The fix touched only the Seen module (time-box rule). No CI was run (CLAUDE.md rule 11).

## Notes (not findings)

- The fixer could not run the database suite, and its hand-over says so. This check ran it, and it passes.
- Running `apps/api/scripts/test-db.sh` on a fresh stack still fails, as round 2 said ("schema private does not exist" in the realtime policy dump). The workaround is to copy `postgres` as a template. It is already noted as an open item from round 2.
