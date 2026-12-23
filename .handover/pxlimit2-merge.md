# pxlimit2-merge

Status: finished
Model and effort: opus, medium (as set in the brief)
Branch: `claude/pxlimit2-merge-p8e3ln`. It starts from `oracle/pxlimit2` (11b91a372) with `main` (dfcf13d55) merged in as 4d83d5bf0. `oracle/pxlimit2` itself was not pushed.

## What changed

- `apps/api/src/modules/guests/routes.ts`: the clash is settled with the lines from the brief. The two lines after it stay.
- `apps/api/src/modules/plans/routes.ts`, plan preview: the lines from the brief.
- `apps/api/test/auth/link-crowd.test.ts`: "a plan that was called off" is now its own case. It still checks that a crowd uses up no tries on any of the five routes, that no call is refused for too many tries, and that wrong codes still run out. It no longer checks for the same answer as a wrong code. No other test was changed.
- Everything else merged without a clash.

## Did behaviour change beyond the brief?

No. Two results of joining the two sides, both intended by the brief:

- A called-off plan's preview says "This plan was called off." (from main) and no longer uses up a try (from pxlimit2).
- A called-off plan's guest page opens until two days after its end (from main) and uses up no tries.

Parties are as they were on `oracle/pxlimit2`: a called-off party still answers like a wrong code.

## Tests run

On the merged code, with a local database built from all migrations. Each group had its own database.

link-crowd, security-t9, tester-codes (port 5187), all party tests, guest-site-ip:

    Test Files  7 passed (7)
         Tests  146 passed (146)

All of `test/guests/`:

    Test Files  10 passed (10)
         Tests  153 passed (153)

plans-closed-place, album, plans-guests, guest-gone-pitches, plans-cancel, plans-restore, plans, plans-late-close, plans-i-decide, plans-i-decide-words:

    Test Files  1 failed | 9 passed (10)
         Tests  2 failed | 183 passed (185)

demo-plans, plan-flow, pxbill-square-up, pxleftshare, limits-pt38:

    Test Files  5 passed (5)
         Tests  34 passed (34)

Type check of `apps/api`: exit 0. Lint of `apps/api`: exit 0. The full suite was not run, as asked.

### The two failures, both in plans-late-close (not a file the brief named)

1. "a vote that lands before the worker's lock look does not put it off" fails the same way on plain `main` and on `oracle/pxlimit2` before the merge: `1 failed | 32 passed (33)` on all three. The merge did not cause it. The cause was not looked into.
2. "the organiser saves a setting before the worker's next look" failed once, with "The deadline must be before the time starts.", while three test groups and the type check ran together. It then passed in a full run of the file and in 5 of 5 repeats on the merged code, and the same on `main`. It looks unsteady; the cause is not proven.

## Done when

- Current main merged into pxlimit2: done.
- Both clashes settled as written: done.
- link-crowd case changed as written, no other test changed: done.
- Named tests, type check and lint on the merged code with a database: done, all pass.
- Says whether behaviour changed beyond the above: done, it did not.

## Known limits

- Two comments are now a little out of date, left alone because the brief did not ask for them: `EndedLink` in `apps/api/src/lib/errors.ts` says the caller sees exactly what a wrong code gets, and `loadPlan`'s comment lists the same-answer cases. A called-off plan is now the exception.
- `scripts/db-start.sh` stopped on a fresh machine because the Docker network did not exist yet. The network was made by hand with the same localhost setting. The script was not changed.

## What is left

- The orchestrator lands the branch.
- Someone should look at the plans-late-close failure on `main`.
