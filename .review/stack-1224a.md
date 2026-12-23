# Test run before landing: stack-1224a

Commit tested: 9f6e3dfc7f785c47a50a99e0ec2a627a6d82a830 (oracle/stack-1224a, seven parts on main ce15cfbc15).
Plain main compared: ce15cfbc15.
When: 23 Dec 2026, about 20:12 to 20:50 UTC (23:12 to 23:50 in Nairobi).
Where: a cloud container, Node 22.24.0, Python 3.12.13, one local Postgres 17 container with a separate database per part.
No code, workflow or setting was changed. No GitHub Actions.

## Verdict: RED

**One new failure. The commit that breaks it is 9f6e3dfc7f (pt5: a feedback button and screen tracking for testers).**

The web first-screen check fails: `/me` is 300.1 KB against a budget of 300.0 KB.

| Measured at | Result |
|---|---|
| ce15cfbc15 (plain main) | 0 over; biggest /me 299.9 KB |
| ae20da7d7 (the six parts before pt5) | 0 over; biggest /me 299.9 KB |
| 9f6e3dfc7f (with pt5) | 1 over; /me 300.1 KB (same on two runs) |

```
OVER /me: 300.1 KB of 300.0 KB
First screens: 63 measured, 1 over 300.0 KB; biggest /me at 300.1 KB.
```

pt5 adds `FeedbackGate` to the consumer layout (`apps/web/app/(consumer)/layout.tsx`), so every consumer page loads it.
`/me` had only 0.1 KB to spare.

Every other failure below also happens on plain main.

## Counts, part by part

### API: main run and every module with its own settings
```
api-main: Test Files 1 failed | 150 passed (151); Tests 1 failed | 1967 passed | 10 expected fail (1978)
api-mod-ask: Test Files 16 passed (16); Tests 125 passed (125)
api-mod-seen: Test Files 2 passed (2); Tests 20 passed (20)
api-mod-takes: Test Files 11 passed (11); Tests 143 passed (143)
api-mod-whatsapp: Test Files 10 passed (10); Tests 82 passed (82)
api-mod-advisory: Test Files 3 passed (3); Tests 39 passed (39)
api-mod-consents: Test Files 1 passed (1); Tests 31 passed (31)
api-mod-editorial: Test Files 1 passed (1); Tests 6 passed (6)
api-mod-freshness: Test Files 2 passed (2); Tests 20 passed (20)
api-mod-wa-offline: Test Files 4 passed (4); Tests 29 passed (29)
```

### Database tests
```
pgTAP (supabase test db): Files=73, Tests=5798, Result: PASS
db-notify-vitest: Test Files 8 passed (8); Tests 116 passed (116)
db-admin: Test Files 9 passed (9); Tests 240 passed (240)
db-admin-claims: Test Files 1 passed (1); Tests 9 passed (9)
db-admin-coll: Test Files 2 passed (2); Tests 53 passed (53)
db-notify-sql: total 27 checks, 0 failed, 0 files with problems
db-ranking-vitest: Test Files 8 failed | 1 passed (9); Tests 2 passed | 135 skipped (137)   (RED, same on main)
db-ranking-sql: total 299 checks, 2 failed, 1 files with problems   (RED, same on main)
warehouse pgTAP in its own database: 73 files, 6075 ok, 0 not ok, 0 errors
warehouse fixtures rebuild: failed   (RED, same on main)
warehouse pytest: 1 failed, 51 passed, 12 skipped   (RED, same on main)
```

### Type checks
```
pnpm run typecheck in 21 packages: 21 passed, 0 failed
```
Packages: api, web, mobile, admin, site, analytics, contracts, core, fixtures, geo, huddle-engine, ranking, tokens, ui-native, ui-web, agents, notify, payments, trust, whatsapp, tests.

### Web, phone, contracts and other JavaScript tests
```
t-web: Test Files 162 passed (162); Tests 2566 passed (2566)
t-mobile: Test Files 1 failed | 141 passed (142); Tests 1 failed | 2159 passed | 2 skipped (2162)
t-mobile-api: Test Files 2 passed (2); Tests 5 passed (5)
t-contracts: Test Files 26 passed (26); Tests 359 passed (359)
t-analytics: Test Files 5 passed (5); Tests 124 passed (124)
t-core: Test Files 1 passed (1); Tests 6 passed (6)
t-fixtures: Test Files 2 passed (2); Tests 37 passed (37)
t-geo: Test Files 7 passed (7); Tests 122 passed (122)
t-huddle-engine: Test Files 20 passed (20); Tests 273 passed (273)
t-ranking: Test Files 18 passed (18); Tests 353 passed (353)
t-tokens: Test Files 3 passed (3); Tests 22 passed (22)
t-ui-native: Test Files 27 passed (27); Tests 1366 passed (1366)
t-ui-web: Test Files 31 passed (31); Tests 1405 passed (1405)
t-agents: Test Files 53 passed (53); Tests 2673 passed (2673)
t-notify: Test Files 15 passed (15); Tests 278 passed (278)
t-payments: Test Files 7 passed (7); Tests 191 passed (191)
t-trust: Test Files 5 passed (5); Tests 69 passed (69)
t-whatsapp: Test Files 29 passed (29); Tests 870 passed (870)
t-admin-unit: Test Files 17 passed (17); Tests 161 passed (161)
t-admin-claims-unit: Test Files 1 passed (1); Tests 33 passed (33)
t-admin-coll-unit: Test Files 4 passed (4); Tests 38 passed (38)
t-site: # tests 26; # pass 26; # fail 0
t-scripts: # tests 9; # pass 9; # fail 0
t-tests: Test Files 1 failed | 25 passed (26); Tests 1 failed | 393 passed | 4 expected fail | 48 todo (446)
journey (tests/journey): 18 passed (1.3m)
```

