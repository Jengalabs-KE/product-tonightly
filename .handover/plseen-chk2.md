# Hand-over: plseen chk2 (targeted check 2)

Status: finished
Model: opus. Effort: high.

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
