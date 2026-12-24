# stack-f: six checked pieces put together

Base: `origin/main` at `d81b4a092`. One squashed commit for each piece, then one for this note, the status, the open items and one test.

## What is in

| # | Commit | Piece |
| --- | --- | --- |
| 1 | `2b78ff8f8` | pwfix-chk-l: venue page and draft venue terms |
| 2 | `a74351415` | pwfix-needs, with fix 1, 2 and 3: sign-up privacy |
| 3 | `b80e10d39` | pt3 with fix 1 and fix 2: tester data loss, and View as |
| 4 | `468974fa4` | pwfix-takeundo-fix1: Take after Undo, and square up |
| 5 | `07124a3a9` | pxrefresh-fix1 at `0f01b7b15`: a lost sign-in renewal |
| 6 | `175a33069` | pxrankreds: the old red ranking tests |

Nothing was left out. In piece 5 only its own changes were taken, because main already has the rest of that branch.

## Clashes, and how each was settled

| Where | Clash | Settled |
| --- | --- | --- |
| Web `takes.ts` (1) | Main sends whether the person said they are under 18; the piece tags the reads, so a venue's save can refresh the page | Both on every read: Takes, dishes, ratings. |
| Web `server-api.ts` and the place page (1) | The same two, on the shared reader. Each side gave its second setting a different shape | One set of options holds both. The place page uses both. |
| Ask `runtime.ts`, plan `engine.ts` (2) | Main reads "I'm under 18" and asks no age; the piece reads the spending limit and areas without the food yes | Both. The piece's older 18+ field is out. |
| Phone `Code.tsx`, `Name.tsx`, web `SignIn.tsx` (2) | The piece still sent "18 or older" with the terms tick; main took that out | No age is asked or sent. The piece's one-account saves are kept, and so are main's links that wait for sign-in. |
| `limits-pt38.test.ts` (2) | Each side added a test in the same place | Both tests. |
| Phone `fakeApi.ts` (2, 5) | A test stand-in changed by three sides | All kept: no 18+ setting, areas, the next person, the lost answer. |
| Square up `routes.ts` (4, no Git clash) | The piece names people who left the plan; main hides the name of anyone who asked to be deleted | Both: someone who left is named, until they ask to be deleted. One check added to `pxleftshare.test.ts`. |
| `SquareUp.tsx` and its test (4) | Named in the brief | Main's file and main's test, unchanged. |
| `app.ts` (5) | Main's body limits and venue guard; the piece's "answer arrived" check | Both, in that order, before every route, as its hand-over says. |
| `STATUS.md` (6) | Entries added in the same place | Every entry kept. |

`STATUS.md` and `docs/OPEN-ITEMS.md` were compared line by line with main and every branch. No entry is missing. Three old lines in `STATUS.md` changed: piece 5 added to them that the lost sign-in answer is done.

In the notes the pieces brought, model names and the vendor part of branch names were taken out.

## Database steps

| Was | Now |
| --- | --- |
| `20261224070000_pt3_01_account_marks` | the same |
| `20261224020800_pxrefresh_01_lost_answer` | `20261224070100` |
| `20261224070000_pxrankreds_01_trend_tables_rights` | `20261224070200` |

- pxrefresh would have stopped on a second run. It is now safe to run again.
- On a database of main filled by main's own tests (103 made-up people, 20 plans, 126 sign-ins, 32 tester codes) the three steps ran three times. No old value in people, plans or sign-ins changed. 21 testers got their mark, once.
- The structure is the same after runs 1, 2 and 3, and the same as a database built from nothing.

**Order of release:** database, then API, then web and phone.

## Open majors added to docs/OPEN-ITEMS.md

The seven party faults of `.review/pwalk7-r1.md`, dated 24 December: blocker B1 and majors M1 to M6. Each says "List two; parties stay off until it is fixed." B1 is written as a major, as the staff walk's blocker was. "List two" was read as the second repair list. The report itself is not on main; the rows name its branch.