### Python services
```
discovery: 2545 passed, 1 skipped (Postgres only)
ingest: 1160 passed
gmaps: 273 passed
venue-crawl: 185 passed
vendor-import: 101 passed
own-import: 64 passed, 3 skipped in the full run; the 3 database tests then passed one by one, each on a fresh database with a made-up founder
allevents: 37 passed
venue-events: 49 passed
meetup: 1 failed, 76 passed   (same on main)
nairobi_listings: 1 failed, 68 passed   (same on main)
```

### Other
```
infra/monitoring/test.sh: Result: 91 passed, 0 failed
web first-screen: 63 measured, 1 over (see Verdict)
```

## Every failure

### New in this stack

**1. Web first-screen check, `/me` over budget.** See Verdict. Breaks at 9f6e3dfc7f.

### The two named in the brief (both confirmed on plain main)

**2. `apps/api/test/contract/plans-late-close.test.ts`**, "a vote that lands before the worker's lock look does not put it off".
Commit: 1 failed in the full API run. Plain main: 1 failed, 32 passed. Run in the Nairobi evening.
```
ApiCallError: This Plan is decided or closed. Votes and changes are off.
```

**3. Phone snapshot "Ask (answer)"** (`apps/mobile/src/ui/__tests__/screens.test.tsx`).
Commit: 1 failed. Plain main: 1 failed, 19 passed in that file.
```
Error: Snapshot `each screen renders in light and dark > Ask (answer): a snapshot in each theme, and the two differ > light 1` mismatched
+       role=button id=book-this name="Book Lantern Mixing Room"
Error: Obsolete snapshots found when no snapshot update is expected. (the "dark 1" snapshot)
```

### Other failures that also happen on plain main (not named in the brief)

**4. `tests/unit/visible-name.test.ts`**, "no line of screen text, message, template or store copy says it". Same six hits on both.
```
AssertionError: expected [ …(6) ] to deeply equal []
apps/mobile/src/features/plan/data/remindSheet.ts:5
apps/mobile/src/shell/leaving.ts:13
apps/mobile/src/shell/push.ts:13 and :15
apps/web/src/consumer/session/SessionProvider.tsx:45
apps/web/src/consumer/session/browserKeys.ts:14
```

**5. Ranking database tests**: 8 of 9 files fail while loading the made-up data, so 135 tests are skipped.
```
error: insert or update on table "menu_items" violates foreign key constraint "menu_items_menu_id_fkey"
TypeError: Cannot read properties of undefined (reading 'end')   (follows from the line above)
```

**6. Ranking SQL checks**, `b25_001_rights_test.sql`: 12 ok, 2 not ok.
```
not ok 3 - no role has any right on a ranking table (reads go through the functions)
not ok 14 - B25 adds nothing the app roles can call in public or private
```

**7. Warehouse fixtures rebuild** fails on the same key as failure 5.
```
psycopg.errors.ForeignKeyViolation: insert or update on table "menu_items" violates foreign key constraint "menu_items_menu_id_fkey"
DETAIL:  Key (menu_id)=(2edcdda0-aef7-585b-a1d6-29874ddd2c77) is not present in table "menus".
```

**8. Warehouse pytest**, `tests/test_integration.py::test_build_needs_no_database`.
```
RuntimeError: no landing files yet for users, consents, staff_roles, ... : run export first
```

**9. meetup**, `tests/test_gate.py::test_purge_source_before_the_first_run_stops_it`.
```
AssertionError: assert {'scrape:meetup'} == set()
```

**10. nairobi_listings**, `tests/test_gate.py::test_resting_host_is_not_asked`.
```
AssertionError: kenyabuzz status 'ran', expected 'stopped'
```

**11. Build of `services/whatsapp`** (`pnpm run build`). Its type check and tests pass.
```
error TS6059: File '.../services/whatsapp/evals/people-run.ts' is not under 'rootDir' '.../services/whatsapp/src'.
```

## Summary

Passed: API module suites; pgTAP; notify and admin database tests; type checks (21 of 21); web, contracts and all other JavaScript package tests apart from those listed; 18 of 18 journeys; discovery, ingest, gmaps, venue-crawl, vendor-import, own-import, allevents and venue-events; monitoring tests.

Failed: new: the web first-screen check (/me, from 9f6e3dfc7f). Also on plain main: the late-close API test, the phone "Ask (answer)" snapshot, the visible-name test, ranking database and SQL tests, warehouse rebuild and pytest, one meetup test, one nairobi_listings test, the whatsapp build.

Not run: lint; GitHub Actions; the Playwright end-to-end suites of web, admin, site and tests/e2e; Maestro phone flows. Ranking database tests (135 skipped) and the warehouse tests that need the loaded data did not really run, on this commit or on main, so they prove nothing either way.

Verdict: RED. Fix or drop 9f6e3dfc7f (pt5) before landing: take at least 0.1 KB off the `/me` first screen.

## Notes on how it was run
- The warehouse image was built by hand, outside the repository, because the package index and the DuckDB extension could not be reached the normal way from the build.
- Python services ran with `uv` or a throwaway virtual environment on the host, not in their own containers.
- A likely cause of failures 5, 7, 9 and 10 is a date in the made-up data or tests, since the clock here says December 2026. This was not checked.
