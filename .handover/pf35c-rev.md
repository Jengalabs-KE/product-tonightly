# pf35c-rev: first review of PF35C

Status: finished

Model: opus. Effort: high (as named in the brief).
Branch: the one this session was assigned. Only `.review/pf35c-r1.md` and this file changed.
Reviewed: `origin/claude/product-tonightly-fix-6je0ka` at `074b2b11f`, merged locally with `origin/main` at `11a3e8cd5` (not pushed).

## Result

Blockers 0, majors 0, minors 2. Tests: pass. Ready to land.

1. Minor: the F1 journey case is still named "KNOWN FAULT F1", but it is fixed.
2. Minor, there before this branch: the last sign-up button says "Go to Today" and now goes to New plan.

## Tests run

- Web: `Test Files  148 passed (148)`, `Tests  2273 passed (2273)`. An earlier run on a busy machine had 1 failure in `pf27fix.test.tsx`, which passed every time after.
- `tests/`: `Test Files  1 failed | 25 passed (26)`, `Tests  1 failed | 393 passed | 4 expected fail | 48 todo (446)`. Main has the same failure (`visible-name`).
- Journey: `16 passed (1.8m)`.
- My own 10 browser cases (not committed): all pass on the branch. 8 passed in the first run. The other 2 had mistakes in my script and passed once I fixed it: `2 passed (38.4s)`. 6 were also run on main: `4 failed`, `2 passed (42.3s)`, the 4 with the old fault.
- Type checks: web passes; `tests/` has the same 5 errors as main, all in `services/agents`. Lint passes in both.
- First screens: all under 300 KB, biggest `/me` at 298.0 KB, the same as main.

## Done when

- Hand-over read: yes. The brief it names is not in the repository, so I used the hand-over's own "Done when" list.
- Reviewed on a local merge with main, not pushed: yes.
- Sign-in tested hardest: yes, in a real browser.
- All tests of each package it changes, type checks, first-screen check: yes.
- Report in `.review/pf35c-r1.md` with counts and the tests line at the top: yes.

## Known limits

- `/plans/ask` is switched off in the journey build and was not opened. The phone app was not checked.
- `scripts/db-start.sh` fails when Docker has no `supabase_network_tonightly` network yet. I made the network by hand, as the builder did. The script is not changed.
- The assigned branch names carry a vendor name, against the repository rule. The orchestrator should rename them when landing.

## What is left

Nothing for this review. The two minors are for the orchestrator to place.
