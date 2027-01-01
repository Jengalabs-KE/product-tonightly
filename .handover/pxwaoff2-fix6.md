# pxwaoff2-fix6: a venue's no to WhatsApp holds also while a job waits

Status: finished

Ran as: the model and the effort the brief set (effort medium; the model's name is left out of the repository). Started from `c4b5bb05c`, joined with `origin/main` (`14a90f3ab`). WhatsApp and `WA_PEOPLE_FLOW` stay off. Only the pretend host was used, with made-up people, venues and numbers.

**In short:** both majors and both minors of `.review/pxwaoff2-r6.md` (copied in) are closed.

**Check before landing:** the brief ties this repair to Nilay's yes to list 163. That yes is not in the repository. The start of this session was taken as the yes.

## Founder said

(nothing)

## What changed

1. **Major 1** (`jobs.ts`, `pageFirst`), the tried line. A venue that is off on its page counts as "as its page says" only when it has no open request left. So after a new start the off is carried out before the venue's words are read. The venue hears that no booking is open.
2. **Major 2** (`waits.ts`, new `stoppedWhileMoving`, asked by `stopWaitsElsewhere` and by `venueWhatsapp` in `routes.ts`). A STOP from the new number counts for the venue at once, also while its move there waits for another try. Messages are held, and the page says "stopped". A little more than the review's sketch:
   - The move can also wait after the code was used, when only the save failed. That counts, too.
   - It must be newer than the code and newer than the venue's last yes. So a venue that goes back to its old number on its page is on again.
   - Somebody else's claim that moves nothing does not count.
3. **Minor 1** (`services/whatsapp/src/flows/venue.ts`, `sendQueued`), the tried line. A request that was never sent goes to the number the venue has now.
4. **Minor 2**. Point 43 of the README says what is so, with the time limit below.

**The join with main.** Conflicts in three files. `STATUS.md`: both entries stay. `docs/OPEN-ITEMS.md`: rows that either side had taken out are out. `apps/api/src/modules/privacy/routes.ts` ("Keep my account"): both sides' steps are in, the no to WhatsApp first, then the parties, then the account. The consents, privacy and parties tests ran on it.

**Tests changed.** `moved-open.test.ts` is stricter: the random orders now also hold a STOP from the new number against a run from the moment it is said, and look at the page after each step. Its clock is now right at any hour. Before, its "true time" half was red at night in Nairobi, because nothing is sent then. No older test is weaker.

No switch, no settings file, no database step, no new package.

## Tests

Each database part ran on its own copy of a fresh database built from all 172 migrations.

```
services/whatsapp, whole                          Test Files  32 passed (32)   Tests  953 passed (953)
API, WhatsApp: moved-open, starts 1 to 7          Test Files  1 passed (1)     Tests  49 passed (49)
API, WhatsApp: moved-open, random, starts 8 to 15 Test Files  1 passed (1)     Tests  16 passed | 35 skipped (51)
API, WhatsApp: every-on                           Test Files  1 passed (1)     Tests  74 passed (74)
API, WhatsApp: no-table                           Test Files  1 passed (1)     Tests  19 passed (19)
API, WhatsApp: forgotten, runtime, webhook,
  jobs-while-off, no-by-other-ways                Test Files  5 passed (5)     Tests  86 passed (86)
API, WhatsApp: plan-flow, notify-outbox, pause,
  join, consent-race, called-off-vote, two-venues,
  routes, review-fixes, venue-terms               Test Files  10 passed (10)   Tests  126 passed (126)
API, WhatsApp: order-and-crash, off-holds,
  random-order                                    Test Files  1 failed | 2 passed (3)  Tests  4 failed | 39 passed (43)
  random-order again, see below                   Tests  3 passed + 4 passed (7)
API, WhatsApp: 1:1 plan flow, with SQL            Test Files  6 passed (6)     Tests  53 passed (53)
API, consents and privacy, sign-in safety,
  venue-guard                                     Test Files  7 passed (7)     Tests  153 passed (153)
API, parties (because of the join)                Test Files  7 passed (7)     Tests  114 passed (114)
API, the consents module's own                    Test Files  1 passed (1)     Tests  31 passed (31)
```

Types: `api` and `services/whatsapp` clean. Lint: `services/whatsapp` and the WhatsApp, consents and privacy parts of `api` clean.

**The red ones, and why they are not from this work:**
- `random-order`: 4 red at night in Nairobi. The same 4, with the same number of findings, are red on the source before this work. At night the test counts a request that waits for the morning as sent. Its noon half passes alone (3), and the rest passes in a scratch copy set to a time zone where it was day (4). The test was left as it is: row below under "Left".
- `no-table`: 2 red in the first round (17 of 19). The parts that ran side by side shared one counter for made-up phone numbers, so a number could come twice. With a counter for each part: 19 of 19.
- One random order of `moved-open` (start 14) was red once. It was the test's book-keeping: a STOP from the number a venue is leaving is no no at the new one. Put right, and all 30 random runs were done again.

New tests on the source before this work (red, as they should be):

```
moved-open: new start, and never sent             Tests  9 failed (of 9)
moved-open: the move waits, and a STOP            Tests  8 failed | 5 passed (13)
review-fixes (services/whatsapp)                  Tests  1 failed | 37 passed (38)
```

The 5 that pass there guard a yes that must not get lost: no STOP, back to the old number, a STOP from before the code or from a number left behind, somebody else's claim.

Not run: the rest of the api, `services/notify`, web, phone, admin, site, the database's own SQL tests, the bundle, a real phone or the real host.

## Done when

| Asked | Now |
| --- | --- |
| 1, major 1, as tried, with a test that starts the worker anew in between | Yes, 8 tests: page's off and change of owner, new start and failed save, two kinds of words |
| 2, major 2, messages held and the page says so | Yes, 8 tests, and the random orders |
| 3, minor 1 as tried; point 43 of the README true | Yes, 2 tests; yes |
| Counts are in this file | Yes |
| Pushed | Yes, on this session's branch |
| No test runs any more | Yes; the local database is stopped, too |

## Known limits

1. A STOP from the number a venue is moving to counts until the code for it runs out (7 days), also when the move is never carried out. Another venue on the old number waits as long. The venue can end it itself: its number once more on its page, or START.
2. After those 7 days, a venue whose move was never carried out is on at its old number again.
3. The limits of `.handover/pxwaoff2-fix5.md` still stand, but for its first one, which is closed.

## Left

- One new row in `docs/OPEN-ITEMS.md` (limits 1 and 2). It takes the place of the row "pxwaoff2-fix5, a no from a number that is not the venue's yet". The other rows of pxwaoff2 stay.
- `random-order.test.ts` is red when it runs at night in Nairobi (21:00 to 09:00). Older than this work.
- A check by somebody who did not write this.
