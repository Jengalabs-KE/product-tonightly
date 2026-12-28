# pxneeds-chk2: the terms at sign-up, check of the repair, round 2

Status: finished
Ran as: the model and the effort the brief set, high (the name is left out, repo rule 8 and the brief).
Branch: `pxneeds-chk2-review-q12xnp`, from main `37d60549e`. Report only.

## What changed

- `.review/pxneeds-r2.md`: the report on `4335797bb`. 0 blockers, 0 majors, 5 minors (2 of them about tests). May it land: **yes**.
- This hand-over. No code, no other file.

## In short

- The major of round 1 is closed on the phone, the web and the links. Findings 2 to 7 are closed too.
- `apps/mobile/src/features/onboarding/save.ts` is byte for byte main's at the top. No other planted line is left.
- `pxrows2-fix2-3h7lyl` (`9b1976a9e`) is finished and joins without a clash.

## Tests run

| What | Count |
| --- | --- |
| Whole phone app, nothing beside it | `Test Files  188 passed (188)`, `Tests  2941 passed \| 2 skipped (2943)` |
| Web, `src/consumer/test` | `Test Files  35 passed (35)`, `Tests  520 passed (520)` |
| Web, guest pages and Me | `Test Files  57 passed (57)`, `Tests  549 passed (549)` |
| API, fresh database (169 steps), people and terms group | `Test Files  18 passed (18)`, `Tests  256 passed (256)` |
| API, fresh database, plans and guests group | `Test Files  23 passed (23)`, `Tests  285 passed \| 9 expected fail (294)` |
| Contracts | `Tests  378 passed (378)` |
| Cost map, services | agents `Tests  61 passed (61)`; notify, whatsapp, payments, trust `Tests  1 passed (1)` each |
| Types: api, contracts, mobile, web | clean |
| Lint: web `app` and `src`, contracts `src`, the changed parts of api and mobile | clean |
| Largest web page | `67 measured, 0 over 300.0 KB; biggest … at 299.4 KB` |
| Trial join, phone `src/shell` | `Test Files  33 passed (33)`, `Tests  516 passed (516)` |
| Trial join, phone onboarding, Ask, Me, Settings | `Test Files  51 passed (51)`, `Tests  984 passed (984)` |

Red runs: one on the trial join with other runs beside it (`Tests  1 failed | 983 passed (984)`, finding 5), and the ones made on purpose with a planted fault or under load. They are in the report.

## Done when

- The report is pushed: yes.
- No test runs any more: yes. The database and Docker started here are stopped, and the throwaway copies are gone.

## Known limits

- Not checked: the screens by eye, browser tests, the whole web and API suites, an installed older build on the real API, the whole phone app on the trial join.
- Two API groups were chosen to cover the list of the hand-over, which does not name every file.
- The build runner of the repo did not start here, so the shared packages were built with their own scripts.

## Left

- The five rows at the end of the report, for `docs/OPEN-ITEMS.md`.
- At landing: join the commits into one, so nobody builds from `d98794e`. Order: API, web, then a new phone build.
- The checks on a real phone named in the report.
- The owner's choice about people signed in from before (already a row on the branch).
