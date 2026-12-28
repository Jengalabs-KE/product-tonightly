# pxrows2-chk2

Status: finished

Kind: review, round 2 of at most 3. Report only: `.review/pxrows2-r2.md`.
Model and effort: as set in the brief (effort: high). Not named here, as the repository is public and names no such tool.
Reviewed commit: 9b1aa537b, against main 37d60549e. Main had not moved at the end.

## Result

- Blockers 0, majors 1, minors 10. **May it land: no, not yet.**
- The major: an "Allow" for Tilly that is answered late counts again after a newer withdrawal, so a question goes out. Main has it too. The fix is three lines in one file, tried; it needs a test.
- Of round 1, findings 1 to 9 and 12 are closed; 10 and 11 are half closed.
- One choice for the owner: finding 2, a withdrawal that nobody confirmed.

## What changed

Only this file and `.review/pxrows2-r2.md`. No code. My throwaway tests, the tried fixes and the trial merge are not pushed.

## Tests run

The whole phone app once, `vitest run`, with nothing beside it:

    Test Files  189 passed (189)
         Tests  2964 passed | 2 skipped (2966)

Then side by side:

    services/agents, the two cost-map test files   Test Files  2 passed (2)   Tests  61 passed (61)
    apps/mobile types (both tsconfigs)             exit 0
    apps/mobile lint (eslint .)                    exit 0

Trial merge with `pxneeds-fix1` at 4890a3727, in private:

    six test files of apps/mobile                  Test Files  6 passed (6)   Tests  135 passed (135)
    apps/mobile types (the app's tsconfig)         exit 0

With five tried fixes together, in private:

    Tilly, the kept choices, the session           Test Files  21 passed (21)   Tests  484 passed (484)

Also 49 throwaway tests, and 18 changes taken out one by one: all 18 went red.
No database step and no GitHub Actions. No test runs any more.

## Done when

- 1, Tilly's page: checked, both ways. Findings 1 to 4 and 7 to 9.
- 2, the card: checked. Findings 4 and 5.
- 3, findings 5 to 12 of round 1: each with the case tried, in the report's table.
- 4, "We couldn't confirm that was saved": checked. Finding 10.
- 5, the renewed session: checked. Finding 11.
- 6, the older tests: none weaker; more than ten new tests red without their change.
- 7, the join: counts above. With `pxneeds-fix1` nothing clashes.
- The report is pushed and no test runs any more: yes.

## Known limits

- Nothing was looked at on a phone, a simulator or a browser, nor against the real API.
- `pxneeds-fix1` was not finished when I merged it. Look again when it is.
- The fixes marked "not tried" in the report are only proposals.
- The assigned branch's name does not follow the naming rule in the repository's rules file. It was used as assigned.

## What is left

- Finding 1 with a test, then round 3. Findings 4, 6, 10 and 11 can go along: also tried.
- The rows for `docs/OPEN-ITEMS.md` are ready in the report.
