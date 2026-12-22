# pf18-chk: check of the takedown drill fix, round 2

Status: finished

Model: opus. Effort: high.

## Result

Report: `.review/pf18-c1.md`. 0 blockers, 4 majors, 7 minors. **Not ready to land.**

1. The console does not show the "may be a removed listing" note, so a curator can publish a removed listing without knowing.
2. A find already waiting with a curator stays open, and can be published, after its listing is removed.
3. The database's own read rule for Takes does not check that the place or event is still listed. Only the API does.
4. The official drill fails in its own image: one package is missing.

The five majors of round 1 are closed in the code they named. Findings 1 to 3 are the parts still open around them.

## What changed

Only `.review/pf18-c1.md` and this file. No code. The local merge was not pushed.

## Tests run

    database tests:             files: 63 failed files: 0 ok lines: 5336 not ok: 0
    drill:                      1 failed, 160 passed (image's packages); 161 passed (package added)
    discovery (3 parts):        642 passed / 415 passed / 595 passed, 1 skipped
    api (45 files):             Tests 284 passed (284); Tests 333 passed | 1 expected fail (334)
    api, Takes and Seen:        Tests 130 passed (130); Tests 20 passed (20)
    web / phone / console:      Tests 11 passed (11) / 76 passed (76) / 95 passed (95)
    infra/jobs/test.sh:         103 passed, 0 failed
    typecheck, four apps:       clean

## Done when

- Five majors checked: done, one row each in the report.
- Each minor checked: done.
- Harm near the fix (publishing, Takes and feeds, curator queue, one-time pass on a database with data): done.
- Founder's words compared with what was built: done. Matches in part, and the difference is safe to land.
- Tests and typecheck: done, counts above.
- Merge conflicts and migration number: done. No conflict with main, and the number is unique.

## Known limits

- The importer image did not build here. Its package list was used in a clean Python instead.
- Not checked: whether the hosted database allows direct reads (finding 3).
- Findings 9 and 10 are from reading the code, not from a run.
- Not run: lint, the warehouse step, the console's database tests, the full web, phone and API suites, a browser, staging, a real phone.

## What is left

1. A fix round for the 4 majors, then a short check.
2. The "venue not listed" tag, as its own row.
3. The deploy must accept `20261222180000` after `20261222190000`.
