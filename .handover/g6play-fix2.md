Status: finished
Model and effort I ran as: sonnet, medium
What I did: Fixed the only major (r2 #1): the drop hero and its ambient now both use the event's own photo key `jazz`, the same as Today, Explore and "Live music, twice". Added a unit test. No minors touched (brief: majors and blockers only).
Files changed: design/prototype-v2/screens-game.js (lines 136, 141), tests/unit/drop-photo.test.ts, .handover/g6play-fix2.md

| Finding | Change | Test |
| --- | --- | --- |
| r2 #1 major, drop hero photo wrong and ambient a third photo | line 136 `photoURL('kanzi'` -> `photoURL('jazz'`; line 141 `ph('sundowner'` -> `ph('jazz'` | tests/unit/drop-photo.test.ts: failed before (stash of the change), 1 passed after |

Tests run and result:
- vitest run unit/drop-photo.test.ts: pass (Tests 1 passed (1)); fails with the fix stashed
- shoot.py streak stamp-earned challenges crew-board drop reactions feed-live level: pass, 16 shots rendered, no error. I looked at drop-dark and drop-light only; I did not inspect the other 14 (they are untouched by this change).
- check-kit.sh --list: 0 hits for screens-game.js / styles-game.css (before and after; the listing only shows hits in screens-ios.js)
- chromium board dump: `grep -c 'class="fr '` printed 182 with --no-sandbox (it printed 0 without it, as the sandbox refuses in this container); no script error seen. The reviewer counted 218 frames, I did not reproduce that number, so this count is not a clean confirmation.
Self-check against the brief:
- Each blocker/major has a fix and test: only one major; table above.
- No file outside the list changed: git diff --stat shows screens-game.js and the test (tests/** is allowed) plus this hand-over. shots/ not committed.
- Hand-over says finished and is pushed.
Known limits: The `jazz` stand-in itself (a musician under a "LOUNGE" sign, found in round 1) is shared in photos.js; I may not edit it. Orchestrator may swap it. Minors 2-14 left open on purpose. Dark drop looks consistent now: warm ambient under a warm hero. Test needs vitest installed (not installed in this repo yet; I installed it with --no-save).
What is left or risky: minors 2-14 from .review/g6play-r2.md; a round 3 review will see them.

## Founder said
nothing
