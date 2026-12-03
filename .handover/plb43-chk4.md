# Hand-over: plb43-chk4 (targeted check 2 of fixz)

Status: finished
Model: Opus 5.5 (claude-opus-5-5), effort high
Branch: oracle/plb43-chk4-a1 (server: commit, never push)

## Founder said

(nothing)

## Result

Report: `.review/plb43-c2.md`. Check 2, Fixed 2, Still open 0, Tests pass.

- Major 2 (chain branches merge on a shared website without matching names): fixed. `p_major_single_run` gives `unsure 1`, then `waiting 1`; `p_major_rerun` run 2 gives `refreshed 1, new 1`.
- Major A (unsure match to a removed or held place pinned for good): fixed in the loader. `p_swallow_same_name_branch` and `p_swallow_suffix_branch_then_hold_lifted` give `unsure 1`, then `waiting 1`, with no pin. `p_unsure_to_removed` gives `unsure 1`.
- Blocker stays fixed: the three tests pass, and my own probe shows "match" grade twins of removed and held places are skipped and pinned, never new.
- New major (goes to Nilay, decision 144): the review entry for an unsure twin of a removed or held place has `match_id` null. The admin queue screen then shows no duplicate, and nothing reads `removed_or_held`. Publishing it brings the place back as a new live place (probe `p_publish_blocked_entry`). The fix is outside `services/ingest`: the admin screen and `admin_publish_candidate`.
- Seven minors: website key keeps the path; non-shown source values are not counted; numbered branch "Java House 2"; near name within 60 m with no contact (old rule); the count stops at the area box; a blocked unsure target hides a live one; an entry is not refreshed after a hold lifts.

## Tests

- `test-db.sh` built `tonightly_plb43_chk4` from 43 migrations.
- pytest: 77 passed, none skipped.
- Lint: all checks passed.
- Probes: a scratch script (not committed), with made-up places, each in a rolled-back transaction.
- Database dropped at the end. No CI, no GitHub Actions.

## Progress

- Step 0: hand-over started, committed.
- Step 1: read the fix diff, report draft committed.
- Step 2: tests and probes run.
- Step 3: report and hand-over committed.
