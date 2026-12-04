Status: finished
Model and effort I ran as: Sonnet, medium
What I did: made "Let Tilly pick" and the notify drain test independent of other files' rows (tests only).
Found a product bug in the ask module's place search (see Found). The whole suite still has one clock-dependent
failure in a file this part did not change.
Files changed: apps/api/test/contract/plans-lifecycle.test.ts, apps/api/test/contract/wiring2.test.ts, .handover/pltord-fix1.md
Wiring files touched: none

## Tests run and result
All on my own database `pltord_api` (dropped afterwards).

Final pair, same reused database, rebuilt once before run 1 (the task's whole-suite command, with
`--reporter=dot --silent`). Both RED, only on the known clock fault below:
- run 1 (08:50 Nairobi): `Test Files  1 failed | 47 passed (48)`; `Tests  1 failed | 512 passed | 15 expected fail (528)`
- run 2 (08:54 Nairobi): `Test Files  1 failed | 47 passed (48)`; `Tests  1 failed | 512 passed | 15 expected fail (528)`

Earlier pair with the same test code, rebuilt once before the first:
- 07:25 Nairobi: `Test Files  48 passed (48)`; `Tests  513 passed | 15 expected fail (528)`
- 07:30 Nairobi: `Test Files  1 failed | 47 passed (48)`; `Tests  1 failed | 512 passed | 15 expected fail (528)` (same clock fault)

Each changed file alone on a freshly rebuilt database:
- plans-lifecycle: pass, `Test Files  1 passed (1)`; `Tests  22 passed (22)`
- wiring2: pass, `Test Files  1 passed (1)`; `Tests  19 passed (19)`

`pnpm turbo run typecheck lint --filter=@tonightly/api`: pass, `Tasks:    4 successful, 4 total`

## Known clock-dependent fault (not fixed, outside this part)
`apps/api/test/contract/approvals-standing.test.ts`, "a table time outside the window asks the organiser".
It fails every day from **07:30 to 09:30 Nairobi time (04:30 to 06:30 UTC)**. It also fails alone on a fresh
database (07:35 Nairobi: `Tests  1 failed | 14 passed (15)`).
Why: the test's "outside" window is now + 34 h to now + 36 h (line 93). In those two hours the window contains
tomorrow's booking slot (16:30 UTC), so the booking is confirmed instead of asked.
Suggested test fix: build the window from the plan's own slot, for example `hours(c.slot, 10)` to
`hours(c.slot, 12)`. `outside()` would need to pass `c` into the limits. Not tried.

## Found: the place search ignores the whole request (product bug, not changed)
The area, place type (`kinds`) and opening time (`openAt`) are ignored. So are the other fields in the
request, such as city, filters and limit.
- Where: `apps/api/src/modules/ask/catalog.ts`, the `createRanking` call in the `DbCatalog` constructor (about line 127).
- Why: it passes the SQL straight to postgres.js, which encodes the JSON string a second time for `$2::jsonb`.
  `ranking.search` then gets a JSON string, not an object. Checked: `jsonb_typeof($1::jsonb)` returns `string`,
  and a request for places only returned events too.
- Exact change: use the adapter that `places/discovery.ts` already has for this.
  Add `import { rankingDb } from "../places/discovery";` and replace the `db: { query: ... },` line with
  `db: rankingDb(this.deps),` (or `rankingDb(deps),`). Its `pgText` turns `$2::jsonb` into `($2::text)::jsonb`.
  Checked in SQL only: with that cast the same request returned places only. The code change itself is untested.
- Who it touches: every caller of `DbCatalog` search, so Tilly picks, the ask finder and ask suggestions.
- What people see: "Let Tilly pick" searches without the area, then drops places outside it
  (`plans/tilly-pick.ts`, about line 157). It can answer "Nothing fits" although places in the area do fit.
- After the fix, other ask tests may change behaviour. A test that checks the area is respected is worth adding.

## What changed against the brief's diagnosis
The brief suggested giving `pickWorld` an area no helper seeds into. That is not enough: because of the bug
above, the search returns only a first page from the whole city, so other files' places crowd out the test's
five (a new, empty area also returned "nothing"). `pickWorld` now hides every other live place before seeding
its own. The area names are unchanged. All callers use `pickWorld`, so all are covered. The assertion that the
proposal is one of its own places is unchanged. Once the bug is fixed, the hiding can be reviewed.

The drain test now inserts 120 older queued rows itself, then runs the `notify.drain` handler until its row is
decided, with a bound.

## Self-check against the brief
- "Let Tilly pick" passes whatever other files left behind: passed in all four whole runs listed above.
- Drain test passes with more than 100 older queued rows: the test inserts 120 itself; passed in all four runs.
- Both files pass alone on a fresh database: yes, counts above.
- No assertion removed or loosened, no test skipped: read `git diff 049ae680..HEAD -- apps/api`. The drain's
  `processed > 0` check now applies to every batch, and the final state check is the same.
- No product code changed: `git diff --stat 049ae680..HEAD` shows the two test files and this hand-over.
  (Compared with the branch's start commit; the local `main` ref is older.)
- Whole suite ran twice on one reused database, counts pasted: yes. It was **not** green twice in a row, because
  of the clock fault above. The orchestrator said to record it rather than wait.
- Hand-over says finished and is committed: yes.

Known limits: no whole-suite pair was green twice in a row. The hiding step changes other files' rows in the
test database; no later file failed from it in these runs.
What is left or risky: fix the place search bug; fix the clock fault in approvals-standing.
Note: I ran `pnpm install --frozen-lockfile` in this folder (no `node_modules` at the start).

## Orchestrator said
"Orchestrator: don't wait any longer. Run the whole apps/api suite twice now on one reused DB and record the
counts. Note approvals-standing as a known clock-dependent fault (name the hours it fails) rather than waiting it
out. Write the place-search bug (area, place type, opening time ignored) with its exact fix in the hand-over under
Found, set Status: finished, commit and push." (about 08:50 Nairobi, 2026-12-04)
Changed because of it: stopped waiting; pushed this branch although the brief says never push.

## Founder said
nothing
