Status: finished
Model and effort I ran as: opus, high

What I did: reviewed oracle/plrate against c65455dd5 (round 1), to the build brief's goal, Done-when and rules. Ran typecheck, lint, tests (default and ratings configs) and builds for ranking, ui-web and ui-native through the heavy gate: all pass. Report: `.review/plrate-r1.md`.

Result: Round 1, Findings 10, Blockers 0, Majors 0, Tests: pass, Verdict: minors only.
Round 1 was earned: Done-when with tests, pasted test output, and a self-check with known limits are all there.

What is left or risky:
- Finding 1: ratings by source is built but not wired into any route, page or card. The goal is not visible to users until a wiring part runs (API `outside` field, phone and web place pages, cards, index re-exports, gallery). That part should also fix finding 2: the new tests are outside each package's default test run.
- Finding 3 needs a call from Nilay or design: should the card's vendor rating say "via third-party data" (data plan 08) or stay short (KIT `srcRating`)?

## Founder said
nothing
