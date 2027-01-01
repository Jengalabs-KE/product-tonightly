# pxwaoff2-fix3: a venue's no on WhatsApp holds, repair of round 3

Status: finished

Ran as: opus, effort medium (as the brief sets it). Started from `origin/claude/pxwaoff2-fix2-2vrcqg` (ffb4a8eed), with `origin/main` (467162255) merged in without a clash. WhatsApp and `WA_PEOPLE_FLOW` stay off. Only the pretend host was used, with made-up people, venues and numbers.

**In short:** major 1 and minors 1, 2 and 4 are closed, each with tests. Minor 3 is a row. The table of noes has 701 lines, none wrong. No database step, no settings file, nothing deleted that was not deleted before.

## Founder said

(nothing)

## What changed

1. **Major 1, a venue's off on its page** (`apps/api/src/modules/whatsapp/jobs.ts`, `persist.ts`).
   - Before a message from a number is read, every off that a page saved for a venue on it is carried out (`pageOffFirst`, beside `noFirst`). A change of owner counts as well.
   - The same runs before a STOP whose words are gone. Without it, that STOP took the place of the page's off, and a later START could undo it.
   - A page may say off in the very moment a START is being handled. The save no longer clears that off.
2. **Minor 1, jobs at rest** (`rest.ts`, `server-main.ts`). With WhatsApp on, the API wakes them at its start and once a minute after. If the WhatsApp worker does not start, the health check now sees what waits.
3. **Minor 2, a venue's number that is its owner's own** (`jobs.ts`, `forgetNumber`). It is saved again when it is kept for the venue. If the worker started again before that, the number comes from the venue's own row. Nothing in the saved row says whose it was.
4. **Minor 4, a STOP is the number's** (`services/whatsapp/src/flows/venue.ts`, `gateway.ts`). Every venue on the number is marked, by a word on either of our numbers, a tap on "Stop", or a STOP whose words are gone. A venue that is off on its page keeps the page's word. A tapped "Stop" marked no venue before, also not a single one.
5. **Minor 3** is a row in `docs/OPEN-ITEMS.md`, below the one for a changed number.
6. The stop that the booking agent keeps for a venue was left alone, as asked.

**Found by the new random orders, not repaired** (it is beside these points, was there before, and errs to no): a venue turns requests on again on its page, and the worker starts anew before it has carried that out. The page then says "on" and nothing goes. New row in `docs/OPEN-ITEMS.md`. The random test leaves out this one question for a venue that was turned on again.

## Tests: what is new

- `no-table.test.ts`: START before the off and handled after it, and START after the off, for one venue and for two on the number, with all seven things that fail: 28 new lines. The venue that says no is the one the number speaks for.
- `random-order.test.ts`: venues in random orders, from three fixed starts. One venue, one on a person's own number, two on a number (twice), two on a person's own number. The older test for people is as it was. One more start (21) was tried and is right.
- `two-venues.test.ts`: 13 new tests. `jobs-while-off.test.ts`: 1 new. `shared-number.test.ts`: 1 new.
- One older test changed: "the API puts them to rest ... and touches nothing with it on" now asks that it wakes them, which is minor 1. No other older test changed.

| A venue's way to say no | Lines | Wrong now | On the old code |
| --- | --- | --- | --- |
| off on its page | 49 | 0 | red |
| its STOP on WhatsApp | 35 | 0 | right |
| one of two on the number, on its page | 49 | 0 | red |
| the people's lines | 568 | 0 | not run again |

New tests on the source of round 3 (red, as they should be):

```
two-venues, jobs-while-off                           Tests  14 failed | 35 passed (49)
random-order, the venue part                         Tests  3 failed | 1 skipped (4)
no-table, the venue part                             Tests  2 failed | 1 passed | 16 skipped (19)
shared-number (services/whatsapp)                    Tests  1 failed | 9 passed (10)
```

The new test that passes there guards what was right: with no venue on the number any more, it goes with the account.

One guard taken out at a time, on `two-venues` (17 tests):

```
The page's off is not carried out first              5 failed | 12 passed
Nor before a STOP whose words are gone               1 failed | 16 passed
The save clears an off that came meanwhile           1 failed | 16 passed
The number is not read from the venue's own row      1 failed | 16 passed
The number is not saved again                        1 failed | 16 passed
A STOP marks one venue only                          3 failed | 14 passed
```

