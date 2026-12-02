# Hand-over: p5kit rev2 (review round 2)

Status: finished
Model: opus (claude-opus-5-5), effort: high
Branch: claude/p5kit-rev2-a1-cpzccw (base 2e8595f, oracle/p5kit)

## Result
Round 2. Findings: 6 (blockers 0, majors 0, minors 5, low 1). Tests: pass. Verdict: minors only.
The full report is in `.review/p5kit-r2.md`.

- Round-1 major 1 (web Sheet focus on re-render): fixed, tested, and it held under my probes.
- Round-1 major 2 (Take card hides its parts from screen readers): fixed in web and native. Its smaller plan-card and photo-card part is still open (finding 1, minor).
- New minors: the web sheet has no focus trap; one Esc closes stacked sheets; the native sheet's haptic replays on re-render with an inline engine.
- Round-1 minors 3 to 13 are still open; they should go to OPEN-ITEMS.md.

## What I ran
typecheck, lint and test for tokens (9 passed), ui-native (495) and ui-web (444). I reverted the fix to confirm the new tests fail without it. apps/mobile: typecheck and 395 tests pass. Probe tests were run once and deleted. No CI.

## Notes for the orchestrator
- apps/web fails its typecheck (`@tonightly/payments` not found) and one venue upload test (a 410 against the real clock). This branch does not touch apps/ or services/, so this is not from p5kit, but someone should look.
- The merge commits still name `claude/...` branches. Round 1 already raised this (CLAUDE.md rule 8, decision 146).

## Founder said

(nothing)
