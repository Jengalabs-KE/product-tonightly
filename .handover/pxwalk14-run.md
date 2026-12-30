# pxwalk14-run: test run of a joined commit before it lands

Status: finished

Model and effort: the ones named in the brief's first lines (effort low). No helpers.
Commit run: f0d22ad673298ffae8c50738ee41ab5bb28d5bee, in a separate clean checkout of exactly that commit.
Against its parent f6747b16b: beside apps/admin, only documents changed (.handover/, .review/, STATUS.md, docs/OPEN-ITEMS.md).

## What changed

Only this file. No code was changed or repaired.

## Set-up

- `pnpm install --frozen-lockfile`; shared packages built with `pnpm --filter ... run build` (`pnpm turbo` would not start here: "Exec format error").
- Local database stack with `pnpm db:start`, made fresh, every step of supabase/migrations applied (172), the last one 20261224090700. The stack's network had to be created by hand first.
- Console database parts: four copies of that fresh database, one per part.
- Browser tests: one worker, on this container's own database stack and data API, shared with nobody; the development server with the local stand-in; temporary configs that point at the installed browser (removed, not committed).

## Test files counted

Before and after: console 55 (unit 32, db 14, claims 2, collections 7), console browser specs 7, API console files 8 (test/admin, test/weekly), cost-map files 2. Every one ran.

## Counts (final runs)

```
console unit
  Test Files  32 passed (32)
  Tests  371 passed (371)
console db, part 1 of 2
  Test Files  7 passed (7)
  Tests  165 passed (165)
console db, part 2 of 2
  Test Files  7 passed (7)
  Tests  181 passed (181)
console claims (unit and db)
  Test Files  2 passed (2)
  Tests  58 passed (58)
console collections (unit and db)
  Test Files  7 passed (7)
  Tests  100 passed (100)
API console files
  Test Files  8 passed (8)
  Tests  170 passed (170)
agents cost-map files
  Test Files  2 passed (2)
  Tests  61 passed (61)
browser specs, main
  22 passed (2.5m)
browser specs, claims
  4 passed (11.6s)
browser specs, collections
  5 passed (26.4s)
```

Console total: 55 files, 875 tests passed. Browser: 31 passed. API: 170 passed. Cost map: 61 passed.
Types (`tsc --noEmit`), lint (`eslint .`) and production build of apps/admin: exit 0, 0, 0.

## Red runs (set-up faults of this run; both results stand)

1. Console database files, first attempt: red because the copy of the database failed (the source was in use), so the databases did not exist. All 16 database test files failed to load:
```
test/db/: actions, advisory, categories, pwfix-history, pwfix-staffadd, quality, queue, review-fixes, rights, search, search-whole-name, sourcequality, takedowns, trending (.test.ts)
test/claims/claims.db.test.ts
test/collections/collections.db.test.ts, test/collections/queue-discovery.db.test.ts
(16 database files above; with them: error: database "adm_db1" does not exist, and the same for adm_db2, adm_claims, adm_coll)
```
   After the copies were made with connections to the source closed, the same files passed (counts above). The first-attempt counts were: parts 1 and 2 "7 failed (7)" each with 165 and 181 skipped; claims "1 failed | 1 passed (2)", 45 passed, 13 skipped; collections "2 failed | 5 passed (7)", 47 passed, 53 skipped.

2. Browser specs, first attempt: red because the browser build the project's test runner asks for is not installed here. Failed: main 6 (16 did not run), claims 1 (3 did not run), collections 1 (4 did not run).
```
  6 failed
    [admin] › e2e/specs/1-f11-admin-verification.spec.ts:18:1 › 1. the queue puts events in the next 48 hours first 
    [admin] › e2e/specs/2-clear-60.spec.ts:12:1 › a curator clears 60 queue items from the keyboard, well inside an hour 
    [admin] › e2e/specs/3-staff-add.spec.ts:6:1 › the founder adds a curator by work email; they get in, and ops sees who did it 
    [admin] › e2e/specs/4-phone-and-slow-line.spec.ts:15:1 › every screen fits a phone 390 wide, with its buttons on it 
    [admin] › e2e/specs/5-newest-answer.spec.ts:8:1 › after a wrong code, another email gets its own code and signs in 
    [admin] › e2e/specs/5-newest-answer.spec.ts:32:1 › the second of two people who sort a place reads so, until they go on 
  16 did not run
  1 failed
    [admin] › e2e/claims.spec.ts:57:1 › a curator sees the oldest claim first, with its proof, and never the contact 
  3 did not run
  1 failed
    [admin] › e2e/collections-publish.spec.ts:55:1 › 1. the founder loads the rules of the 12 collections 
  4 did not run
Message, the same for each:
Error: browserType.launch: Executable doesn't exist at /opt/pw-browsers/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell
```
   With the installed browser all of them passed (31 of 31).

## Done when

- Every count line is here: yes.
- Pushed: yes.
- No test runs any more: yes. The development server, database stack and container service started here are stopped.

## Known limits

- The website, the API and the database steps were not run here, apart from the files named (run elsewhere on the parent).
- Browser specs ran against the development server with the stand-in, not a production build (which refuses the stand-in).
- The browser used is the installed build, not the one the lockfile's test runner names.

## What is left

Nothing in this task.
