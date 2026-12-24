# pwfix-chk-n: one check of two phone repairs

Status: finished

Ran as: the model set in the brief, effort high. The model is not named here, because no AI vendor or tool may be named in a file.

Report: `.review/pwfix-chk-n.md`.

## Result

| | pwfix-phonedata | pwfix-phonesettings |
| --- | --- | --- |
| Blockers | 0 | 0 |
| Majors | 1 (older code) | 1 |
| Minors | 3 | 3 |

Tests: fail, for one older phone test that expects an old answer. The ranking package's database tests also fail, in the same way on `main`.

Five of the six majors are closed. B (Notifications says "On") is closed only in part. The merge can land: it is better than `main` on all six and makes nothing worse. The two majors need one small fix round.

## What changed

- Both branches are merged with `origin/main` (`d81b4a0`) on this branch. 20 files clashed, all with pwfix-phonedata. The report names each one and how it was settled.
- One line in `apps/mobile/src/shell/__tests__/fakeApi.ts` was changed beyond the clash: a leftover of the old age answer.
- The report and this file.
- No other product code.

## Tests run

- Phone, first half (settings, me, sign-up, shell and neighbours): `Test Files  81 passed (81)`, `Tests  1183 passed (1183)`
- Phone, second half: `Test Files  73 passed (73)`, `Tests  1129 passed | 2 skipped (1131)`
- Phone on the real server code: `Test Files  1 failed | 1 passed (2)`, `Tests  1 failed | 4 passed (5)`
- Server on a local database, part 1: `Test Files  83 passed (83)`, `Tests  1097 passed | 5 expected fail (1102)`
- Server on a local database, part 2: `Test Files  82 passed (82)`, `Tests  1193 passed | 4 expected fail (1197)`
- Web: `Test Files  38 passed (38)`, `Tests  492 passed (492)`
- Analytics: `Test Files  5 passed (5)`, `Tests  125 passed (125)`
- Contracts: `Test Files  29 passed (29)`, `Tests  376 passed (376)`
- Ranking: `Test Files  19 passed (19)`, `Tests  358 passed (358)`
- Ranking on a local database: `Test Files  8 failed | 2 passed (10)`, `Tests  3 passed | 136 skipped (139)`
- Type checks of all six packages, and lint of the changed folders of phone, server and web: clean.

## Done when

The brief has no "Done when" list, so these are its asks:

- Both branches merged with `main`, clashes settled, pushed, each clash named: yes.
- All six majors checked: yes. A, C, D and E are closed, B in part. For F, what was found is closed.
- An empty page never wipes the tastes: yes, by the walk's own steps.
- A failed "Keep my account" says so: yes, also on the real server code.
- No yes asked for something that does not exist: yes on the phone. The website still asks one for contacts.
- The privacy question around deletion, sign out and sign in: checked. Clean but for major 1.
- Tests, database tests, type checks: run, as above.
- Report with counts per branch and the tests line: yes.
- No steps to abuse anything: yes.

## Known limits

- Not walked in a browser or on a real phone.
- The details of major F were never seen, so nobody can say here that it is the same fault.
- Our own extra tests were not kept. The fix round should write its own for the two majors.

## What is left

1. Fix major 1: saves with more than one step in Settings belong to one account (`accountClient`).
2. Fix major 2: Notifications says "On" only when this phone was registered.
3. Fix the old test (minor 1), so that the phone's tests on the real server code pass.
4. For Nilay: the wording for "Ideas and alerts" (minor 4), and the photo line in the privacy notice (minor 2).
5. For Nilay: a private way to pass on the held-back details (major F and minor 3).
6. Someone should mend the made-up data that stops the ranking database tests on `main`.
