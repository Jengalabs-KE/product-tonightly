# Hand-over: plscen rev1 (review round 1)

Status: finished
Model and effort: Opus family, effort high
Branch: claude/plscen-rev1-a1-93v3ck
Reviewed: oracle/plscen at 763c09ad (code commit f425ce33, base 041f2282)

## Result

Report: `.review/plscen-r1.md`. Round 1, 4 findings: 0 blockers, 0 majors, 3 minor, 1 low. Tests: pass. Verdict: minors only.

- The harness is faithful for the walks it runs: K13 and K22 are checked at every first lock (T2 to T5), at the API's times.
- Nothing was weakened: the pending-timers check, the 1 s time check and every test are unchanged; only sc-05's K22 `it.fails` became `it`, correctly.
- Counts check out: 27 passed, 15 expected fail, 0 skipped (42). The nine newly running expected fails each fail for the reason their comment gives.
- Minors: the sc-05 expiry walk never finishes as a walk, so G10's "nothing pending" is not checked for `expired`; `armNight` assumes an early lock and the driver does not model re-picks, moves or re-opens; after check-in K22 stays pending about 48 hours while the oracle walk cancels it at T11 (a reading Nilay should settle).
- Low: `weAreHere` only works from `booked`.

## Tests run

`npx vitest run test/scenarios` in `apps/api` (with `timeout 900`), on a local Postgres 16 with PostGIS 3.4 and pgvector 0.8.0 built from source, Supabase stand-ins and all 58 migrations: 7 files passed, 27 passed, 15 expected fail (42). Temporary copies and a probe were run and deleted; nothing of them is committed. The full `apps/api` suite, typecheck and lint were not run. The database server I started is stopped.

## Founder said

Nothing.
