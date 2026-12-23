# pf35fm-c2: round 2 check of the first PF35FM fix

Status: finished

Model: opus. Effort: high (as the brief set it).

Result: 0 blockers, 0 majors, 9 minors. Tests: pass. The fix is ready to land.
Merged locally with `origin/main` at `01bb0f4c530a7c5b55ef722986a4d6cf3ef71af8` (not pushed). Fix branch at `d0426b2f4`.

## What changed

Two files only: the report `.review/pf35fm-c2.md` and this hand-over. No code changed.

## Tests run

On the merge with `01bb0f4c5`:

```
API part 1        Tests  575 passed | 1 expected fail (576)
API part 2        Tests  561 passed | 9 expected fail (570)
API part 3        Tests  635 passed (635)
Web               Tests  2255 passed (2255)
First screens: 63 measured, 0 over 300.0 KB; biggest /me at 298.0 KB.
Plan page: 295.3 KB of 300.0 KB
```

API module runs: takes 143, freshness 20, editorial 6, seen 20, advisory 39, consents 31, offline 20 (9 skipped), all passed. `ask` 1 failed of 117 and `whatsapp` 1 failed of 73; both fail the same way on `main` alone.
Type checks for `api` and `web`: clean.

## Done when

The brief has no "Done when" list. Line by line from the task:

- Merge the fix with `origin/main` locally, not pushed: done. `main` moved during the check, so it was done again on the newer one.
- Is the major closed by every route: yes. Round 1's three routes and seven more, by hand and by the timer.
- Did the fix break anything: no.
- All tests of each package it changes (`api`, `web`): done.
- Type checks: done, clean.
- Web first-screen check, plan page under 300 KB: done, 295.3 KB.
- Say the sha of `main`: `01bb0f4c5`.
- Report only, with counts and "Tests" at the top: done.

## Known limits

- No real browser or phone, and no journey tests.
- The swap out of a full list was made by setting the status in the database, not through the screen.
- Turbo cannot start `pnpm` in this container, so each package's own script was run directly.

## Left

- Land the fix as one new commit: some merge messages on the branch name an AI vendor (decision 146).
- The 9 minors. First: the suggestion card before the lock can still say "Nobody has picked yet" when people have.
- Minor 8 waits for Nilay's choice, A or B in `.handover/pf35f.md`.
