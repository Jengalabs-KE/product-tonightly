# Hand-over: pxstale-c2 (round 2 check of the first fix)

Status: finished
Model and effort: opus, high
Branch: `claude/pxstale-c2-review-2ns4hy`
Checked: `claude/pxstale-fix1-7wp71g` at `21d7d8b0e`, merged locally with `origin/main` at `4fd225be1` (merge not pushed)

## Result

Blockers 0, majors 1, minors 2. Tests: pass. Full report: `.review/pxstale-c2.md`.

- Round 1's major is closed in all five rows of its table.
- One major is left, and it is on main too, not made by the fix. When the organiser confirms an earlier time (a button on the web and the phone), the closing time can land in the past. No timer is set, and the plan stays open for good. Nobody is told.
- Minor, new here: a plan that locks as its vote closes has no second try, so three rare steps leave it open.
- Minor, new here: an older plan can say "Decided after the extra time" when there was none.

## What changed

Only `.review/pxstale-c2.md` and this file. No code.

## Tests run

On the merged code, real database, 139 migrations. The whole API suite, in three parts:

- `Test Files  47 passed (47)`, `Tests  564 passed | 1 expected fail (565)`
- `Test Files  47 passed (47)`, `Tests  561 passed | 9 expected fail (570)`
- `Test Files  46 passed (46)`, `Tests  635 passed (635)`

Others:

- Huddle engine: `Test Files  20 passed (20)`, `Tests  270 passed (270)`
- Notify policy and templates: `Test Files  2 passed (2)`, `Tests  118 passed (118)`
- Takes module: `Test Files  11 passed (11)`, `Tests  143 passed (143)`
- Ask module: `Tests  1 failed | 116 passed (117)`. The same test fails on main
- WhatsApp module: `Tests  2 failed | 71 passed (73)`, then `Tests  1 failed | 72 passed (73)`. The same two tests fail on main
- Freshness, editorial, advisory, consents, seen, WhatsApp offline: all passed

Type checks of the API, the engine and the phone app: clean. Lint of the changed folders and tests: clean.

## Done when

- Is the major closed in every case of the review's table: checked, yes.
- Can a plan still stay open for good: checked, yes, in the ways above.
- Can a plan be announced in a misleading way: checked. Not by "It's on". One wrong line on older plans.
- Did the fix break anything: checked. No test broke. One rare step that worked on main no longer does (finding 2).
- All API tests and type checks run: done.
- Report with counts and "Tests:" at the top: done.

## Known limits

- Time passing was simulated by moving a plan's times back, not by waiting.
- The screens were read, not clicked. Every case was run through the API calls they make.
- The smallest fix for finding 1 was tried in a scratch copy only and is not pushed.
- Web and phone tests were not run: no code there changed.
- The branch name was given to this session. It names the vendor, which CLAUDE.md says to avoid.

## Left

- Fix finding 1, with a test for confirming an earlier time. The same change covers most of finding 2. Then a short check of both.
- Nilay: his yes on locking when voting closes, with no 15 minutes for the organiser, is still not recorded.
