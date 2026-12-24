# stack-g: five checked pieces put together

Base: `origin/main` at `350d3fca9`. One squashed commit for each piece, then one for this note, the status and the open items.

## What is in

| # | Commit | Piece |
| --- | --- | --- |
| 1 | `639ec8b95` | pwfix-chkm-fix1: Me pages, Seen and Takes, activity links, parties off, and the fix after their check |
| 2 | `d8a28d04e` | pwfix-chkn-fix1: two phone repairs, and the fix after their check |
| 3 | `bd7c3143f` | pwfix-staff3-chk2: takedowns, pause, console facts |
| 4 | `01a6d9d71` | pwfix-takefresh: the place page reads Takes fresh |
| 5 | `83685c363` | pxcalledoff-chk2: called-off plans |

Nothing was left out. Where main already had the rest of a branch, only the branch's own changes were taken.

## Clashes, and how each was settled

| Where | Clash | Settled |
| --- | --- | --- |
| API `app.ts` (1) | Main's "answer arrived" check; the piece's parties-off gate | Both, in that order, before every route. |
| Phone `model.ts`, `save.ts` (1) | Both sides fixed the same fault: saved food needs with no chip on the page were lost. Main: `otherFood`, one save at a time. The piece: `mergeNeeds` | Main's way. `mergeNeeds` is not needed. |
| Phone `FoodConsent.tsx` (1, again in 2) | Main saves in order and copes with a lost answer. The piece reads what is saved first, so sign-up picked up again keeps an old allergy | Both. After the yes the page reads the account, ticks what was saved, and keeps the rest. **This joining was written here, so nobody else has checked it.** The piece's own test for it passes. |
| `allergy_set` event (1) | The piece sends it at sign-up; main took it out | Main: not sent. |
| Phone `Privacy.tsx` (2) | Piece 1 opens the food form with what is saved; piece 2 saves for one account only | Both. |
| `limits-pt38.test.ts`, phone `api.integration.test.ts` (2) | The same test, laid out in two ways | One copy. |
| Phone `fakeApi.ts` (2) | Main's lost sign-in answer; the piece's saved tastes and phone list | Both. |
| Contracts `people.ts`, `routes.ts` (2) | The piece's new "read my tastes" route, beside lines main changed | Added. Main's lines kept. |
| Three hand-overs and one review of pwfix-needs (2) | Wording only | Main's. |
| Web place page, `server-api.ts` (3) | Main keeps the place for 10 minutes with a tag that a venue's save drops. The piece keeps nothing | Nothing is kept. The tag stays, so the refresh after a venue's save still works. |
| Web `takes.ts` (4) | The same two, for Takes, ratings and dishes | The same. The venue's reply from main is kept. |
| `STATUS.md` (1, 3) | Entries added in the same place | Every entry kept. |

Piece 5 had no clash.

`STATUS.md` and `docs/OPEN-ITEMS.md` were compared line by line with main and every branch. No entry is missing. Three old lines in `STATUS.md` differ from the branches, because main changed them in stack-f.

In the notes the pieces brought, model names and the vendor part of branch names were taken out.

## Database steps

| Was | Now |
| --- | --- |
| `20261224080000_pwfix_pause_01_agent_pauses_on` | `20261224070300` |
| `20261224080100_pwfix_takedowns_01_swap` | `20261224070400` |

- The numbers in `STATUS.md` and the hand-overs were changed to match.
- On a database of main filled by some of main's own tests (93 made-up people, 33 plans, 83 places, 2 takedown requests) both steps ran three times. People, plans, places, events, takedown requests, pauses and the audit log did not change.
- The structure is the same after runs 1, 2 and 3, and the same as a database built from nothing (160 steps).

**Order of release:** database, then API and console, then web and phone.

## Added to docs/OPEN-ITEMS.md, dated 24 December

