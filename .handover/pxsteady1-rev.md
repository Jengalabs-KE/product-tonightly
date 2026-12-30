# pxsteady1-rev: check of pxsteady1, round 1 of 2

Status: finished

- Ran as: the model set in the task brief (not named in this public file), effort high.
- Reviewed: `f21574e90` against main `62f5eddc1`. The report is `.review/pxsteady1-r1.md`.
- Result: 0 blockers, 2 majors, 4 minors. May it land: not yet. The repair is one line in a test, one row and one sentence.

## The two majors

1. The winner test in `plan/premiumFeel` now lets the success tap come late (tried with 300 ms and 1500 ms: main's test red, this one green). A one-line fix was tried.
2. The new wait on the saved picture of someone's profile covers a fault of the page: "Follow back" for a person you already follow, while a read is late or was refused. The hand-over says no fault of a page was found. It needs its row.

## What changed

Only two files, both new: the report and this hand-over. No source and no test. All trials were in scratch copies, now removed.

## Tests run

The whole phone app, twice, nothing beside it, on the reviewed commit:

```
run 1   Test Files  194 passed (194)   Tests  3085 passed | 2 skipped (3087)
run 2   Test Files  194 passed (194)   Tests  3085 passed | 2 skipped (3087)
```

The 16 changed files:

```
React 100 ms late, branch:   Test Files 16 passed (16)   Tests 343 passed (343)
React 100 ms late, main:     Tests 27 failed | 316 passed (343)
busy machine, branch:        Test Files 16 passed (16)   Tests 343 passed (343)
every reply 400 ms late, 3 picture files, branch:   Tests 43 passed
```

And more than 30 trials with one thing taken out or changed. The report lists the results. Types and lint of the changed files: exit 0.

## Done when

- The report is pushed: yes.
- No test runs any more: yes (checked in the process list).

## Known limits

- Replies were made late one by one up to the seventh, then all together.
- The page fix was tried on the profile, not on the Followers list.
- Not run: a phone, a browser, the phone app's database tests, other packages, GitHub Actions.
- The branch name is the one the session was given; it does not follow the repository's naming rule.

## What is left

- The repair of the two majors, then round 2.
- The rows at the end of the report, for `docs/OPEN-ITEMS.md`.
