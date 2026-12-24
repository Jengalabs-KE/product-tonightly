# pwfix-staff3-chk2

Status: finished
Kind: review. Ran as: the model the brief set, effort high (as the brief set).
Branch: `pwfix-staff3-chk2-6mebf0`. Report: `.review/pwfix-staff3-chk2.md`.

## Result
- **The work can land.** 0 blockers, 0 majors from this work, 5 minors. J-B1, T-M1 and P-M1 are closed.
- **Land this branch, not the fix branch.** Main moved to `d81b4a092` during the check and clashes in ten files. The clashes are settled here and listed in the report.
- **One major that is already on main, for its own small task (TK-M1).** After a person deletes a Take, the next visitor to the place page can still read it, even much later. The screen says it goes from the place page. The fix is to read Takes, ratings and dishes fresh in `apps/web/app/(consumer)/_lib/takes.ts`.

## What changed
- The merge of the fix with main, and the settled clashes.
- `apps/web/src/consumer/lib/server-api.ts`: the half-minute shared reader keeps answers for people under 18 apart. The merge needed it. One new test in `under18.test.tsx`.
- `terms-listed.test.tsx`: its stand-in is renamed for the sitemap's new reader.
- `STATUS.md`, the report and this file.
- These code changes were written by this session, so nobody else has checked them.

## Order to put live
Both new database steps (`20261224070300`, `20261224070400`) before the API and the console. Release the web app with them.

## Tests run, on the merged code
```
API booking: pause, plan moved                 Test Files  2 passed (2)      Tests  51 passed (51)
API booking agent, hand-offs, guest Ask, picks Test Files  5 passed (5)      Tests  89 passed (89)
API admin and every takedown test              Test Files  10 passed (10)    Tests  162 passed (162)
API Ask module, in two parts                   Test Files  17 passed         Tests  142 passed (84 + 58)
API whatsapp                                   Test Files  11 passed (11)    Tests  99 passed (99)
API whatsapp, offline, with Postgres           Test Files  5 passed (5)      Tests  39 passed (39)
Console, database                              Test Files  11 passed (11)    Tests  260 passed (260)
Console, unit                                  Test Files  23 passed (23)    Tests  226 passed (226)
services/agents: finder, booking, guardrails   Test Files  11 passed (11)    Tests  1521 passed (1521)
services/notify                                Test Files  15 passed (15)    Tests  281 passed (281)
services/whatsapp people                       Test Files  7 passed (7)      Tests  245 passed (245)
Web: listing reads and neighbours              Test Files  128 passed (128)  Tests  2106 passed (2106)
Discovery, test_pause.py, on Postgres          ..... [100%] (5 tests; this run prints no count line)
Database (pgTAP), 28 files                     3962 ok, 0 not ok
```
- 157 database steps built from zero; the two new ones ran twice more. Type checks and lint of changed files: clean. The web app builds.

## Done when
- Hand-over and earlier check read: yes.
- Merged with main, each clash said, pushed to this branch: yes.
- A taken-down listing leaves lists and the sitemap: yes, seen live. The sitemap takes up to half a minute.
- The pause really pauses: yes, seen live for Ask, and in tests on the real worker for bookings.
- Fresh reads on the event share card kept: yes.
- Database step numbers unique: yes.
- Tests of changed files and neighbours, database tests, type checks: yes.
- Report with blockers, majors, minors and "Tests: pass": yes.

## Known limits
- Not run: the full suite, the browser takedown flows, the takedown drill, the first-screen size check and the mobile app.
- The live Ask pause was seen before main moved. Its tests passed again on the merged code.

## What is left
- TK-M1, as its own task.
- T-N1: look at open takedown requests when the step goes in.

## Founder said
Nothing was typed in this session.
