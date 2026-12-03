# pbp03 review, round 1: hand-over

Status: finished
Model and effort: Opus 5.5 (claude-opus-5-5), high
Branch: oracle/pbp03-rev1-a1, from oracle/pbp03 at fa8e4801 (the tip when fetched)

What I did: reviewed `docs/product/22-habit-loop.md` against row `pbp03`, review row `pbp14` (plan section 5d, the privacy pack, repo #12, #21, #40) and the built code on main. Report: `.review/pbp03-r1.md`.

Result: 14 findings, 0 blockers, 3 majors. Verdict: fix needed.
- Major 1: the spec describes the alert budget wrongly. In the built code, any plan message that day blocks an alert, and the 5-a-week count includes plan messages. So the Thursday alert fails for an organiser who got "How was it?" that morning, and question 2 (5 or 3 a week) is asked without this.
- Major 2: the "never asked about personalisation counts as yes" fix is scoped to two `coalesce` calls. The `taste_profiles.personalisation` default (true) and `ranking.feed` also need it; the Thursday ideas are taste-ranked. It has no single owner and no beta gate.
- Major 3: C-NOT v2, which every alert needs, is written nowhere and no row owns it. There is also no rule for asking people who answered v1, and record-of-processing P17 is not updated.

What ran:
- Row-id check over the spec (scratch script): 37 ids cited, 1 not a queue row (`pui18`, a UI-plan id).
- Example lengths checked: 113, 35, 74 characters.
- No tests or typecheck: the diff is one document; no package changed. Named as not run in the report.

Not pushed: the run brief says commit only; the orchestrator reads this folder.

## Founder said

nothing
