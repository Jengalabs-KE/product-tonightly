# pxwaoff2-fix4: a venue's no on WhatsApp holds. Check round 5, short

Reviewed commit: `d049054ee`, against `8e0cdfa37` and `origin/main` `d9959bbac` (it merges without a conflict)
Blockers: 0
Majors: 1 (main too: older, not touched and not caused here, and smaller here than on main)
Minors: 4 (minor 1 is new with this change; minors 2 and 3 are main too; minor 4 is words only)
Tests: pass
Verdict: may it land: **yes**. The major gets a row and must be repaired before WhatsApp is switched on. A repair was tried: 2 lines.

The checker did not write the code. Made-up people, venues and numbers only, the pretend WhatsApp host, and local throw-away databases built from all 170 migrations. WhatsApp stayed off.

**In short:** both majors of round 4 are closed, and so are its three minors. The list of places that write a venue's state is whole. In 80 random runs no booking request went out after a no, also with a no in the very moment of a save. One older fault came up beside it: a request that was already open.

**Why yes, with a major open:** it is on `main` today. This work closes part of it and widens nothing. It needs WhatsApp to be on. Not landing would keep `main` with that one and with everything that is closed here.

## 1. The findings of round 4

| Round 4 | Now | How it was checked |
| --- | --- | --- |
| Major 1, a code that comes in a second time | Closed | The builder's tests, red on the old source. The checker's random orders send old codes again, before, beside and after an off. |
| Major 2 A, an off while the worker carries out the "on" | Closed | The same. The off was put before the save, and beside it with 0 to 11 thousandths of a second between. |
| Major 2 B, an off while the worker handles a STOP | Closed | Own table: STOP to either number, off, on, and both in either order in the middle, with and without a START after it. 16 of 16 right. |
| Minor 1, a number that is no longer needed | Closed for a page's off | Own cases: the account linked or not, the venue wrote in between or not. After a STOP the number stays, like any number that wrote to us itself. That is no fault. |
| Minor 2, a page that says "on" while nothing goes | Closed | The builder's 96 orders ran. In the random runs: 0. |
| Minor 3, the random test and the hour | Closed | It runs at noon and at the true time. Start 13 is red on the old source at both. |

## 2. Is the list whole?

**Yes.** The checker searched first and compared after: the table, the gateway's own record of venues, every caller, the SQL of all migrations, and the console.

- The table is written in 7 places in the code: 4 in `routes.ts`, 1 in `adapters.ts`, 2 in `persist.ts`. All are in the list. In SQL only the nightly clean-up deletes rows, after 7 years. The list names it.
- The gateway's own record changes in 8 places and by one direct assignment (`venue.ts`, `venueStop`), which is saved right after. All are in lines 1 to 5 and 8 to 12.
- The test that guards the list reads the code, not the migrations. A later SQL function that writes the table would not be seen by it.
- One place that writes nothing, and should, is minor 2.

## 3. The checker's own probe, random orders

80 runs from 70 different starts, 7 or 8 steps each, half with a clock at noon and half at the true time. In each: one venue, one on a person's own number, one with no saved row yet, two on a number, two on a person's own number. It used the real pages and real codes: off, on, a new number, a new code, an old code again, STOP and START to either number, a change of owner, staff's yes, staff's pause, an account that goes, and an off at one moment with a START, a STOP or a code. The worker ran, stood still, died, could not save, or the host was down. On top of that came 1,031 moments in which an off, a change of owner or an "on" was said right before or beside a save.

| Asked | Found |
| --- | --- |
| A new request to a venue after its no | 0 in 9,240 checks. 2,112 requests went, all to venues that were on. |
| The page says "on" after a no | 0 |
| A yes made up: the gateway holds one after a no | 0 |
| A false "off" | 0 |
| A page that says "on" while nothing goes | 0 |
| A yes that is lost, one venue on its number | 0 |
| A job that ended as failed | 0 |
| A later message about an open request, after a no | 1 run: the major below |

The same probe on `8e0cdfa37`: 5 of 6 starts red, 32 findings. So it can see the faults that were repaired.

What it flagged and is no fault: in 3 runs a venue had moved to a new number, was on, and its open request went on at the old one.