## Test changed for the joined result

`api.integration.test.ts` on the phone (2). Piece 2's last fixes made sign-up also read back the food answer, but this test was not updated or run then. It now expects `consent: false`, which is right for someone who said no.

## Counts

By the rule of 22 December only the changed parts and those beside them were run, plus all database tests and all WhatsApp tests, as the brief names. Each API part had its own database.

| What | Result |
| --- | --- |
| Database tests (pgTAP), all 74 files | 5829 ok, 0 not ok |
| WhatsApp service | 878 passed (29 files) |
| API module whatsapp | 97 passed (11 files) |
| API module whatsapp offline, with the real SQL | 38 passed (5 files) |
| API: sign-in, testers, guests, limits, privacy, demo plans and reset, route table | 364 passed (24 files) |
| API: people, consents, listings, photos, plans, under 18 | 269 passed (17 files) |
| API: integration, engine, picks wiring, scenarios | 264 passed, 9 expected fail (27 files) |
| API modules | takes 154, ask 129, consents 31: all passed |
| Phone: sign-up, Me, settings | 318 passed (18 files). First run: 1 failed, see below |
| Phone: shell, Plus, place page | 526 passed (37 files) |
| Phone against the real API | 7 passed (2 files). First run: 1 failed, the test above |
| Web: venue and public pages, refresh route | 940 passed (71 files) |
| Web: `src/consumer`, places, stale page, legal links | 1230 passed (75 files) |
| Web first-screen check | 66 pages measured, 0 over 300.0 KB. The plan page is the biggest: 298.3 KB |
| Console database tests | 250 passed (10 files) |
| Contracts / fixtures / events package | 376 / 38 / 125 passed |
| Shared parts, web and phone (`kit3`) | 29 / 25 passed |
| Ranking database tests | 139 passed (10 files) |
| Ranking SQL | 299 checks, 0 failed |
| Type checks | api, web, phone, console, contracts, fixtures, ranking, events, ui-web, ui-native, notify, whatsapp: no errors |
| Lint of every changed code file | no errors |

**One phone test failed once:** `pf27fix.test.tsx`, "Plans says it could not tell, then asks before making another". It waits one second for a line on screen, and the machine was busy with other tests. Alone it passed 3 of 3 here and 3 of 3 on main, and it passed when the whole group ran again.

## Failures that main has too

| What | Here | Main |
| --- | --- | --- |
| `services/whatsapp` build | Fails on a folder setting, 2 errors | The same 2; already in `STATUS.md` |

Main's red ranking tests (8 database files and 2 SQL checks in `stack-e.md`) pass here. No other failure is left.

## Not run

- The full suite, by the rule above: the other API parts, the phone's plan, night and party pages, the console's unit tests, notify, agents, site and the Python jobs.
- The warehouse rebuild and its tests. Piece 6 ran them on its own branch (64 passed).
- Browser walks, a real phone or simulator, phone builds, and anything on staging.
- The full CI run.

## To know at landing

- **pt3:** after the deploy, a person does a dry run of the demo reset before the first `--apply`. `docs/legal/19-tester-privacy-check.md` still needs one line for the tester mark.
- **Do not run the consent clean-up with `--delete`.** Minor 3 of the first sign-up check is still open.
- **Venue terms:** nobody can claim a venue until `VENUE_TERMS.final` is `true`. Two browser runs that press the accept box (`f03-report-claim.spec.ts`, `_e2e/f10.mjs`) fail until then.
- **For Nilay:** turning on booking requests still records the draft terms' version (N2 in `.review/pwfix-chk-l.md`). The check calls it a major if no new record may name the draft.
- The plan page has 1.7 KB left before its limit.

## Verdict

**Ready for the merge session.** All six pieces are in, and no failure from this stack is left. Database first, then API, then web and phone. Parties stay off.
