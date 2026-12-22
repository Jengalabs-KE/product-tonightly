Status: finished

# pfsrc check of the fix, round 2 (data licensing)

Ran as: the model tier set in the brief, effort high. No sub-sessions or helpers. No collector was run against a live site. No GitHub Actions.
Branch: `claude/pfsrc-chk-review-e00nc4`, the branch assigned to this session.

## Result

Checked `origin/claude/pfsrc-fix1-mieojy` (`775bdd820`) on a local merge with `origin/main` (`76cfb9e5c`), not pushed.
Report: `.review/pfsrc-c1.md`. **Not clean: 0 blockers, 2 majors, 4 minors.**

- Major 1 of round 1 (dead Google Trends job): closed.
- Major 2 of round 1 (Luma page through a robots.txt redirect): closed.
- Major 3 of round 1 (a Luma host's name): not closed. It is no longer published, but it is still stored in the kept feed text (`discovery_page_state.body`).
- New major from the fix: an organiser's opt-out or takedown no longer stops their Luma events.
- Minors 4, 5, 6 and 9: closed. 7, 8 (half) and 10 (names only): as the fix hand-over says, except that the names do not reach a database that already has the rows.

## What changed

Only two files: `.review/pfsrc-c1.md` and this one. No code was changed.

## Tests run

```
services/discovery pytest, SQLite:           1513 passed, 133 skipped
services/discovery pytest, with Postgres:    1645 passed, 1 skipped
ops/tools/tests unittest:                    Ran 313 tests ... OK (skipped=9)
infra/jobs/test.sh:                          infra/jobs tests: 111 passed, 0 failed
infra/monitoring/test.sh:                    Result: 72 passed, 0 failed
register_check.py:                           OK: 126 sources checked, 0 problem(s)
opscheck.py validate:                        OK: 10 data files checked, 0 problem(s)
opscheck.py source-health:                   OK: 37 list rows, 20 config sources, 15 database sources checked, 0 problem(s), 29 known gap(s)
services/agents vitest test/live.test.ts:    Tests 41 passed (41)
```

## Done when

- The three majors checked: done. Two closed, one not.
- Each minor checked against what the hand-over says: done, table in the report.
- Any source on whose conditions are not met: answered. Luma yes (two conditions), Google Trends no.
- Did the fix break anything near it: answered. Yes, organiser opt-outs for Luma (major 2 in the report); more hand review of Luma business events (minor 6).
- Named test sets: run, above.
- `.review/pfsrc-c1.md` written, report only: done.

## Known limits

- The Postgres test copy used stand-ins for one search type and two search settings (see the report). Discovery tables were real.
- The first try of `infra/monitoring/test.sh` hung because of how it was started here (its input was left open). Started with input closed, it passes.
- How often a real Luma description names its host is not known: the live feed was not read.
- Robots files and terms were not read again. Round 1 read them on 22 Dec 2026.

## Left

- A fix round for majors 1 and 2 in the report, then a short check of those two.
- Minors 3 to 6 in the report, and round 1 minors 7, 8 (half) and 10.

## Founder said

(nothing)
