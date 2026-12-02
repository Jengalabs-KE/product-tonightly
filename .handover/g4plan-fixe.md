Status: finished
Model and effort I ran as: sonnet, medium (as the brief set)
What I did: Merged origin/main. It already holds the fix3 commits (184f2e8) that fix both round 3 majors. I checked each against the code and tests and changed no product file.
Files changed: .handover/g4plan-fixe.md only

| Finding | State on this branch | Test |
| --- | --- | --- |
| r3 major 1: Can't buttons open the Kiko sheet | Fixed by fix3: each Can't opens a floor sheet naming its own place | g4plan-fix3.sh "every Can't button ... its own place", "no sheet names a removed place": pass |
| r3 major 2: deciding draws removed Kiko | Fixed by fix3: deciding draws the 2 live places | g4plan-fix3.sh "deciding lists no removed place", "deciding draws two cards": pass |
| r3 minors 3-6 | Fixed on the lines changed by fix3 | fix3 spacer, no-Keep-it, dead-cant asserts: pass |
| r3 low 7 (model) | Not a code fix; this part ran as sonnet, medium as the orchestrator set | none |

Tests run and result:
- bash tests/prototype/g4plan-fix3.sh: 8 pass, 0 fail (last lines: "pass dead cant count path gone from plVoters").
- bash tests/prototype/g4plan-fix2.sh: 8 pass (last line: "pass deciding: Counting line uses t-2").
- bash design/prototype-v2/check-kit.sh --list: 0 hits for screens-plan.js and styles-plan.css.
- Not re-run: shoot.py and the board count. No product file changed, and fix3 recorded them (board 226 = 2 x 113, 0 errors). No package touched, so no turbo lint/typecheck/test; heavy gate not needed.
Self-check against the brief:
- Each blocker and major has a fix and a test: table above (r3 has 0 blockers, 2 majors).
- No file outside the list changed: only .handover/g4plan-fixe.md is new on top of the merge.
- Hand-over written and committed (server: not pushed).
Known limits: I did not take new screenshots. The 3-place Can't-removes-a-place sheet is no longer shown (fix3 known limit). Anything quoting 112 screens is stale (now 113).
What is left or risky: nothing beyond the open round 2 minors in OPEN-ITEMS.md.

## Founder said
nothing
