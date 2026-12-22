# pf13test-p1 hand-over

Status: finished
Model: haiku (claude-haiku-5-5), effort: medium
Run id: pf13test-p1-a1
Branch: oracle/pf13test-p1-a1
Commit under test (origin/main): 94c1f241db0c2be9a5e4f303a13243e473af3767

## Result

Full run done. Full table, every failure with its repeat result, skipped suites and the not-run list are in `.handover/pf13test-main-tests.md`.

Totals (one run unless noted):
- Web: 1677 passed, 0 failed.
- Phone: 1688 passed, 0 failed, 3 skipped.
- API: 1362 passed, 1 failed (passed on repeat), 10 expected fail.
- Packages: 3733 passed, 1 failed (analytics: fails twice).
- Node services: agents 2160 passed, 3 failed (cost-map cases, timeouts, flaky); notify, payments, trust and whatsapp have cost-map failures (trust and whatsapp fail twice).
- Site: 23 passed.
- Root tests: 392 passed, 2 failed (both fail twice).
- Admin: unit 93 passed; db 148 passed.
- Database (pgTAP): 5317 tests, PASS.
- Ingest (Python): 1112 passed, 17 skipped (staging-runbook doc not mounted; migrations outside the service).
- Warehouse unit: 49 passed, 15 integration deselected.

Not run: ranking test:db, warehouse integration, API test:db script, web and mobile Playwright files. Reasons in the main file.

## Deviations from the brief

- The brief asked for a throw-away database "on a free port". I used four `pf13test_*` databases on the local stack's server (127.0.0.1:54422), not a second Postgres. Staging's database is on the Docker network only. All four were dropped at the end.
- The heavy gate had one slot during the run. Parts were run side by side at first, then re-run one at a time after the pause below.

## Founder said

- 22:04 (server clock), from the Mac orchestrator, relayed to this session by the user: "From the Mac orchestrator: merges come first. Your full run holds both heavy test slots and a landing is waiting. Let the two parts now running finish, stop only your own queued parts that have not started (api, services and any other waiting ones), and start them again one at a time, only after ~/Work/state/week-orch/MERGE-WAITING is gone. Then carry on to the end."
- What I changed because of it: I let the running mobile and API parts finish. I stopped my queued packages and services waiters (they had not started), and stopped nothing else. I waited for `MERGE-WAITING` to go (it was gone by about 22:15). Then I ran the queued parts one at a time (packages, services, root tests, then the failing files alone). Everything else in the brief was done as written.
