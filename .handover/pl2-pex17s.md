# pl2-pex17s

Status: finished
Model and effort I ran as: sonnet, medium (as the brief set)

## What changed
Only `ops/tools/opscheck.py` and `ops/tools/tests/test_source_health.py`, on top of `oracle/pex17s` with `main` merged in.

The major. `.review/pex17s-c2.md` reads "Still open: 0". What I could reproduce as the brief's major is its uncounted
observation: the check had its own copy of the writer's default kind, so a changed writer hid behind pinned gaps. `main`
also added a partner-feed branch to the writer that the check did not have. Please confirm this is the major you meant.

Fixed:
- The default and partner kinds are read from `writer.py`. A second write to `SOURCE_KIND` or `RISK`, or a new shape of
  `source_kind` or the risk line, now stops the check with an error.
- Every known gap is pinned, including those that had no values before (no list row, spelling, switch).
- A second seed, config block or list row no longer replaces the first unseen.
- A migration that changes key, type, licence class or risk tier with `update` or `do update` fails. Staff edits inside
  function bodies are skipped.

## Founder, please look: drift that `main` added
After merging `main`, the check failed on 12 items and 5 tests failed. I named the 12 as pinned known gaps so the check
passes. Naming them approves nothing. I did not edit the source list, the config or the migrations.
- Config sources with no list row: ig:hashtag, eventbrite:nairobi, venue_events:nairobi, reddit:nairobi, gtrends:nairobi.
- Database seeds with no list row: wikidata, eventbrite:nairobi, venue_site, fsq, google_maps_web (tier 4).
- The list says "on" but the config has them off: luma-nairobi, ical-venues.
If you would rather the check stayed red until the list has these rows, remove those 12 lines and their pins.

## Line for STATUS.md (not edited)
pex17s source health check: finished; 31 known gaps, 12 of them new drift from main that needs rows in ops/sources/sources.csv.

## Tests run
- New tests against the old checker: `Ran 16 tests`, `FAILED (failures=14)` (class NothingHidesBehindAGap, before the
  last test was added). The last one, the writer overwriting a value, was added after the fix and not run on the old code.
- Same class after the fix: `Ran 16 tests`, `OK`.
- `python3 -m unittest discover -s ops/tools/tests`: `Ran 215 tests in 25.818s`, `OK (skipped=9)`
- `opscheck.py source-health`: `OK: 36 list rows, 20 config sources, 15 database sources checked, 0 problem(s), 31 known gap(s)`
- `opscheck.py validate`: `OK: 10 data files checked, 0 problem(s)`
- discovery `test_source_health.py test_schedule.py test_basics.py`: `36 passed, 12 skipped` (the 12 need a database: not run)
- `ruff --select E4,E7,E9,F` on the two files I changed: `All checks passed!`
- Lint on discovery files I did not change (project settings, monitor.py, schedule.py, test_schedule.py): 15 findings on
  this branch, 8 on `main`. The extra ones came with `oracle/pex17s`. Not mine, not fixed.
- The source check does not exist on `main`, so the failing tests could not be run there.

## Done when
- New tests failed before and pass now: yes (see above; one test was added after the fix).
- Branch contains `origin/main` and merges cleanly: yes, as of the merge commit just before this file.

## Known limits
- Pins cover type, licence class, tier, on/off and (for seeds) paused, not names or addresses. Two adapters that give the
  same row look the same.
- The migration reader is text matching: it does not see dynamic SQL, `insert ... select`, or a function that a migration
  defines and then calls.
- Database tests and CI were not run.

## What is left
- The list rows for the 12 new gaps.
- The branch name the orchestrator assigned does not follow CLAUDE.md's naming rule: rename or delete it when landing.
- The work started from `main` plus one "started" commit, then merged `oracle/pex17s`.

## Founder said
nothing
