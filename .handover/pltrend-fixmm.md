Status: finished

Model: Sonnet 5.5 (claude-sonnet-5-5), effort medium.

## What I did
Merged main `85061070` into the Trending branch (merge commit f81e9903, on `oracle/pltrend-fixmm-a1`). Not pushed.

## Conflicts and how each was resolved
- `apps/mobile/src/features/tonight/TonightScreen.tsx` (imports only): kept the branch's `TrendingNow` import and main's `FollowCrew`, `RowEmpty` and `nav` imports. The screen body merged by itself and has both.
- `handlers.ts`, contracts `index.ts` and `routes.ts`, `ExploreScreen.tsx`, `hubFake.ts`, `screens.test.tsx`: merged by git with no conflict. `rights.test.ts` too.
- Migration versions (git did not report it): two files had `20261204130000`. Renamed the branch's file to `20261204130001_pltrend_01_trending_now.sql`. SQL unchanged. The server's test scripts apply by file name, but the Supabase CLI records the version number, which must be unique. I did not run the CLI to prove the clash. Updated the old name in the pltrend_03 comment, `.handover/pltrend-build.md` and `.review/pltrend-r1.md`.

## Tests
- Typecheck (ranking, contracts, api, admin, mobile, web and what they depend on): `Tasks: 12 successful, 12 total`.
- ranking unit: 9 files, 112 passed. contracts: 2 files, 11 passed.
- admin unit: 3 files, 37 passed. admin database (rights, trending): 2 files, 42 passed.
- web: 27 files, 394 passed.
- api (contract/trending and test/worker): 3 files, 27 passed.
- `run-sql-tests.sh`: `total 213 checks, 0 failed`.
- ranking `test:db`: 6 files, 48 passed.
- mobile, all but `src/features/party`: 39 files, 617 passed (includes the explore and Trending tests).
- mobile party screens: **3 of 10 failed** (all in "Host a party"). The party folder, mobile shell and mobile vitest config are identical to main 85061070. Likely cause, not proven: the test fixes "now" at 2026-12-02 and expects plan date 2026-12-03, which is past today (2026-12-04). I did not run them on a plain main checkout. Not fixed (not caused by the merge).

`fastsetup` is not on this server, so I ran the test files and packages by hand.

## Known older items (both still fail, not fixed)
- `@tonightly/analytics`: 1 failed, 41 passed (`missing buzz_label_shown`).
- `supabase/tests/015_b09_api_test.sql:45` expects 5 recurring jobs. The built database has 6 (the sixth is `trending_hourly`). I checked this by query, not by running the file.

## Self-check
- `git merge-base --is-ancestor 85061070 HEAD`: succeeds.
- Conflict markers: none.
- Migration versions: no two the same.
- Both behaviours kept: yes, by the tests above.
- Diff tests: pass. The only mobile failures are the party ones above.

## Known limits, left or risky
- The full api suite and full `supabase/tests` are not counted here. An early full run's output was cut off. A run of `supabase/tests` against the small ranking database showed failures in `002_people_places_test.sql`; that database is not a full Supabase one and held test fixtures, so it says nothing either way.
- A database that already applied the old file name would see the renamed file as new. The branch is unmerged, so I expect none; I did not check staging.
- `pnpm install` reported ignored build scripts (esbuild, sharp). No tracked file changed.
- My three temporary test databases are dropped. The early full api run used the default `tonightly_api_test` database.

## Founder said
nothing
