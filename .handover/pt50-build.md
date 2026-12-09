Status: blocked
Model and effort I ran as: opus, medium
What I did: checked the Needs list before any build work. Two notes under Needs fail, so I built nothing.
Files changed: .handover/pt50-build.md only
Wiring files touched: none
Tests run and result: none (no code changed)
Sizes before and after: not measured (blocked before Step 2)
Database tests owed: none
Self-check against the brief: no "Done when" line is met; the part stopped at Step 1 as the brief says.
Known limits: not applicable
What is left or risky: the whole build (Steps 2 to 5) is still to do, once the base is fixed. This includes the
  test on a cheap Android phone, which is owed to a person.

Blocked on (only if blocked):
1. No screens built from prototype v3 on main. `origin/main` (b86e9f51 "Land pv3") holds prototype v3 as a design
   only: `design/prototype-v3/` (HTML, JS, art, shots). Nothing in `apps/` or `packages/` names it
   (`git grep -i "prototype-v3\|prototype v3" origin/main -- apps packages` finds nothing), and no commit lands a
   Today, Explore or UI kit rebuilt from v3. The brief says to measure and change the screens as rebuilt from v3,
   so the work cannot start until those screens are on main.
2. The base is out of date. This branch and `oracle/pt50` start at 9c124f40. That is 1190 commits behind
   `origin/main` (b86e9f51), and 103 files under `apps/` and `packages/` differ. `oracle/pt50` must be brought up to
   main before this part runs again.
   Where I looked: `git log 9c124f4..origin/main`, `git merge-base --is-ancestor origin/main HEAD` (not an ancestor),
   `git show --stat b86e9f51`, `git diff --stat HEAD origin/main -- apps packages`.
The three needed files exist on this branch: apps/mobile/src/features/settings/lowData.ts,
apps/mobile/src/features/explore/hub/lowData.ts, apps/web/next.config.ts.

## Founder said
nothing
