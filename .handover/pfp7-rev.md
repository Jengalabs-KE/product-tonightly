# pfp7-rev hand-over

Status: finished

Ran as: the model set in the brief (named in the session's reply, not in committed files), effort high. No helper sessions.

Branch: the one assigned to this session. Its name starts with an AI vendor's name, which the repo rules forbid; it was used because the brief says to push only there.

## What changed

Two files, both new: this one and `.review/pfp7-r1.md`. No code was changed. The join with main and the blocking branch, the throwaway tests and the trial fixes stayed on this machine and were not pushed.

## Result

Blockers 0, majors 2, minors 9. Verdict: not yet. The two majors have to be fixed first; the join itself is clean.

1. A choice that protects a person (who sees what, under 18, an unfollow, a consent turned off) can look saved when it is not: a refusal after the page was left is told nowhere, and most of these pages don't say that they are still saving.
2. A profile that the server no longer gives stays on screen from memory, with no word.

## Tests run

On the join with today's main (c894e238b) and the blocking branch (944551a24):

    apps/mobile, vitest run, part 1   Test Files  46 passed (46)   Tests  623 passed (623)
    apps/mobile, vitest run, part 2   Test Files  46 passed (46)   Tests  635 passed (635)
    apps/mobile, vitest run, part 3   Test Files  46 passed (46)   Tests  821 passed (821)
    apps/mobile, vitest run, part 4   Test Files  46 passed (46)   Tests  758 passed | 2 skipped (760)
    apps/mobile types and lint        clean
    packages/ui-native, vitest run    Test Files  34 passed (34)   Tests  1433 passed (1433)
    services/agents, cost map         Test Files  2 passed (2)     Tests  61 passed (61)

The phone run had nothing beside it. It ran before main's last commit was joined; that commit touches no phone or package file. 14 throwaway tests were run for the findings. Fourteen of the changes were taken out one at a time to see their new test go red: 13 did, one did not. GitHub Actions were not run.

## Done when

- The report is pushed: yes, `.review/pfp7-r1.md`.
- No test runs any more: yes, checked at the end.

## Known limits

- Nothing was looked at on a phone or in a browser.
- No database tests; the API's "not found" was read, not run.
- Some minors are by reading; the report says which.

## What is left

- Fix majors 1 and 2 on the build branch, then a round 2 on those two only.
- Land after the blocking branch, with the two code lines and the document conflict listed in the report.
