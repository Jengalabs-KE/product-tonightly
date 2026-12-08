Status: blocked
Model and effort I ran as: opus, medium
What I did: checked every item under Needs; two are missing, so I built nothing. Waits for pv3.
Files changed: .handover/pdub-build.md
Wiring files touched: none
Tests run and result: none (no design folder built; shoot.py and check.py do not exist yet). `git diff --name-only origin/oracle/pdub...HEAD` prints only `.handover/pdub-build.md`.
Self-check against the brief: not reached; blocked at Step 1.
Left for Fable: B3, M-Pesa for Plus (design only)
Known limits: none built
What is left or risky: the whole part (Steps 2 to 6) once pv3 and the P3 design inputs reach main or oracle/pv3.
Blocked on (only if blocked):
- Waits for pv3. `design/prototype-v3/index.html` is not on `origin/main` and not on `origin/oracle/pv3` (checked with `git ls-tree` after `git fetch origin`, 8 Dec 2026). `origin/oracle/pv3` tip is 9c124f40 and has no `design/prototype-v3/` and no `.handover/pv3-build.md`. The files exist only on `origin/claude/pv3-build-a1-smezeb`, whose `.handover/pv3-build.md` says `Status: started`, so it is not finished either.
- `plan/20-p3-design-inputs.md` is not on `origin/main` (`git show origin/main:plan/20-p3-design-inputs.md` fails). It exists on `origin/oracle/pdin3` only (commit 0a77c059), so pdin3 has not reached main yet.
- Present and fine: `plan/19-sprint-plan-2026-12-08.md`, `design/prototype-v2/KIT.md`, `brand/v2/tokens.json`, Chromium with Playwright.
- To unblock: merge pv3 (with a finished hand-over) into `oracle/pv3` or `main`, and pdin3 into `main`, then run this part again.

## Founder said
nothing
