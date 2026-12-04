# Review: pltord, round 1

Reviewer: fresh review session, opus, effort high. Not the builder.
Reviewed: `oracle/pltord` at 0a8c58a2 against `origin/main` (`git diff origin/main...oracle/pltord`).
Part hand-over: `.handover/pltord-fix1.md`.

Round: 1
Findings: 3
Blockers: 0
Majors: 1
1. [major] apps/api/test/contract/plans-lifecycle.test.ts:380 `pickWorld` now hides every other live place in the database, so the five seeded places are the only live places anywhere. `expect(w.places).toContain(p.place.id)` (line 403) can no longer fail for a place outside the chosen area, and no other test in apps/api checks that "Let Tilly pick" keeps to the area (grep: only this file calls `tillyPick`). The area rule (`tilly-pick.ts` about line 152: "a place outside it is never offered, whatever the search did") is now untested, and the tests pass with the plplace search bug still in place: the bug is hidden, not shown. This is an assertion weakened in effect, which the brief rules out. Suggested fix: after hiding, seed at least one live decoy place in a different area (same category, as good a fit or better) and keep the `toContain` check, so a pick outside the area fails the test; once plplace lands, drop the blanket hide or narrow it to the test's own areas.
2. [minor] apps/api/test/contract/wiring2.test.ts:94 The comment says a drain batch is 100 and the test inserts 120 rows to force "more than one batch", but the job handler drains 200 at a time (`services/notify/src/jobs.ts:41`, `drain(200)`). On a fresh database the 120 + 1 rows fit in one call, so the multi-batch case the brief asks for is never exercised there; `rounds` (line 112) also divides by 100. The final check is still sound (same `not.toBe("queued")` as before, plus `processed > 0` on every call). Suggested fix: insert more than 200 rows (for example 250) and use 200 in the comment and in `rounds`, or read the batch size from one place.
3. [low] apps/api/test/contract/plans-lifecycle.test.ts:380 The hide is never undone and fires the B25 place trigger (`ranking.refresh_places`) for every live place in the database, five times per file run. On a database reused across many runs (`TEST_DB_REUSE=1`) this grows with the row count and could approach the 30 s test timeout. It cannot break a later file today: files run one at a time (`vitest.config.ts`, `fileParallelism: false`), "Let Tilly pick" is the last describe in its file, and every other file seeds its own places. Suggested fix: hide only places in the five areas the tests use, or restore `listing_status` in an `afterAll`.

Tests: pass
Verdict: fix needed

## Tests I ran

Scratch database: the Supabase Postgres 17 image (`public.ecr.aws/supabase/postgres:17.6.1.054`, PostGIS included) in a
local container named as `scripts/test-db.sh` expects, port 54422. The bare image lacks a few objects the Supabase
realtime and storage services normally add, so I created stand-ins in the scratch `postgres` database only:
`realtime.messages`, `realtime.send`, `realtime.topic`, `auth.jwt` and three `storage.buckets` columns. All 58
migrations then applied. Each run below rebuilt `tonightly_api_test` from zero (global setup, no `TEST_DB_REUSE`).
Note: this cloud container had `TEST_DATABASE_URL` set to an unrelated database, so I passed
`TEST_DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54422/tonightly_api_test` on each run. Two earlier tries
without it failed at sign-in before any write; they are not counted.

From `apps/api`, each wrapped in `timeout 900`:
- `npx vitest run test/contract/plans-lifecycle.test.ts test/contract/wiring2.test.ts`: `Test Files  2 passed (2)`; `Tests  41 passed (41)`
- `npx vitest run test/contract/plans-lifecycle.test.ts`: `Test Files  1 passed (1)`; `Tests  22 passed (22)`
- `npx vitest run test/contract/wiring2.test.ts`: `Test Files  1 passed (1)`; `Tests  19 passed (19)`

Not run: the whole apps/api suite (the brief forbids it). For the whole-suite claim I rely on the builder's pasted
counts, which add up (see below).

## What was checked

Round 1 earned (decision 144 (6)):
- Definition of done with a test per case: yes, the self-check in `.handover/pltord-fix1.md` lists each line with its test.
- Full tests and lint run, output pasted: yes. Four whole-suite counts and typecheck/lint (`4 successful, 4 total`).
- Self-check with known limits: yes ("no whole-suite pair was green twice in a row"; "the hiding step changes other files' rows").

Scope: only `apps/api/test/contract/plans-lifecycle.test.ts`, `apps/api/test/contract/wiring2.test.ts` and the hand-over changed. No product code, no `main` change, no secrets, personal data or hard-coded paths.

Drain test: the final assertion is unchanged; `processed > 0` now holds on every call. The loop is bounded (`ceil(queued/100) + 2`), and each call moves rows forward (a row that fails gets a later `deliver_after`), so it cannot spin. It cannot pass unless the test's own row leaves `queued`. Weakness: see finding 2.

`pickWorld`: see findings 1 and 3. The other assertions in the five "Let Tilly pick" tests (limits, forged tokens, nothing-to-pick, expiry) still test what they did.

Hand-over counts: consistent. 513 + 15 = 528 and 1 + 512 + 15 = 528; 48 files. Alone counts 22/22 and 19/19 match the number of `it(` blocks in each file.

Clock fault in `approvals-standing.test.ts:93` ("a table time outside the window asks the organiser"): confirmed from the code. The slot is tomorrow's UTC date at 16:30 UTC (`tomorrowEvening`, `test/helpers.ts:190`), which is now + (40.5 − h) hours when the UTC hour is h. The "outside" window is now + 34 h to now + 36 h, so the slot falls inside it exactly when 4.5 ≤ h ≤ 6.5, that is 04:30 to 06:30 UTC (07:30 to 09:30 Nairobi). The builder's three failing runs (07:30, 08:50, 08:54 Nairobi) are inside that span and the passing one (07:25) is just before it. The file is not touched by this change.

Place-search bug (plplace): not counted against this part. See finding 1 for how the new hide hides it.
