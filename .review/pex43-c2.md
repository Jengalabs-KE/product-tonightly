# pex43 check 2: the fix after review round 2 (part fix2)

Draft, written from reading the fix. Tests not run yet; this report is updated after the run.

Check: 2
Fixed: 1
Still open: 0
Tests: (not run yet)

Scope: `.review/pex43-r2.md` finding 1, and `git diff a2843cee 33434d3f -- apps/` only.

1. Lines 27, 37, 43, 52 against the real page and wording: all four can now pass (details to follow).
2. Check time on every card: yes, once, from the card's own `freshness.checkedAt`.
3. Rest of F-2, weight, lowend-layout: unaffected.
4. Unit tests: to be run with and without the AskCard change.
5. Typecheck: to be run.
