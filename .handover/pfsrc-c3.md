# pfsrc-c3: check of the third data-sources fix (round 4)

Status: finished

Ran as: the model and effort the brief set (effort high). The model is not named here because the brief bars naming one in committed files. No sub-sessions or helpers. No GitHub Actions. No collector was run against a live site.

Branch: `claude/pfsrc-c3-review-beknsg`. Checked: `origin/claude/pfsrc-fix3-097sh9` at `d6cfbe2d6`, on local merges with `main` at `e63183157` and at `d77526244` (`main` moved during the review). Neither merge was pushed.

## Result

Not clean: 0 blockers, 1 major, 3 minors. The report is `.review/pfsrc-c3.md`.

- The three findings of round 3 are closed for the cases they named.
- Major, new in this fix: when a Luma title starts with "Hosted by" and has no colon, a second host's name after a dash or a bar is stored in our title. It is shown if a person approves the event. The fixer wrote this down as a limit, but the README still says no host name is stored.
- Minors: an opt-out is missed when the name is only in the title with words after it; the event type is still read from the cut title; a host's own name can set the status, free entry or the age label.

## What changed

Two files: `.review/pfsrc-c3.md` and this one. No code. Report only, as asked.

## Tests run

```
services/discovery pytest, with Postgres:    1695 passed, 1 skipped (536 + 291 + 460 + 408)
services/discovery pytest, SQLite:           1549 passed, 147 skipped (781 + 768)
ops/tools/tests unittest:                    Ran 313 tests in 29.344s  OK (skipped=9)
infra/jobs/test.sh:                          infra/jobs tests: 114 passed, 0 failed
ops/sources/register_check.py:               OK: 126 sources checked, 0 problem(s)
opscheck.py validate:                        OK: 10 data files checked, 0 problem(s)
opscheck.py source-health:                   OK: 37 list rows, 20 config sources, 15 database sources checked, 0 problem(s), 29 known gap(s)
```

## Done when

The brief has no "Done when" list. Its asks, one by one:

- Is each round 3 finding closed: answered, yes for the cases named, with what is left.
- Is a personal name stored by the fix: answered, yes in one shape (the major). Every table was searched after stored runs, on both databases.
- Did the fix break anything near it: answered (the major and two of the minors are new behaviour).
- Named test sets: run, above.
- Report in `.review/pfsrc-c3.md` with the report lines: done.

## Known limits

- Postgres was a local copy with small stand-ins for the parts outside discovery. They are listed in the report.
- The Postgres run was on the first merge only. The second `main` changes nothing in discovery.
- How many real Luma titles start with "Hosted by" is not known. No live feed was read.

## Left

- A decision by the orchestrator and Nilay on the major: the small fix, or the limit accepted in writing and the README corrected. This was the last round allowed.
- The three minors.
