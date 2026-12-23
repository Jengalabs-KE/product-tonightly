# pf35e-rev: review of the web plan pages for guests and picks

Status: finished

Model: the one named in the brief. Effort: high, as the brief set it.
Reviewed: `origin/claude/web-plan-guest-join-pick-qp1gm6` at `7ac029ab5`, merged locally with `origin/main` at `11a3e8cd5` (clean, not pushed).

**Result: 0 blockers, 1 major, 5 minors. Not ready to land yet.** The report is `.review/pf35e-r1.md`.

- Guests join and pick safely, and nothing private shows.
- The major: on a default plan, friends are told to "Pitch a spot and vote", which the plan refuses. Four small lines fix most of it. I tried them, then took them out.

## What changed

Only `.review/pf35e-r1.md` and this file. No product code.

## Tests run (on the local merge)

```
API, part 1:  Test Files  47 passed (47)     Tests  564 passed | 1 expected fail (565)
API, part 2:  Test Files  46 passed (46)     Tests  547 passed | 9 expected fail (556)
API, part 3:  Test Files  46 passed (46)     Tests  628 passed (628)
Web, run 1:   Test Files  1 failed | 146 passed (147)     Tests  1 failed | 2254 passed (2255)
Web, run 2:   Test Files  147 passed (147)   Tests  2255 passed (2255)
tests/:       Test Files  1 failed | 25 passed (26)
              Tests  1 failed | 393 passed | 4 expected fail | 48 todo (446)
Journey:      17 passed (1.8m)               (its 16, and one probe of mine, not committed)
Browser f04-group-plan:  7 passed (24.2s)
Browser guest pages:     64 passed (39.8s)
First-screen check:      First screens: 63 measured, 0 over 300.0 KB; biggest /me at 298.0 KB.
```

- The web failure in run 1 is `pf27fix.test.tsx`. It is unsteady, and it fails on `main` too.
- The first run of `tests/` also had a 5-second timeout in `plmin1-fix1.test.ts` while the machine was busy. It passed in both later runs.
- The `tests/` failure is `visible-name.test.ts`. It fails the same way on `main`.
- Type checks: web and API clean. `tests` has 5 errors, the same count and files on `main`.
- Lint: web, API and `tests` clean.

## Done when

- Read the pf35e hand-over and the task it names: yes. There is no separate brief for pf35e in the repository, so I used its hand-over, journey fault F8 and decision 36.
- Merged locally with main, not pushed: yes. It is not built on pf20.
- Guests join and vote safely, nothing private shown: yes, checked in the API and in a browser.
- All tests of each changed package, type checks, first-screen check: yes, above.
- No steps to abuse anything in the report: yes.
- Report only, with counts and "Tests:" at the top: yes.

## Known limits

- Not run: the consumer browser files `f02`, `f03`, `lowend` and `weight`, and a real phone.
- The assigned branch's name breaks the naming rule in the repository rules. The brief said to push only there, so I did.

## What is left

- A fix session for finding 1, then a second check.
- For the orchestrator: the phone still starts on "Vote together", which decision 36 does not want.
