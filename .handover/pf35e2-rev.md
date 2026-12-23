# pf35e2-rev hand-over

Status: finished

Model: the one named in the brief. Effort: high.

## What changed

Report only: `.review/pf35e2-r1.md` and this file. No product code changed.

Result: 0 blockers, 0 majors, 6 minors. Ready to land.

## Tests run

On `35847059a` merged locally with `origin/main` at `615c97d7366cdafc767cfe4fb15e5177a1fa3e29` (not pushed):

```
notify unit            Test Files  15 passed (15)            Tests  270 passed (270)
notify database        Test Files  8 passed (8)              Tests  104 passed (104)
notify SQL             total 27 checks, 0 failed, 0 files with problems
API, part 1 of 3       Test Files  48 passed (48)            Tests  603 passed | 1 expected fail (604)
API, part 2 of 3       Test Files  48 passed (48)            Tests  613 passed | 9 expected fail (622)
API, part 3 of 3       Test Files  47 passed (47)            Tests  652 passed (652)
API WhatsApp, database Test Files  6 failed | 2 passed (8)   Tests  9 failed | 64 passed (73)
API WhatsApp, offline  Test Files  3 passed | 1 skipped (4)  Tests  20 passed | 9 skipped (29)
```

Type check and lint: clean in both packages.

On `main` alone: API WhatsApp, database `Tests  9 failed | 64 passed (73)`, the same 9 by name.

## Done when

- **Read the pf35e2 hand-over:** yes.
- **Review the branch merged locally with `main`, merge not pushed:** yes. The branch already held the latest `main`.
- **All tests of each changed package (API and notify):** yes.
- **API WhatsApp tests and type checks:** yes. 9 WhatsApp tests fail.
- **Say the sha of `main` and what fails there too:** yes, the same 9.
- **Report with counts and "Tests:" at the top:** yes.

## Known limits

- The other pf35e2 branch (ending `ifx4tx`) was not reviewed. It conflicts with this one. Land only one.
- On `main` alone I ran the WhatsApp tests and type checks, plus the new tests. I did not run its full API and notify suites.
- Two setup problems on this machine, neither fixed in the repository. `turbo` could not start `pnpm`, so I ran each package's own scripts. `scripts/db-start.sh` stopped on a missing Docker network, so I made the network by hand first.
- The assigned branch's prefix breaks the repository's naming rule. I pushed only to it, as told.

## What is left

- Finding 1: on a plan for tonight, friends can get no reminder at all.
- Its own task: joining a plan by WhatsApp crashes on `main` (`apps/api/src/modules/plans/routes.ts:412`). This causes 7 of the 9 failures.
