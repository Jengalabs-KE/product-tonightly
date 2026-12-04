# Hand-over: pbp02 rev2 (review round 1, attempt 1)

Status: finished
Model and effort I ran as: opus, high
Branch: claude/pbp02-rev2-a1-a5kgy9

What I did: reviewed doc 21 (trending and good-for) on `oracle/pbp02` at `c4010f81` against `main` (`5f50a40d`), as round 1. Rewrote `.review/pbp02-r1.md` with `Round: 1`, after reading the old r1 report (rev1, 20 findings, 5 majors).
Result: 26 findings, 0 blockers, 1 major, 19 minors, 6 low. Tests: pass (documents only; `git diff --check` clean). Verdict: fix needed.

Old majors:
1. Plan hand-off leak: fixed (`21:302`, `21:306`, `21:325`, `21:349`, `21:418`, `21:456`, `21:460`, `21:550`). Two minor gaps: the Plan hand-off's `request` field (finding 4); doc 20 still builds `price.under_budget` for `for: plan` cards (finding 5, a doc 20 issue).
2. Buzz in Explore order: fixed for order (`score_nobuzz`, cap 0.03 under the 0.04 gap). Minor gaps: the no-buzz list has no membership rule (finding 2); `score_nobuzz` is placed in `trending_inputs()` but the score is computed in `trending.ts` (finding 3).
3. Venue lifts its own chip: family 5 fixed, but **still open through family 4**: a claimed venue's own hours or price win the stored field (field provenance) and set the level to Fact. This is the one major (finding 1).
4. Free entry as cheap eats: fixed. Plan row `pbp48` still contradicts it (finding 8; the plan is Nilay's to change).
5. `POST /handoffs` ownership: fixed. Minor gaps: no `agent_runs` columns for the session claim (finding 6); no upper bound for party size when an item's largest group is unknown (finding 7).

Old findings 6 to 20: all still true (14 partly addressed in A1). Listed again as findings 9 to 23 at their old severity. None is really a major; finding 15 (purge does not reach frozen reasons) is the nearest, and the report says why it stays minor.

Files changed: .review/pbp02-r1.md, .handover/pbp02-rev2.md
Tests run and result: `git diff --check origin/main...origin/oracle/pbp02`: clean. Facts checked by reading the repo. No test suite (documents only).

Self-check against the brief:
- Each of the 5 old majors is marked fixed or still open, with doc line numbers: the report's "five old majors" table.
- The whole diff against main is reviewed: the report names the files and the commits (`2dc3654`, `b9c9c8f`, `83cd3a8`, `367a68f`, `fb75b0d`, `9a83e4a`, `08e5b35`).
- The report has the required lines and the counts match: 1 major + 19 minor + 6 low = 26 tagged lines.
- Round 1 earned: checked in the report's first table (yes).
- Report and hand-over committed and pushed to this branch.

Known limits: I read doc 20 on `main` (it has merged), not on `oracle/pex02`. I did not re-read the whole privacy pack, only the privacy notice. Finding 1 rests on the field-provenance rule that a venue's answer wins a place field; if family 4 is meant to read only non-venue sources, one sentence in the doc settles it.

What is left: a fix round for finding 1 (and the minors), then round 2. Report to doc 20's owner: `price.under_budget` on `for: plan` cards shows the lowest member's private cap (finding 5).

## Founder said

nothing
