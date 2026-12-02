# plseen rev2: hand-over

Status: finished
Model: opus, effort: high

## What I did
Reviewed round 2 of `oracle/plseen`: only the fix diff since round 1 (8cac5a1..670b465: feed.ts and seen.test.ts), against the round 1 report (.review/plseen-r1.md) and .handover/plseen-fix1.md. Report: `.review/plseen-r2.md`.

Result: fix needed. 0 blockers, 2 majors, 1 minor, 2 low.
- Round 1 major (takedowns shown in Seen): the code fix works for removed or hidden places and removed events (checked here on a real database), but:
  - major 1: it also hides Takes and visits on live events that have no venue row (`events.place_id` null). These showed before the fix. Proven with a test run against the code before and after.
  - major 2: the fix's own test fails (18 of 19 Seen tests pass). The visit in it never shows because the follow is one way. The fixer never ran it.
- Round 1 minors 2-13 were not touched by the fix and stay open as round 1 lists them.

This is round 2 of a normal build (cap 2 rounds). No blocker, so Nilay need not be told by that rule. Per decision 144 the two majors are fixed next and get one targeted check (`.review/plseen-c1.md`).

## Checks that ran
- Seen DB suite, `vitest run --config src/modules/seen/vitest.config.ts` (apps/api) on a local Supabase stack in this container: 19 tests, 18 passed, 1 failed (`Seen feed: takedowns`, seen.test.ts:254).
- My own attack tests (temporary file, not committed), 6 attacks: venue-less event Take (worked: dropped by the fix, shown before it), live event at a removed venue (drops, correct), candidate place then restored (drops, then returns, correct), 25 removed Takes before one live one (one page, no empty page, nextPage null, correct), one-way vs mutual follow for a visit (one-way: not shown; mutual: shown, then hidden after the place is hidden, correct), removed place Take (drops, correct).
- `tsc --noEmit` in apps/api: 0 errors (after building @tonightly/huddle-engine and @tonightly/geo). `eslint src/modules/seen`: clean.
- Not run: the rest of the API suite, web and mobile tests (the fix touched only the API Seen module). No CI (CLAUDE.md rule 11).

## How the tests were run here (for the next session)
- Started dockerd, made the `supabase_network_tonightly` network by hand (scripts/db-start.sh failed to recreate it on a fresh daemon), then `bash scripts/db-start.sh -x studio,imgproxy,mailpit,edge-runtime,logflare,vector,supavisor,postgres-meta`.
- `apps/api/scripts/test-db.sh` fails on a fresh stack: the dump of the managed schemas includes the realtime policy `plan_topic_members_listen` that calls `private.plan_topic_member`, and `private` does not exist yet in the new database ("schema private does not exist"). Worked round by copying the migrated `postgres` database as a template (`create database tonightly_seen template postgres`) and running with `TEST_DB_REUSE=1`. Not part of this diff; worth an open item.
- This container sets `TEST_DATABASE_URL` to another project's database; override it to `postgresql://postgres:postgres@127.0.0.1:54422/tonightly_seen`.

## Founder said

(nothing)
