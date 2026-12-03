Status: finished
Model and effort I ran as: fable, high
What I did: Reviewed the fix1 diff on `oracle/pex04` (ca52feda to 559d82a5, merged as 1a559493). Recounted the
69 rows, attacked the feed rule with made-up rows, read robots.txt for all 69 hosts and checked 35 rows live,
logged out. Report: `.review/pex04-r2.md`. Report only; nothing in the work was changed.
Verdict: fix needed (Round 2; Findings 8; Blockers 0; Majors 1; Tests: pass)
Tests run and result:
- `timeout 900 python3 ops/tools/opscheck.py validate`: pass
  `OK: 9 data files checked, 0 problem(s)`
- `timeout 900 python3 -m pytest ops/tools/tests/test_opscheck.py -q`: pass
  `27 passed in 0.05s`
What is left or risky:
- The one major: lines 60 and 70 of `ops/sources/event-feeds.csv` (Business Today, Ghafla) say robots.txt
  "allowed", but each site's robots.txt bars the feed address (`Disallow: */feed/`). Fix: drop both rows (67 remain;
  README becomes 67 sources, 55 RSS, 46 press leads) or set them to `disallowed`. Then one targeted check.
- Round 1's blocker and both majors are fixed.
- pex11 reaches 40 sources. Its "15 or more yield an item" holds only if a press article counts as an item: event
  rows alone gave 10 with an entry and 6 or 7 with a current one. Someone should say so in pex11's brief.
- Seven rows refused or challenged a plain client today (lines 9, 11, 13, 16, 17, 56, 62). I did not work round it.
- Merge check, read only: `oracle/pex04` merges into `main` (7cf1cff0) with no conflict. Fix first, then merge.
- The seven minors and one low can go to OPEN-ITEMS.md.

## Founder said
- 2026-12-03 15:41 UTC, typed in this session (it reads as a kit check; I cannot tell who sent it): "Kit check: no
  new commit on your branch for 10 minutes. Push your work and your hand-over now (Status: finished or blocked),
  then, if your brief has a Next: list, go on with its next item."
  What I changed because of it: I pushed the report and this hand-over at once. The brief has no "Next:" list, so
  the work ends here.
