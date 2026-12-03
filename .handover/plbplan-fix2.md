Status: finished
Model and effort I ran as: sonnet, medium
What I did: Fixed the three places where two rows changed one file and nothing ordered them: `opscheck.py` (pex05, pbp19), the five model call sites (pbp82), and the web Ask folder (pbp70).
I wrote a throwaway check script outside the repo. It reads the row table (ids, Owns, After). It reports missing ids, cycles, and shared paths with no After path (wave 6 left out).
Files changed: plan/PLANSY-BUILD-PLAN-2026-12-03.md, .handover/plbplan-fix2.md
Wiring files touched: none

Tests run and result:
- Check script, before the edits: rows 191, missing ids 0, cycles 0, unordered shared paths 0. This is expected: the three files were not named in Owns, so the script could not see the pairs.
- Check script, after the edits (files now named): rows 191, missing ids 0, cycles 0, unordered shared paths 0.
- `python3 ops/tools/opscheck.py validate`: pass ("OK: 8 data files checked, 0 problem(s)").
- grep for claude/anthropic on the added lines: nothing.
- By-name check of the three places, from the table:
  - `ops/tools/opscheck.py`: pex04 (After none) -> pex05 (pex02, pex04 merged) -> pbp19 (pex04 merged, pex05 merged) -> pex17 (pex04 merged, pex16, pbp19). `test_opscheck.py`: pex05 -> pbp19.
  - `booking/reply.ts`: pbp81 -> pbp91 (After pbp81) -> pbp82 (After pbp81, pbp91) -> pbp83 (After pbp82, pbp91). `classify.ts` and `extract.ts`: pbp82 -> pbp83. `plan/manager.ts`: pbp82 -> pbp85 -> pbp65; pbp84 owns the `plan/` and `booking/` folders and comes after pbp83, which comes after pbp82. `review/helper.ts`: only pbp82 owns it. The `finder/` folder: pex44 -> pbp74 -> pbp82.
  - Web Ask folder: pex42 -> pex43 -> pbp61 -> pbp70 (After now includes pbp61). `apps/web/app/(consumer)/plans/`: only pbp70 owns it.

Self-check against the brief:
- pex05 Owns names `opscheck.py` and its test: yes (line 775). pbp19 After is "pex04 merged, pex05 merged": yes. In-flight table line (757) names `pex05`: yes.
- pbp82 names its five call-site files and has an After path to or from every other row that owns one: yes, chains above (pbp81, pbp91, pbp83, pbp85, pbp84, pbp65).
- pbp70 names `apps/web/app/(consumer)/ask/` and `.../plans/` and is after pbp61, which is after pex43: yes.
- No missing id, no cycle, no unordered shared path outside wave 6: script output above.
- Counts and statements: READY stays 10 (no READY row is pex05, pex04 or pbp19). pbp19's status now names both merges. pbp82's status now says "then pbp81 and pbp91". Line 741 now says "pex04 and pex05 merges". The rows held on a decision and the wave sizes did not move. The plan has no longest-chain statement.
- No file outside the list changed: only the plan and this hand-over.

Known limits:
- The check script finds shared paths by text match on the backticked paths in Owns. Rows that name a file only in words stay invisible to it.
- I chose `apps/web/app/(consumer)/plans/` as the web place for pbp70's "Why this place" row. The plan did not name the web booking folder, so a reviewer may want to confirm it.
- New waits, all on rows in wave 1 or 4 and none on a held row: pex05 now waits for the pex04 merge (needed: both change `opscheck.py`, and the report's fix left them unordered). pbp82 now waits for pbp81 and pbp91. pbp70 now waits for pbp61.

What is left or risky:
- Findings 2 to 6 of `.review/plbplan-r2.md` (minors and lows) are out of scope and left as they were.
- If pex05's fix branch merges before pex04, that is a plan order change for Nilay; the plan now says `pex04` first.

## Founder said
nothing