## Tests: the counts

Local PostgreSQL (Supabase in Docker). Each part had its own copy of a fresh database built from all 170 migrations. Up to four parts ran side by side. No GitHub workflow was run.

```
The table, off in the app                            Tests  4 passed | 15 skipped (19)
The table, STOP                                      Tests  4 passed | 15 skipped (19)
The table, account to be deleted                     Tests  4 passed | 15 skipped (19)
The table, account gone                              Tests  4 passed | 15 skipped (19)
The table, venues                                    Tests  3 passed | 16 skipped (19)
WhatsApp set, the other files, part 1 of 3           Test Files  6 passed (6)     Tests  90 passed (90)
part 2                                               Test Files  6 passed (6)     Tests  64 passed (64)
part 3                                               Test Files  6 passed (6)     Tests  95 passed (95)
Whole api test set, part 1 of 12                     Test Files  15 passed (15)   Tests  194 passed (194)
part 2                                               Test Files  15 passed (15)   Tests  199 passed (199)
part 3                                               Test Files  15 passed (15)   Tests  240 passed (240)
part 4                                               Test Files  15 passed (15)   Tests  273 passed (273)
part 5                                               Test Files  15 passed (15)   Tests  145 passed | 5 expected fail (150)
part 6                                               Test Files  15 passed (15)   Tests  185 passed (185)
part 7                                               Test Files  15 passed (15)   Tests  248 passed | 4 expected fail (252)
part 8                                               Test Files  15 passed (15)   Tests  311 passed (311)
part 9                                               Test Files  15 passed (15)   Tests  209 passed (209)
part 10                                              Test Files  15 passed (15)   Tests  165 passed (165)
part 11                                              Test Files  15 passed (15)   Tests  223 passed (223)
part 12                                              Test Files  14 passed (14)   Tests  222 passed (222)
Takes                                                Test Files  11 passed (11)   Tests  155 passed (155)
Ask                                                  Test Files  20 passed (20)   Tests  191 passed (191)
Seen                                                 Test Files  2 passed (2)     Tests  20 passed (20)
Consent unit tests                                   Test Files  1 passed (1)     Tests  31 passed (31)
Editorial, freshness, advisory                       Tests  6 passed (6), 20 passed (20), 39 passed (39)
1:1 plan flow, with its SQL on a database            Test Files  6 passed (6)     Tests  53 passed (53)
services/notify without a database                   Test Files  18 passed (18)   Tests  292 passed (292)
services/notify on a fresh database                  Test Files  10 passed (10)   Tests  132 passed (132)
services/whatsapp, whole                             Test Files  31 passed (31)   Tests  935 passed (935)
```

Types and lint: api, services/whatsapp and services/notify clean. The api bundle builds.

Not run: web and phone, the database's own SQL tests, and the health check itself (only its question to the database). None of their files changed here.

## Done when

- Major 1 closed with tests: yes.
- Minors 1, 2 and 4 closed with tests: yes.
- Minor 3 is a row beside the one for a changed number: yes.
- The counts are here: yes.
- It is pushed: yes. No test runs any more: yes.

## Known limits

1. Two venues on one number, STOP, then START to the venue number: one of the two turns on, the other does it on its page. Both pages say what is so. It errs to no (row in OPEN-ITEMS).
2. A venue on again just before the worker starts anew: the page can say "on" while nothing goes (new row in OPEN-ITEMS).
3. A STOP that is being handled in the very moment the page says off can still be written down as the reason. Requests are off either way, but a later START could then turn them on. It needs both within one unit of work, and was not tried.
4. A venue's number that is its owner's own, with the owner silent for 12 months: the nightly clean-up takes the row away and the worker saves it again, each night. Nothing is sent by that.
5. The other limits of `.handover/pxwaoff2-fix2.md` still stand, but for its number 3, which is limit 1 here.

## Left

- The rows in `docs/OPEN-ITEMS.md` named above.
- `people.migration.sql` must move into `supabase/migrations` before `WA_PEOPLE_FLOW=1` (row in OPEN-ITEMS).