The builder's own random orders, for people and venues, with five other starts (101 to 105): all green.

## 4. Did this change break or open anything?

- One small thing: minor 1.
- A booking answer still arrives when another venue on the number is carried out first. That other venue's requests now go, too. On `8e0cdfa37` they did not.
- A number is not lost when the last venue the gateway knows goes off while another venue's yes for the number still waits.
- Older tests: none was taken out, none is weaker. The random test asks more than before.
- No migration, no switch, no settings file.

## Majors

**1. A request that is still open can bring later messages to a number the venue has left, after its no. Main too.**
`services/whatsapp/src/flows/venue.ts:657` (`venueStop`), `:700` (`venueOptOut`).
- When: a venue moved to another number while a request was open, and then its no came as a STOP. The open request is looked for by the new number only, so it stays open. At most two messages follow: the reminder and the closing one. A page's off or a change of owner after that STOP does not close it either.
- No new request goes, and the pages say what is so.
- Smallest fix: a no closes the open requests of the venue itself as well as those of the number. 2 lines.
- Tried: the fault yes, the fix yes. All tests of `services/whatsapp`, `every-on`, `two-venues` and `order-and-crash` stay green with it.
- `main` too: yes, and there also after a page's off and after a change of owner. Those two are right here and at `8e0cdfa37`. This change does not touch it.

## Minors

**1. The page's off can answer "Busy. Try again." when staff verify another claim for the same venue at that moment. New with this change.**
`apps/api/src/modules/whatsapp/routes.ts:124` (`deleteVenueWhatsapp`).
- When: both are saved together, and the other claim still has an unused code. The off now takes the codes first and the row after. Staff's step takes them the other way round, so the database ends one of the two.
- Why minor: no no is lost. In 56 tries the venue was off each time, by the page or by the change of owner, and the person is told. At `8e0cdfa37` and on `main` it does not happen.
- The README line "Everybody locks the codes first" (point 41) is not true for staff's step.
- Smallest fix: try the off again by itself, with `retrying`, which the same file uses for a person's off. 2 lines.
- Tried: the fault yes, the fix yes: 40 tries, no "Busy" for the page. One of the 40 went to staff, who can press again. Six owners were told that the venue is no longer theirs, which was true.
- `main` too: no.

**2. A new owner does not stop requests to the old number when the old owner's account was already gone. Main too.**
`apps/api/src/modules/whatsapp/adapters.ts:597` (`verifyClaim`, `if (ended.length)`); the console's own step in SQL (`private.admin_claim_decide`) does not stop them either.
- When: the account's end has ended its claim, so the next claim finds none to end and does not count as a change of owner. The page says "on", and requests go on to the number that was set up before.
- Why minor: nobody said no, and the new owner's page shows it and can turn it off. But the code says that guests' first names and party sizes must not go on to a former owner's number.
- Smallest fix: count it as a change of owner when the venue had a verified claim before. 2 lines, and the same in the SQL step.
- Tried: the fault yes, the fix yes in the code, no in SQL. The console's step was read, not run.
- `main` too: yes.

**3. An "on" by the page in the moment its off is being carried out is lost. Main too.**
`apps/api/src/modules/whatsapp/persist.ts:236` (`venue`).
- When: the owner switches off and at once on again, and the second lands before the first is saved. The page says "on", and a moment later "off". It errs to no.
- Smallest fix: when the gateway saves the page's off and the row says on, leave the row: its job is waiting. 1 line.
- Tried: the fault yes, the fix yes; all 74 tests of `every-on` stay green.
- `main` too: yes.

**4. Two lines of the README say a little more than is so.**
`apps/api/src/modules/whatsapp/README.md`, point 41 (see minor 1) and point 42: the number is forgotten after a page's off, not after a STOP.
- Smallest fix: two words each. Tried: no. `main` too: no.

## Tests

Tests: pass

