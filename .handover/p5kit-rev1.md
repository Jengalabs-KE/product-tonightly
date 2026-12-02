# Hand-over: p5kit, part rev1 (review round 1)

Status: finished
Model: Opus 5.5 (claude-opus-5-5), effort: high
Branch: claude/p5kit-rev1-a1-mtjjqa (assigned by the orchestrator)
Reviewed: origin/oracle/p5kit at 07d56b4 against main at 1788b1b (git diff 1788b1b...07d56b4, 45 files)

## Result
Round: 1. Findings: 13 (blockers 0, majors 2, minors 9, low 2). Tests: pass. Verdict: fix needed.
The full report is in `.review/p5kit-r1.md`.

Majors:
1. Web Sheet: focus leaves a field in the sheet on every parent re-render, because the effect depends on `onClose` (ui-web structure.tsx:144). Shown with a probe test.
2. Take card, both kits: the whole card is one button whose `aria-label` hides the review text, rating and criteria from screen readers (ui-web cards.tsx:148, ui-native cards.tsx:170).

## What I ran
typecheck, lint and test for packages/tokens (9 passed), ui-native (494 passed) and ui-web (441 passed); the ui-web build; token regeneration with no diff. Throwaway probe tests were run once and deleted. No CI. Nothing outside `.review/p5kit-r1.md` and this file was changed.

## Notes for the orchestrator
- I could not read the build brief's "Done when" (it is not in this repo). I judged round 1 as earned from the builder's self-check, which names a test for each item.
- This branch and the builder's branch both start with `claude/`, and the merge commit "Merge claude/p5kit-ui1-..." names the vendor. CLAUDE.md rule 8 and decision 146 say branch names and commits must not. The names come from the orchestrator, not the builder, so they are not in the findings; please check the naming.

## Founder said

(nothing)
