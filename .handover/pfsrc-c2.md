# pfsrc-c2: review of pfsrc-fix2 (round 3)

Status: finished

Ran as: the model and effort the brief set (effort high). They are not named here because the brief bars naming a model in committed files. No sub-sessions or helpers. No collector was run against a live site. No GitHub Actions.

## What changed

- `.review/pfsrc-c2.md`: the review. Report only; no code was changed.
- This file.

## Result

Round 3: 0 blockers, 1 major, 2 minors. Both round 2 majors are closed, and so are minors 3, 4 and 5. Minor 6 is written down.

- **Major, new in the fix:** the cut of "hosted by ..." from a Luma title also removes the words after the name, before the cancelled, 18+, children and private-party checks read them. An approved event stayed live after its title said cancelled.
- Minor: `takedown --organiser` also clears the 30-day "Luma refused us" note.
- Minor: `takedown --url` does not match a `lu.ma` link to the same event stored under `luma.com`.

## Tests run

```
services/discovery pytest, SQLite:           1523 passed, 137 skipped
services/discovery pytest, with Postgres:    1659 passed, 1 skipped
ops/tools/tests unittest:                    Ran 313 tests ... OK (skipped=9)
infra/jobs/test.sh:                          infra/jobs tests: 114 passed, 0 failed
register_check.py:                           OK: 126 sources checked, 0 problem(s)
opscheck.py validate:                        OK: 10 data files checked, 0 problem(s)
opscheck.py source-health:                   OK: 37 list rows, 20 config sources, 15 database sources checked, 0 problem(s), 29 known gap(s)
```

The checker's own probes (three-night runs, every table searched, both opt-out triggers, the public listing on Postgres) were throwaway files and are not committed. Their results are in the review.

## Done when

- Both majors checked, every table searched, both opt-out triggers run: done, on SQLite and Postgres.
- Each minor checked: done.
- `luma:nairobi` on only if every condition is met: checked, yes.
- Did the fix break anything near it: yes, findings 1 and 2.
- Named test sets run: done, above.
- `.review/pfsrc-c2.md` written, with no steps to exploit an open fault: done.

## Known limits

- How many real Luma titles say "hosted by" is not known. No live feed was read, so the major's real frequency is a judgement.
- Postgres was a local stand-in for the full stack; the changes are listed in the review.
- Not run: the agents tests, `infra/monitoring/test.sh` and the full repository suite.

## Left

- A small fix round for finding 1, best with findings 2 and 3, then a re-check.
- When landing: `.handover/pfsrc-fix1.md` on the reviewed branch names a model, which the week's brief does not allow in committed files.
- Round 1 minors still open: 7, the second half of 8, and the public source id in 10.
