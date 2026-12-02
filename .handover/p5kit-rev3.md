# Hand-over: p5kit-rev3 (review round 3)

Status: finished
Model: opus, effort: high

What I did: reviewed part ui2 (play and rewards, decision 43) only: the diff a1737fb..aa995bc on oracle/p5kit. The report is `.review/p5kit-r3.md`.

Result: 9 findings: 0 blockers, 1 major, 7 minors, 1 low. Verdict: fix needed. Tests: pass.
- Major: `reactionLine` (play.ts:158, both kits) says "1 person found this yummy" whenever there is no first name, whatever the count. ReactionSummary with no visible people and 12 reactions shows 1. That breaks "real counts only".
- Minors:
  - the drop reveal, the new-from-friends pill and rank up never play their motion when the part appears;
  - the native Pop replays on the wrong icon, and fades on mount for Reduce Motion users;
  - the rigid, soft and rank-up haptics are documented but never played;
  - ReactionBar drops a tap when the reactions array is new;
  - the crew board row labels are not spoken;
  - the challenge and level buttons hide their content from screen readers;
  - the in-app Reduce Motion switch does not stop the Stamp ring spin.
- Round-1 majors (sheet focus, Take card name) are still fixed; ui2 does not touch those files, and their tests pass.

Checks run (cloud container): tokens, ui-native and ui-web typecheck, lint and test all exit 0 (11, 668 and 615 tests pass). The ui-web build exits 0. The probe tests were run once and deleted. No CI, no workflow, no `main` change.

Next: a fix part for finding 1, plus any minors Nilay wants in it. Then one targeted check or round as decision 144 allows. The minors go to OPEN-ITEMS.md if not fixed.

## Founder said

(nothing in this session)
