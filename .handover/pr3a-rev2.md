# Hand-over: pr3a, review round 2

Status: finished
Model: opus. Effort: high.
Branch: claude/pr3a-rev2-a1-hesxd5
Started 03:06 UTC, finished 03:17 UTC, 9 Dec 2026.

## What I did

Reviewed the pr3a fix round on `oracle/pr3a`: the fix diff only (`git diff 34fb2362 oracle/pr3a`, shots excluded). Report: `.review/pr3a-r2.md`.
- A verdict on each of round 1's majors 1 to 12, in a 12-row table.
- Walked every major by tapping the visible control on top, at 390 by 844, in light and dark (47 walks), plus 11 attack walks in light and 24 regression walks in light and dark.
- Dumped every link on all 161 screens and searched paths between them.
- Ran `shoot.py` and `check.py` on a `git archive` copy in my scratch folder, never in the checkout. No shots were re-taken in the repo.

## Result

Round: 2. Findings: 15. Blockers: 0. Majors: 9. Minors: 5. Lows: 1. Tests: pass. Verdict: fix needed.

Round 1's majors: 1 fixed, 7 fixed (entry only), 9 fixed for R3a. Partly fixed: 2, 3, 4, 8, 11, 12 (pv3 to fix: findings 1 to 6). Still open with other owners: 5 (the 3.4 and 3.5 sessions), 6 (the 3.5 session), 10 (orchestrator, with Nilay's answer on where bill split lives): findings 7 to 9.

For the orchestrator: findings 7, 8 and 9 are majors that pr3a cannot fix. They stay open until rows 3.4 and 3.5 draw their screens, and Nilay answers on square up. Either close R3a's "decide and book", "Tilly" and "square up" journeys on that work, or take them out of R3a's list. Findings 1 to 6 are pv3's and need the one targeted check (decision 144).

Landing risk: `design/prototype-v3/` on `origin/main` has not changed since b99220edb09980785c84836174397d82fb1609e5 (`git log b99220ed..origin/main -- design/prototype-v3/` prints nothing).

## Test output (last lines)

`timeout 900 python3 <copy>/design/prototype-v3/shoot.py`: exit 0.
```
tilly-entry-dark.png
322 shots for 161 screens
```

`timeout 900 python3 <copy>/design/prototype-v3/check.py`: exit 0.
```
journey ok to tap: Health facts have their own yes (3 screens)
161 screens, 322 shots expected, 13 art files used
PASS
```

## Files

- `.review/pr3a-r2.md` (new)
- `.handover/pr3a-rev2.md` (new)

No other file changed. Nothing was fixed (report only). No GitHub Actions run.

## Founder said

(nothing)
