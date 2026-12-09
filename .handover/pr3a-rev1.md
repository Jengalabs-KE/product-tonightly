# Hand-over: pr3a, round 1 (UX review of prototype v3)

Status: finished
Model: opus. Effort: high.
Branch: claude/pr3a-rev1-a1-mnk6q0
Reviewed: `design/prototype-v3/` on `origin/main` at `b86e9f51407bf606acdf9848c701dcf08ddada7c`, walked on a copy in `/tmp/v3`.

## What I did

- Step 0: pushed this hand-over as `Status: started`.
- Checked that round 1 was earned: the pv3 builder's hand-over has test output, a self-check and known limits (yes).
- Clicked every R3a journey in headless Chromium at 390 by 844 (57 walks, the main ones again in dark), and read every link on all 113 screens.
- Ran `shoot.py` (226 shots, exit 0) and `check.py` (PASS, exit 0), each under `timeout 900`, on the copy only.
- Wrote `.review/pr3a-r1.md`: a journey table, 30 findings (0 blockers, 12 majors, 16 minors, 2 lows), each with a place, a fix and an owner.

## Result

Round: 1. Tests: pass. Verdict: fix needed.

The majors, in short: voting opens before pitching closes (1); the group of 12 ends in the group of 6's vote and the group of 3 is not drawn (2); Simply decide's "Pick myself" turns the plan into a vote (3); a no-account organiser cannot open their own plan (4); organiser confirm or override (3.4) and booking status (3.5) are not drawn (5); Tilly is not drawn (6); guests cannot ask Tilly (7); on the night a friend's "Yes" opens the organiser's table change (8); getting home and square up are not drawn (9, 10); the promised "turn it off in Me, Privacy" does not exist (11); no late-guest state (12).

Owners: most findings go to pv3. Finding 5 goes to the 3.4 and 3.5 sessions. Findings 9 and 10 need the orchestrator to name an owner (T42 and T40 were not in the pv3 brief).

## Files changed

- `.review/pr3a-r1.md` (new)
- `.handover/pr3a-rev1.md` (new)

## Founder said

(nothing)
