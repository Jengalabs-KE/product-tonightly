Status: finished
Model and effort I ran as: sonnet, medium
What I did: Merged origin/main (clean). Read the newest review (.review/g4plan-r3.md, 2 majors, 0 blockers; no g4plan-c* file exists). Both majors were already fixed by the fix3 part (already on this branch); I re-ran its tests and made no code change.
Files changed: .handover/g4plan-fixf.md only

| Finding (r3) | State | Test |
| --- | --- | --- |
| 1 major: Can't buttons open the Kiko sheet | Fixed in fix3: plCantSheet(behind, place); vote-cant = Lantern House, vote-cant-saffron = Saffron Yard (screens-plan.js:189, :207-208, :241, :254-255) | g4plan-fix3.sh "every Can't button on a vote card goes to a sheet for its own place": pass |
| 2 major: deciding draws removed Kiko | Fixed in fix3: deciding draws two live places | g4plan-fix3.sh "deciding lists no removed place", "deciding draws two cards": pass |
| 3-6 minors | Fixed in fix3 | g4plan-fix3.sh: pass |
| 7 low: model | Not mine to change | none |

Tests run and result (Mac lane: run directly, no heavy gate path here; prototype-only, no package touched, so no turbo lint/typecheck applies):
- bash tests/prototype/g4plan-fix3.sh: all 8 pass
- bash tests/prototype/g4plan-fix2.sh: all 8 pass (last lines: "pass  deciding: Counting line uses t-2")
Self-check against the brief:
- Each blocker and major has a fix and a test: table above (both majors fixed by fix3, tests pass now on the merged tree).
- No file outside the list changed: only this hand-over differs from the merge base of my branch.
- Hand-over says finished and is pushed.
Known limits: I did not re-shoot screens; the Playwright board and scrolled vote-list shot were not re-run. No newer review than r3 exists, so a targeted check has not yet confirmed fix3. Board screen count is 113, anything quoting 112 is stale.
What is left or risky: Round 2 minors 3-19 stay in OPEN-ITEMS.md.

## Founder said
nothing
