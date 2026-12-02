# Hand-over: g3disc rev3 (review round 3)

Status: finished
Model and effort I ran as: opus, high
Branch: claude/g3disc-rev3-a1-gdt7un
What I did: Reviewed the round 3 fix diff on `oracle/g3disc` (c2a519d..a33b266, commit 00bd0ca) against the round 1 and 2 findings and the brief's Done-when. Report: `.review/g3disc-r3.md`.
Files changed: .review/g3disc-r3.md, .handover/g3disc-rev3.md

Result: Round 3, 7 findings: 0 blockers, 2 majors, 2 minors, 3 lows. Tests: pass. Verdict: fix needed.
- Major 1: the menu shows "6 not confirmed" in the banner and "1 not confirmed" in the hidden count. So for a user with a Severe peanut allergy, 5 unconfirmed dishes still show (screens-discover.js:297-298).
- Major 2: round 3 was not fully earned. Fix2 ran no lint, pasted no raw output and did not look at the menu shots.
- Round 2's filters major is fixed (seen in light and dark). Round 1's majors are still fixed.

Checks I ran: node --test on the new test (2 pass). On @tonightly/tests: eslint, tsc and vitest (23 pass). node --check. check-kit (0). Playwright on all 38 discover ids × 2 themes (no errors). Every data-go target is a known screen. I looked at the filters and menu shots in both themes, at the top and the end of the page.
Not run: the full turbo run across the repo (the branch changes only the prototype and the tests package). The board render.

Next (decision 144): round 3 of a large build found majors, so Nilay is told. Each major gets one fix and one targeted check (`.review/g3disc-c1.md`).

## Founder said

nothing
