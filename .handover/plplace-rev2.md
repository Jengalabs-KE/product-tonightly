# Hand-over: plplace rev2 (review round 2)

Status: finished
Model and effort: Opus 5.5, effort high
Branch: claude/plplace-rev2-a1-re4rcl

What I did: reviewed the fix2 diff (`git diff e2bc7be0 606f15a3`) against round 1's two majors. Report: `.review/plplace-r2.md`.

Result: 1 finding, 0 blockers, 1 major. Tests: pass. Verdict: fix needed.
- Round 1 major 1 (unknown hours dropped): fixed, with tests "offers a place with unknown hours in the chosen area, flagged"
  and "offers a place with unknown hours in the Plan's area, flagged, and never a closed one".
- Round 1 major 2 (wider picks had no area or price): fixed, with test "carry their area, price and category when the
  Plan's area has only 2 places".
- New major: without `openAt` the search ignores the time and returns its 30 best places; when those are closed, both
  "Let Tilly pick" and Tilly picks answer "nothing" though open places exist further down. Shown with a temporary test
  (31 closed places ranked first, open ones lower: `nothing`, and 0 eligible of 50 for Tilly picks). Real for late or
  early windows with bulk-filled places that carry hours. Suggested fix, no migration: run the search with and without
  `openAt` and merge, in both callers; test with 31 closed places ranked first.
- The change beyond the brief (widening counts only places not closed) is right and tested.
- Builder's shared-database failures: left-over open Karen places from the ask suite; the same test fails the same way
  with the pre-fix2 code on that database. Not fix2.
- Checked: part-window and over-midnight hours fail or pass correctly; "Let Tilly pick" stays in the chosen area.

Tests run (from `apps/api`, on oracle/plplace at 606f15a3, each on a freshly built database, each under `timeout 900`):
- `npx vitest run --config src/modules/ask/vitest.config.ts`: `Test Files  5 passed (5)`, `Tests  57 passed (57)`
- `npx vitest run test/contract/plans-lifecycle.test.ts`: `Test Files  1 passed (1)`, `Tests  22 passed (22)`
- `npx vitest run test/scenarios`: `Test Files  7 passed (7)`, `Tests  27 passed | 15 expected fail (42)`
Extra checks (not part of the pass line):
- New test file with the two source files from e2bc7be0: `Tests  3 failed | 2 passed (5)` (the new tests do test the fix).
- plans-lifecycle on the database the ask suite had used: `1 failed | 21 passed (22)`, same with the pre-fix2 code.
- scenarios on that database: `27 passed | 15 expected fail (42)`.
- Temporary attack file (deleted, not committed): `2 failed | 3 passed (5)`; the 2 failures are finding 1.
No GitHub Actions; never the full suite.

How the database ran on this cloud machine: started `dockerd`, created `supabase_network_tonightly` with the 127.0.0.1
bind by hand, `bash scripts/db-start.sh -x studio,imgproxy,mailpit,edge-runtime,logflare,vector,supavisor,postgrest,kong,postgres-meta`,
`pnpm install --frozen-lockfile --prefer-offline` (ends with the known "ignored build scripts" error; packages installed,
no tracked file changed), `pnpm -r --filter='@tonightly/api^...' run build`, stopped the auth, storage and realtime
containers, then every run set `TEST_DB_FROM_TEMPLATE=1`, its own `TEST_DB_NAME` and
`TEST_DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54422/<db>` (the vitest global setup rebuilds the database
itself, so `TEST_DB_FROM_TEMPLATE=1` must be set on the vitest command too).

Files changed: `.review/plplace-r2.md`, `.handover/plplace-rev2.md`. No code changed (report only).

## Founder said

Nothing was said in this session.
