# pf25-chk: check of the pf25 fix, round 2

Status: finished

Model: opus. Effort: high.

Checked: `pf25-fix1-8utb4s` at `e09c5c71c`, on a local merge with `origin/main` at `c50e0578c` (not pushed).

## Result

Not ready to land: 0 blockers, 2 majors, 4 minors. The full report is `.review/pf25-c1.md`.

1. Major: a request that failed to send still never ends if the desk uses "Ask the organiser" without "Take over".
2. Major: the desk can confirm the old place after the group locked another one, or the old time after a move on the same day.

## What changed

Two files added: `.review/pf25-c1.md` and this one. No code changed.

## Tests run

```
API, nine named files:   37 + 38 + 86 = 161 passed (9 files)
admin unit:              Tests  97 passed (97)
admin database:          Tests  152 passed (152)
notify:                  Tests  269 passed (269)
contracts:               Tests  328 passed (328)
agents:                  Tests  2163 passed (2163)
web, plan folder:        Tests  486 passed (486)
phone, plan folder:      Tests  147 passed | 2 skipped (149)
```

Typecheck passes for all seven packages. Lint passes for API, admin and notify.

The first web and phone runs, and the first API and web typechecks, failed because shared packages were not built in this container. After building them, all passed.

## Done when

| Line | Met |
| --- | --- |
| Round 1 majors checked, each run again | Yes: 1, 2 and 5 closed; 3 and 4 closed as named, with a gap each |
| Each minor checked against what was said | Yes |
| Looked for breaks near the fix | Yes: minors 3 to 5 |
| Named suites and typecheck run | Yes |
| Merge conflicts and migration number | Yes: no conflict, number unique |
| `.review/pf25-c1.md` written with the report lines | Yes |

## Known limits

- The full API suite, the SQL test files, the admin browser tests and the screens by eye were not run.
- Minors 8 (old phone app) and 6 (open desk page) were checked by reading only.
- The swap to the runner-up in major 2 was read, not run.
- The local database and its server were started for this check and stopped after it.

## What is left

- Fix the two majors with a test each, then check only those changes.
- Nilay's decision from round 1 still stands: may the organiser answer the desk's question with a yes or no?
