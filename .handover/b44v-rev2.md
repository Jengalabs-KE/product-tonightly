# Hand-over: b44v rev2 (review round 2)

Status: finished
Model and effort: Opus 5.5 (opus), effort high. Fresh cloud reviewer; did not write this code.
Result: fix needed. 1 major, 3 minors, 4 lows. Report: `.review/b44v-r2.md`.

## What I reviewed
- The fix diff only: `git diff 5cd71bf oracle/b44v` (commits 5cba747, 684285b, merge 31367f1), against `.review/b44v-r1.md` and `.handover/b44v-fix1.md`.
- Every changed line: routes.ts (status, photo removal, bookings filter), contracts `UPLOAD_RULES` and `ListingStatus`, migration b44v_02, web HoursCard and types, tests.

## Round 1 majors: fixed?
| R1 major | Code fixed? | Test |
|---|---|---|
| 1 status shown as open | Yes. Real status shown; PATCH and "Still right" refuse it for opening_soon, closed_permanently, unverified; web card read-only. | Passes (4 tests). See minor 3 on "unverified". |
| 2 photos in wrong bucket | Yes. Photos go to `place-photos`, the worker's bucket; the constraint name in b44v_02 is right (migration applies); delete queues from place_photos. | Passes. |
| 3 bookings list too wide | Yes for the routes and states named. | **Fails** (bad fixture, major 1). With the fixture fixed it passes. Minor 4: withdrawn/expired from approved still listed. |
Low 11 (freshness on photo removal) is also fixed.

## Tests I ran (this cloud container, on the branch as it is)
I started Docker here and the local Supabase stack (`scripts/db-start.sh`, without studio and other UI services). All 51 migrations applied, b44v_02 included. The test databases were copied from the migrated `postgres` database (`test-db.sh`'s own schema copy fails in this container on `schema "private" does not exist`; its template mode could not get the database to itself, so I stopped storage, rest, realtime and auth for a few seconds to copy it). The container sets an unrelated `TEST_DATABASE_URL`, so I overrode it.
- API venue suite (`vitest --config src/modules/venues/vitest.config.ts`): 46 passed, **1 failed** (fix1 "major 3", check constraint bookings_check).
- Same file with that one fixture row changed (scratch copy, deleted, not committed): 6 of 6 passed.
- API full suite (`vitest run`): 148 of 148 passed. (Venue tests are not in its include yet: round 1 minor 10.)
- API typecheck: clean, after building @tonightly/geo and huddle-engine. The fixer's "21 errors" were the unbuilt packages.
- Web typecheck: clean, after building the workspace packages. Web tests: 145 of 145; venue tests 67 of 67.
- Lint (api, web, contracts): clean.
- pgTAP (`supabase test db`): 2340 of 2341; **1 failed**: 001 coverage test 11 (minor 2, from the b44v_01 build, not the fix).
- No CI, no workflow touched.

## Checks from the brief
- Only a verified owner or manager edits: unchanged by the fix (requireEditor on every changed route).
- Claim verification free, no paid SMS: not touched by the fix.
- Edits logged: photo removal still audited; status refusals write nothing.
- Public reads unchanged: yes; only venue routes changed.
- New migration only: b44v_02 is new; b44v_01 not edited.
- Zero spend: no paid service added. Unused `venue-photos` bucket is low 7.
- No main changes, no secrets, no personal data in fixtures (made-up first names).

## Known limits
- Ran on a local stack in a cloud container, not on jenga-cloud through the heavy gate.
- I did not re-review the 17 routes as a whole; round 2 reads only the fix diff, as the brief says.

## Next
- The one major is a one-line fixture fix; minor 2 is a three-name list fix. Both together make the suite green.
- This is round 2 of a normal build (cap 2): per decision 144 the major gets a fix and one targeted check (`.review/b44v-c1.md`).

## Founder said
nothing
