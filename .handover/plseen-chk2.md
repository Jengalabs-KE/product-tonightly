# Hand-over: plseen chk2 (targeted check 2)

Status: finished
Model: opus. Effort: high. (Attempt 2, take-over. Attempt 1 was also opus, high.)

## Attempt 2 take-over
Attempt 1 finished this check, but the kit refused its report file name. Attempt 2 copied its `.review/plseen-c2.md` and this hand-over from its branch (files only, its commits were not merged) and checked them quickly:
- The fix commit 04ea497 changes only `apps/api/src/modules/seen/feed.ts` and `apps/api/src/modules/seen/test/seen.test.ts` (plus the fix hand-over). The report's line references match: feed.ts:90-93 and :101-104 now allow `le.place_id is null` or a live venue; seen.test.ts:240 adds `follow(them, me)`; :259-263 add the venue-less Take `nvt`; :277 checks it stays. The rule matches `b25_03_feeds.sql:276`.
- Attempt 2 did not run the tests again. This container has no installed packages and no Docker, and rebuilding the Supabase stack would break the 15-minute take-over limit. `Tests: pass` is attempt 1's run (19 of 19 Seen database tests, tsc and eslint clean), recorded below with its commands.
- The result is unchanged: Check 2, Fixed 2, Still open 0, Tests pass.

## What I did
I checked only the round 2 fix (commit 04ea497) and its tests, against the two majors in `.review/plseen-r2.md`. Report: `.review/plseen-c2.md`.

Result: Check 2. Fixed 2, still open 0. Tests pass.
- Major 1 (venue-less live events hidden from Seen): fixed. The committed test catches the old bug: it fails with the old feed.ts and passes with the fix.
- Major 2 (the takedown test failed): fixed. It now passes on a real database.
- I ran 6 extra attacks on the changed query (visits on venue-less events, hidden venues, the follow rule, deleted and unshared rows, paging). None worked. The temporary test file was deleted and not committed.
- Round 2 low 5 (merge message names a vendor branch) is not changed. It goes to OPEN-ITEMS with the minors.

## Checks that ran
- Seen database suite (apps/api, `npx vitest run --config src/modules/seen/vitest.config.ts`) on a local Supabase stack in this container: 19 of 19 passed.
- `tsc --noEmit` (apps/api): 0 errors. `eslint src/modules/seen`: clean.
- Not run: the rest of the API, web and mobile suites (time-box rule; only Seen changed). No CI.

## How the database tests were run here
I started dockerd, created `supabase_network_tonightly` by hand, then ran `bash scripts/db-start.sh -x studio,imgproxy,mailpit,edge-runtime,logflare,vector,supavisor,postgres-meta`. Then: `create database tonightly_seen template postgres`. Then I built `@tonightly/huddle-engine` and `@tonightly/geo`, and ran the suite with `TEST_DB_REUSE=1 TEST_DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54422/tonightly_seen`.

## Founder said

(nothing)