- **The older major.** The one the checks named, TK-M1 (a deleted Take still on the place page), is fixed by piece 4, so it is not listed. One older fault is left: the website still asks a yes for contacts, which the server cannot match. The check wrote it down without counting it. It is listed as a major because the same fault was one on the phone.
- **Venue terms blanks.** Waits for the owner.

## Counts

By the rule of 22 December the changed parts and those beside them were run, plus all database tests and all WhatsApp tests. Each API group had its own database.

| What | Result |
| --- | --- |
| Database tests (pgTAP), all 75 files | 5842 ok, 0 not ok |
| WhatsApp service | 881 passed (30 files) |
| API module whatsapp | 101 passed (12 files) |
| API module whatsapp offline, with the real SQL | 39 passed (5 files). Two earlier runs failed, see below |
| API: admin, sign-in, parties | 335 passed (15 files) |
| API: guests, no-leak, picks wiring, demo, route table | 296 passed (19 files) |
| API: people, consents, plans, takedowns, under 18, feedback | 675 passed (39 files) |
| API: integration and worker | 223 passed (17 files) |
| API modules | takes 154, ask 145, seen 20, consents 31: all passed |
| Phone: shell, Takes, Seen, party, Me, settings | 778 passed (50 files) |
| Phone: sign-up, plan, activity, feedback | 393 passed, 2 skipped (30 files) |
| Phone against the real API | 7 passed (2 files) |
| Web | 2828 passed (210 files). The name filter matched nearly every file |
| Web first-screen check | 67 pages measured, 0 over 300.0 KB. The plan page is the biggest: 298.4 KB |
| Console | 226 passed (23 files); on a database 260 passed (11 files) |
| Notices | 290 passed (17 files); on a database 125 passed (9 files) |
| Booking, finder and guardrail agents | 1282 passed (5 files) |
| Contracts | 378 passed (30 files) |
| Ranking | 358 passed (19 files); on a database 139 passed (10 files) |
| Discovery `test_pause.py`, on Postgres | 5 passed |
| Website | 38 passed. First run: 5 failed, see below |
| Type checks | api, web, phone, console, contracts, agents, notify, whatsapp, website: no errors |
| Lint of every changed code file | no errors |

**Two things failed first, and neither is a product fault as far as could be seen:**
- WhatsApp offline: the throwaway Postgres made for it lost the rights to its own folder and stopped. In a new folder all 39 passed.
- Website: 5 tests of the legal pages failed when the site's build could not find a page. Other test groups were running then. It passed 38 of 38 twice when run alone. Main passes 37 of 37.

## Failures that main has too

| What | Here | Main |
| --- | --- | --- |
| `services/whatsapp` build | Fails on a folder setting, 2 errors | The same 2; already in `STATUS.md` |

No other failure is left.

## Not run

- The rest of the API (about 80 of 170 files), the phone's place, Explore, Tonight, Ask and night pages, the ranking SQL checks, payments and the warehouse.
- Browser walks, a real phone, phone builds, the browser takedown flows, the takedown drill, and anything on staging.
- The full CI run.

## To know at landing

- **Parties are off** unless `PARTIES` is `on` (the phone: `EXPO_PUBLIC_PARTIES`). The community rules still have a "Parties and plans" part: for Nilay to decide.
- **T-N1:** look at open takedown requests when step `070400` goes in. A listing that was never published, hidden by an older request, is published if that request is rejected.
- **The API gets more reads.** The place page now asks for the place, its events, Takes, ratings and dishes on every visit.
- **The phone needs the new API** for Interests ("read my tastes").
- **Older, from the staff fix's hand-over:** the main database steps do not allow the WhatsApp `peopleSession` record. That one-to-one flow is off in staging and production.
- The plan page has 1.6 KB left before its limit.

## Verdict

**Ready for the merge session.** All five pieces are in, and no failure from this stack is left. Give `FoodConsent.tsx` one look, as the joining there is new. Database first, then API and console, then web and phone. Parties stay off.
