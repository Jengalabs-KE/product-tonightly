# pvcons-c3: round 3 check of the second fix (consent and saving)

Status: finished
Model and effort: opus, high.

Result: 0 blockers, 0 majors, 4 minors. The round 2 major is closed. Good to land after a small hand merge. The report is `.review/pvcons-c3.md`.

## What changed

Only two files: `.review/pvcons-c3.md` and this hand-over. No product code. The merges with `main` were local and are not pushed.

## To land it

`claude/pvcons-fix2-review-82gyde` no longer merges cleanly with `main` (checked at ee710824f).

1. Import lines conflict in `ask/routes.ts`, `ask/stream.ts` and `whatsapp/jobs.ts`, under `apps/api/src/modules/`. Keep both sides.
2. In `ask/test/stt-minimum.test.ts:42`, pass `env.deps` as the last argument of `transcribe`. Without it the type check fails.

I did both locally: the type check passes and no test fails that does not also fail on `main`.

## Tests run

Local PostgreSQL 17 (Supabase in Docker), all 132 migrations. The full list is in the report.

- Consent race, people, privacy, limits: `Test Files  8 passed (8)` `Tests  87 passed (87)`
- `whatsapp`: `Test Files  7 passed (7)` `Tests  58 passed (58)`; on newer `main` `Tests  2 failed | 71 passed (73)`, the same two fail on `main` alone
- `ask`, newest `main`: `Test Files  1 failed | 13 passed (14)` `Tests  1 failed | 116 passed (117)`; the same test fails on `main`
- `takes`: `Test Files  11 passed (11)` `Tests  134 passed (134)`
- Plans: `Tests  189 passed (189)` and `Tests  193 passed (193)`
- Sign-in, guests, today, wiring: `Test Files  22 passed (22)` `Tests  282 passed (282)`
- Worker, scenarios: `Tests  64 passed | 10 expected fail (74)`; integration, parties, crews, saves, night: `Tests  179 passed (179)`
- Ranking: unit `Tests  343 passed (343)`; database `Tests  6 passed (6)`, `Tests  99 passed (99)`, `Tests  32 passed (32)`
- Phone: `Test Files  1 failed | 88 passed (89)` `Tests  1 failed | 1525 passed | 2 skipped (1528)`; the one failure passes alone and is outside the fix
- Type check and lint of what changed: pass

## Done when

- Review the branch merged locally with `main`, merge not pushed: yes.
- Say if the branch holds only a report: it does not; it holds code and tests.
- Say whether the round 2 major is closed: yes, it is closed.
- Say whether the fix broke anything nearby: it did not, in everything I ran.
- No steps to abuse anything: yes.
- Report only, in `.review/pvcons-c3.md`, with counts and "Tests" at the top: yes.

## Known limits

- The broad test run was on `main` at 0730253ec. On the newer versions I ran again only the parts they touch.
- Not run: web tests, the warehouse suite, the notify database suite, the full suite.
- I did not look for the cause of the three tests that fail on `main`.
- To run the ranking database tests I switched off one trigger in my own throwaway database, as the fix session did.

## What is left

1. The hand merge above.
2. Minor 2: let the "news and offers off" job read the latest answer first. Small.
3. Minor 3 (warehouse flag, a migration) and minor 4 (the rest of "off and on again", partly a product decision).
4. Before release: the one-time clean-up of older withdrawals.
5. On `main`: two WhatsApp tests and one Ask test fail in my setup, and the ranking test data does not load. Worth a look of their own.
6. The founder question on "not answered yet".
