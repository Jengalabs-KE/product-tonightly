# pvcons-c2: round 2 check of the first fix (consent and saving)

Status: finished
Model and effort: opus, high.

Result: 0 blockers, 1 major, 3 minors. Fix needed, small. The report is `.review/pvcons-c2.md`.

## What changed

Only two files: `.review/pvcons-c2.md` and this hand-over. No product code. The merge with `main` was local and is not pushed.

## In short

- Round 1 majors 1 and 2 are closed. Major 3 is mostly closed: the taste profile goes, but the list of places worked out from it now stays.
- Minors 4, 5 and 7 are closed. Minor 6 was not claimed and is still open.
- The fix did not break sign-up, push registration, voice notes or account deletion. Turning a consent off and on again does not bring everything back (minor 2).

## Tests run

Local PostgreSQL 17 (Supabase in Docker), all 132 migrations.

- Consent race, people, privacy, limits: `Test Files  7 passed (7)` `Tests  79 passed (79)`
- `whatsapp`: `Test Files  7 passed (7)` `Tests  57 passed (57)`
- `ask`: `Test Files  1 failed | 9 passed (10)` `Tests  1 failed | 92 passed (93)` (the same test fails on `main`)
- `takes`: `Test Files  11 passed (11)` `Tests  134 passed (134)`
- Plans: `Test Files  22 passed (22)` `Tests  394 passed (394)`
- Sign-in, guests, today, wiring, pitches: `Test Files  21 passed (21)` `Tests  282 passed (282)`
- Worker, scenarios, integration, parties, crews, saves, night: `Test Files  29 passed (29)` `Tests  245 passed | 10 expected fail (255)`
- Consent unit tests: `Test Files  1 passed (1)` `Tests  31 passed (31)`
- Phone: `Test Files  17 passed (17)` `Tests  248 passed | 2 skipped (250)` and `Test Files  48 passed (48)` `Tests  921 passed (921)`
- Type check and lint of what changed: pass

## Done when

- Say whether each of the three majors is closed: yes, table in the report.
- Say the same for minors 4 and 5: yes, both closed.
- Test with the database, both-at-once cases included: yes, the branch's race tests and my own.
- Say whether the fix broke sign-up, push registration, voice notes or account deletion: yes, it did not.
- Faults described without steps to abuse them: yes.
- Report only, counts and "Tests" at the top: yes.

## Known limits

- The tests ran on `main` at 80aeea1cf. `main` has moved to 06399e11c since; that merge is clean but was not tested.
- Not run: web tests, the warehouse and notify suites, the full suite.
- I did not look for the cause of the one failing Ask test.

## What is left

1. Fix the major and add a test. The report has a fix that I tried; it needs no migration.
2. Minors 1 to 3. Minor 1 needs a migration.
3. Before release: a one-time clean-up of earlier withdrawals.
4. Before voice is switched on: the voice file left behind when an account is deleted (older gap).
5. The founder question on "not answered yet".
