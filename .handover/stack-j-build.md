# stack-j-build

Status: finished

Ran as: the model and effort the brief set (effort high). The name is left out, so that no vendor name goes into the repository. No helpers.

Base: `origin/main` at `9da3f1079`. Kind: build-plus.

## Result

All four pieces are in, one squashed commit each, in the order given. The full record is `.handover/stack-j.md`: clashes, every count, what was not run and the verdict.

**Verdict: ready for the merge session.**

## Founder said

Nothing typed in this session, apart from the brief.

## What changed

- Four pieces, then one commit: status and these notes.
- One clash, in `STATUS.md`. Every entry was kept.
- One database step, `20261224080000`, made safe to run twice.

## Tests run

```
pgTAP, all                 76 files, 5871 ok, 0 not ok
API contract, half 1       Test Files  44 passed (44)   Tests  585 passed (585)
API contract, half 2       Test Files  44 passed (44)   Tests  618 passed (618)
API top level, guests      Test Files  38 passed (38)   Tests  512 passed (512)
API integration, scenarios Test Files  24 passed (24)   Tests  268 passed | 9 expected fail (277)
API ask                    Test Files  19 passed (19)   Tests  179 passed (179)
API advisory               Test Files  3 passed (3)     Tests  39 passed (39)
API takes                  Test Files  11 passed (11)   Tests  154 passed (154)
Ranking, unit              Test Files  20 passed (20)   Tests  380 passed (380)
Ranking, database          Test Files  10 passed (10)   Tests  140 passed (140)
Ranking, SQL               total 299 checks, 0 failed, 0 files with problems
Notices, unit              Test Files  18 passed (18)   Tests  292 passed (292)
Notices, database          Test Files  9 passed (9)     Tests  126 passed (126)
Agents, changed parts      Test Files  8 passed (8)     Tests  332 passed (332)
Importers                  1166 passed
Web, changed parts         Test Files  143 passed (143) Tests  2079 passed (2079)
Web first-screen check     67 measured, 0 over 300.0 KB; plan page 298.8 KB
Phone, group 1             Test Files  56 passed (56)   Tests  919 passed (919)
Phone, group 2             Test Files  2 failed | 48 passed (50)
                           Tests  2 failed | 792 passed | 2 skipped (796)
Phone, group 2 again,      Test Files  30 passed (30)   Tests  526 passed (526)
  without plan and search  Test Files  1 failed | 29 passed (30)  Tests  1 failed | 525 passed (526)
  the same on main         Test Files  29 passed (29)   Tests  508 passed (508), twice
Phone, real API            Test Files  2 passed (2)     Tests  7 passed (7)
Contracts                  Test Files  30 passed (30)   Tests  378 passed (378)
Core / tokens              Tests  6 passed (6) / Tests  22 passed (22)
Unit                       Test Files  19 passed (19)   Tests  172 passed (172)
Shared parts, web          Test Files  31 passed (31)   Tests  1405 passed (1405)
Shared parts, phone        Test Files  27 passed (27)   Tests  1367 passed (1367)
Website                    tests 39, pass 39, fail 0
Type checks                no errors
Lint                       no errors in changed files
```

The three phone failures are three different tests, each failing once on a busy machine and passing in every other run. Details in `.handover/stack-j.md`.

## Done when

- One squashed commit for each piece, in the order given: yes.
- Piece 1 with only the commit words given, and no report file: yes.
- Only each branch's own changes: yes, compared file by file.
- Database step after main's last, safe to run twice: yes. Repeat runs on a filled database changed no place or event.
- Role and data-label on the privacy pages: kept. No piece touches those pages, and `app-privacy` passes.
- Every clash settled and listed: yes, in `.handover/stack-j.md`.
- Every `STATUS.md` and `docs/OPEN-ITEMS.md` entry kept: yes, compared line by line.
- No model or vendor names in commit messages or notes: yes.
- Parties and other switches unchanged, nothing loaded: yes.
- Tests, with database tests: yes, by the "just the diff" rule.
- Failures main also has: two, the WhatsApp service build and one lint line in the importers.
- `.handover/stack-j.md` with a verdict: yes.

## Known limits

- It is not shown that main fails the three phone tests too. Neither side failed again when run side by side.
- The importers ran in a local Python 3.13, not in their 3.12 container: its build could not reach the package index from here.
- Not tried on a phone or in a browser.
- `turbo` does not start here, so packages were built with `pnpm` directly.
- The branch name was given to this session. It names a vendor, so rename it when it lands.

## What is left

1. Land this: database first, then API and notices, then web, website and phone.
2. The points under "To know at landing" in `.handover/stack-j.md`.
