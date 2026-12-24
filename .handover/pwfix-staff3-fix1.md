# pwfix-staff3-fix1

Status: finished
Model and effort: the one the brief set, medium (as the brief set)
Branch: `pwfix-staff3-fix1-mk0wt8`, from main at `232fbb6a3`

## What changed
- **Merged:** takedowns, pause and console facts, by the merge notes of `pwfix-chk-j`. STATUS.md keeps every entry. The event share card has main's "called off" words and reads fresh.
- **J-B1:** the takedowns step is now `20261224070400_pwfix_takedowns_01_swap.sql`. The pause step keeps `20261224070300`.
- **T-M1:** Home, Explore, Events, search, the map, collections and the places answer read listings fresh. The sitemap, and the venue names on events, share one answer for up to 30 seconds, because the API limits how often the web server may ask. The console now says the same.
- **P-M1:** a request waiting for the venue's opening hour is held while booking is paused, and goes out after the lift, inside sending hours. The organiser is told once that it has not gone out yet, and can call the venue or withdraw. If it can no longer go, they are told it was not sent. It no longer says we could not reach the venue.
- **Minors fixed:** T-N2, T-N3, P-N1, P-N2, P-N3, C-N1, C-N2, C-N3.

## Order to put live
Put both database steps in before the API and the console. Release the web app with them.

## Tests that failed first
- T-M1: 8 web tests. The Home one failed on missing test set-up at first, not on the fault.
- P-M1: 6 booking tests, 1 state machine test, 1 message wording test.
- Minors: run afterwards against the old code. Console 3 failed (T-N2, T-N3, C-N1), WhatsApp pause 2 failed (P-N2, P-N3), the WhatsApp plan flow 1 failed (P-N3), the app's command refusal 1 failed (P-N1). C-N2 and C-N3 are wording.
- J-B1 has no test of its own. Building the database from zero is its check.
- The last booking test ("lifted too late to ask") was written with its fix and not seen failing.

## Tests run
```
API booking: pause, plan moved                 Test Files  2 passed (2)     Tests  51 passed (51)
API booking: hand-offs (pf25)                  Test Files  1 passed (1)     Tests  38 passed (38)
API: demo agent (pb5), guest Ask, picks        Test Files  3 passed (3)     Tests  40 passed (40)
API: admin, takedowns                          Test Files  5 passed (5)     Tests  123 passed (123)
API: Ask module, in three parts                Test Files  17 passed        Tests  141 passed (71 + 50 + 20)
API whatsapp                                   Test Files  11 passed (11)   Tests  92 passed (92)
API whatsapp, offline, with Postgres           Test Files  5 passed (5)     Tests  38 passed (38)
services/agents: finder, booking, guardrails   Test Files  4 passed (4)     Tests  1254 passed (1254)
services/notify                                Test Files  2 passed (2)     Tests  51 passed (51)
services/whatsapp people                       Test Files  7 passed (7)     Tests  237 passed (237)
Console, unit                                  Test Files  21 passed (21)   Tests  212 passed (212)
Console, database                              Test Files  11 passed (11)   Tests  260 passed (260)
Web, all                                       54 of 55 files passed        Tests  1 failed | 980 passed
Web, the failed file and listing reads, after  Tests  179 passed (179)
Discovery, test_pause.py, on Postgres          ..... [100%] (5 tests; this run prints no count line)
Database (pgTAP), 31 files                     4028 ok, 0 not ok
Web first screen                               62 measured, 0 over 300.0 KB; biggest 297.2 KB
```
- The web failure was a source check that did not know the new shared reader. The check was updated.
- Database steps: 154 built from zero. Both new steps ran twice more with no error.
- Type checks of web, console, API, agents, notify and WhatsApp: clean. Lint of the changed files in web, console, API, agents and notify: clean. The web app builds.
- Live, on a production build with a real API and database: after a hide, the first visit to Home, Explore and Events did not name the listing. A sitemap read seconds earlier still did, and 31 seconds later did not.

## Done when
- Merge notes followed, step renumbered, fresh reads kept on the event card: yes.
- J-B1, T-M1 and P-M1 fixed: yes. The sitemap takes up to 30 seconds, not zero.
- A test that failed first for each: yes for T-M1, P-M1 and the behaviour minors, with the notes above.
- Changed files, neighbours and database tests: yes. Steps from zero and twice: yes. Type checks: yes. First screen: yes.

## Known limits and what is left
- **T-N1, not fixed.** A listing that was never published, hidden by a request from before this step, is still published if that request is rejected. Check open requests when the step goes in.
- **P-N4, not done.** `category_batch.py` does not read the pause. A person runs it by hand and it writes to no database.
- A second try after a failed send is not held by a pause. Nothing makes one for the demo venues today. Add it before real venues are on.
- **Found, older than this work:** the main database steps do not allow the WhatsApp `peopleSession` record, so a one-to-one plan chat cannot be saved there. `people.migration.sql` is not among them.
- `order-and-crash.test.ts` (WhatsApp) fails on a test database that still holds rows from an earlier failed run. It passed on two fresh copies and two used ones. Use a clean database.
- `scripts/db-start.sh` did not start on this machine's Docker. The database was started by hand and the script was not changed.
- Not run: the full suite (per the brief), the browser takedown flows and the takedown drill.

## Founder said
Nothing was typed in this session.