```
every-on, groups 1 to 5                           Tests  27 passed | 47 skipped (74)
every-on, groups 6 to 9                           Tests  38 passed | 36 skipped (74)
every-on, a page's yes and STOP, the list         Tests   9 passed | 65 skipped (74)
two-venues, venue-terms, routes                   Test Files  3 passed (3)     Tests  41 passed (41)
order-and-crash, no-by-other-ways, off-holds      Test Files  3 passed (3)     Tests  52 passed (52)
jobs-while-off, forgotten, runtime,
review-fixes, webhook                             Test Files  5 passed (5)     Tests  88 passed (88)
plan-flow, notify-outbox, pause, join,
consent-race, called-off-vote                     Test Files  6 passed (6)     Tests  67 passed (67)
The table, venues                                 Tests   3 passed | 16 skipped (19)
random-order, starts 13, 14 and 15                Tests   2 passed | 5 skipped (7), each
random-order, people                              Tests   1 passed | 6 skipped (7)
random-order, starts 101 to 105                   Tests   3 passed (3), each
services/whatsapp, whole                          Test Files  31 passed (31)   Tests  937 passed (937)
```

Types: `api` and `services/whatsapp` clean. Lint: `services/whatsapp/src` and the WhatsApp part of `api` clean.

New tests on the source of `8e0cdfa37` (red, as they should be):

```
every-on, groups 1 to 5                           Tests  12 failed | 15 passed | 47 skipped (74)
every-on, groups 6 to 9                           Tests  14 failed | 24 passed | 36 skipped (74)
every-on, a page's yes and STOP, the list         Tests   7 failed | 2 passed | 65 skipped (74)
two-venues                                        Tests   2 failed | 18 passed (20)
random-order, starts 13 and 14                    Tests   2 failed | 2 passed | 3 skipped (7)
shared-number (services/whatsapp)                 Tests   1 failed | 11 passed (12)
```

The new ones that pass there guard what was right already.

With the tried repairs, in a scratch copy:

```
every-on, whole                                   Tests  74 passed (74)
two-venues, order-and-crash, routes, venue-terms  Test Files  4 passed (4)     Tests  56 passed (56)
services/whatsapp, whole                          Test Files  31 passed (31)   Tests  937 passed (937)
```

The checker's own probes ran in scratch copies. They are not in the repository.

Not checked:
- A real phone, a real WhatsApp number, the real host.
- The rest of the api, `services/notify`, web, phone, admin, the database's own SQL tests and the bundle. The builder ran the first two and the bundle.
- The people part of the table in `no-table`, and the 1:1 plan flow without a database.
- The builder's list of guards taken out one at a time was not repeated.
- How the venue page shows "Busy. Try again.": not opened in a browser.

## Ready rows for docs/OPEN-ITEMS.md

| Where from | File | What | Weight |
| --- | --- | --- | --- |
| pxwaoff2 round 5, #1 | `.review/pxwaoff2-r5.md`; services/whatsapp/src/flows/venue.ts (`venueStop`, `venueOptOut`) | A booking request that is still open when a venue moves to another number stays open after the venue's STOP, so up to two later messages can reach the old number. Fix, tried, 2 lines: a no closes the open requests of the venue itself as well as those of the number. Add a test. On `main` before this work too. | major, before WhatsApp is on |
| pxwaoff2 round 5, minor 1 | `.review/pxwaoff2-r5.md`; apps/api/src/modules/whatsapp/routes.ts (`deleteVenueWhatsapp`) | The page's off can answer "Busy. Try again." when staff verify another claim for the venue at that moment. The venue is off all the same. Fix, tried, 2 lines: `retrying` around it, as for a person's off. Set README points 41 and 42 right with it. | minor, before WhatsApp is on |
| pxwaoff2 round 5, minor 2 | `.review/pxwaoff2-r5.md`; apps/api/src/modules/whatsapp/adapters.ts (`verifyClaim`); `private.admin_claim_decide` | When the old owner's account is already gone, a new owner does not count as a change of owner, and requests go on to the number that was set up before. Fix, tried in the code, not in SQL: count it when the venue had a verified claim before. The SQL half needs a migration. On `main` before this work too. | minor, before WhatsApp is on |
| pxwaoff2 round 5, minor 3 | `.review/pxwaoff2-r5.md`; apps/api/src/modules/whatsapp/persist.ts (`venue`) | Off and at once on again on the page: the "on" can be lost while the off is being saved. It errs to no. Fix, tried, 1 line: a saved page's off leaves a row that says on since. On `main` before this work too. | minor |
