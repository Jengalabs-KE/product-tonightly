# pl2-pu2-rev hand-over: review of the source quality page and source switch (PF3)

Status: finished

Model: the one the brief named (opus). Effort: high (the brief's setting).

## Result

Fix needed: 0 blockers, 5 majors, 6 minors. The report is `.review/pl2-pu2-r1.md`.
Reviewed `origin/claude/product-tonightly-fix-h1a29s` at `fbfb59bc` against `origin/main` at `0c828e98`.

The majors, in short:

1. Turning a source back on shows a listing that a moderator hid during the pause.
2. A rejected takedown, an undone merge or a lost value can put a listing live while its only source is off.
3. Two people switching two sources at once leaves an event in the wrong state, and the Explore feed shows it.
4. Before a plan is decided, members still see a switched-off place, but votes for it are refused and it cannot win.
5. A place stays hidden although a source that is on names it.

Two minors of the earlier round 2 (numbers 4 and 5) are still open and grew into majors 5 and 1. The branch's hand-over does not list them.

## What changed

Only two files: `.review/pl2-pu2-r1.md` and this hand-over. No code changed.

## Tests run

Run on the reviewed branch with a local database, all 126 migrations applied.

- `apps/admin` unit: `Test Files 10 passed (10)`, `Tests 123 passed (123)`
- `apps/admin` database, 3 files: `Test Files 3 passed (3)`, `Tests 107 passed (107)`
- `apps/api` contract, 3 files: `Test Files 3 passed (3)`, `Tests 35 passed (35)`
- `apps/api` Ask, 2 files: `Test Files 2 passed (2)`, `Tests 39 passed (39)`
- `supabase test db`, 8 files: `Files=8, Tests=2415`, `Result: PASS`
- `apps/admin` typecheck, and eslint on the changed admin files: clean
- My own trials ran in scratch databases and scratch test files. They are not in the repository.

## Done when

The brief has no "Done when" list, so this follows its task lines.

- Hand-over and `.review/pu2-c2.md` read, only the diff reviewed: yes. Code beside it was read to follow the paths.
- Paused source's event through every read path: yes. Holds in the normal case; findings 2, 3, 8 and 10.
- Paused then resumed, with a takedown, a merge or a person's hide: yes. Findings 1, 2, 6 and 7.
- An event with two sources, one paused: yes, holds.
- A switched-off place already chosen in a plan: yes. Findings 4 and 9.
- Two people switching at once: yes. Finding 3.
- Migration with sources already paused, run twice, and half failed: yes, holds.
- An ordinary user cannot call the new functions that change data or see the per-source page: yes, holds. Two yes/no helpers can be called, as the read policies need.
- Report written with the asked lines: yes.

## Known limits

- Not run: the full suites, `b08-suite.sh`, Python service tests, browser tests. The admin page was not opened in a browser.
- Findings marked "read only" come from reading the code, not from a run.
- The fix for finding 3 was tried in a scratch database. The other fixes are suggestions and were not tried.

## What is left

- Fix the five majors, each with a test, then a second round.
- Nilay may want to choose: may a switched-off place still win an open vote (finding 4), and should a plan keep a chosen event as it keeps a chosen place (finding 8)?
- Before landing, count on staging what the migration will hide for sources already paused.

## Founder said

Nothing typed in this session.
