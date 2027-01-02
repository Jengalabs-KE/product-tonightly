# pxwaoff2-fix7: a venue's no to WhatsApp, for that venue and no other

Status: finished

Ran as: the model and the effort the brief set (effort medium; the model's name is left out of the repository). Started from `6f69a192a`, joined with `origin/main` (`780db35d6`). WhatsApp and `WA_PEOPLE_FLOW` stay off. Only the pretend host was used, with made-up people, venues and numbers.

**In short:** both majors, minor 1 and rows A and B of `.review/pxwaoff2-r7.md` (copied in) are closed. What is left of B has its row. One line of the brief is not met to the letter: when one venue switches off on its page, another one on the same number still waits until that off is carried out. That is the older rule, and an older test asks for it. See "To decide".

## Founder said

(nothing)

## What changed

1. **Major 1** (`sender.ts`, `venue.ts`, `runtime.ts`, `waits.ts`). The sender says whose request a message is about. Only the move of that venue holds it. Another venue on the old number gets its requests, its reminders and its answers; the venue that said no stays held.
2. **Major 2** (`waits.ts`, `stoppedWhileMoving`). It asks for the time of the venue's last yes, which a pause by staff does not touch. The hand tests of `moved-open` now run on the database's clock, where it is always the middle of the day.
3. **Minor 1** (`services/whatsapp/src/flows/venue.ts`). A request that went out and was not saved stays with the number that has it. A little more than was tried: the number comes from the send's own row, so it is also right when the venue has moved twice, and when the first request (not only a queued one) is done again.
4. **Row A** (`jobs.ts`, `pageFirst`), as tried.
5. **Row B** (`routes.ts`, `putVenueWhatsapp`), as tried, and one line in `persist.ts`: the same holds when the page speaks at the very moment the older code is being saved. The page's yes is tried again when the database breaks a deadlock, as the page's off is.

**The join with main.** `STATUS.md`: both entries stay. Two conflicts. `consents/routes.ts`: main's rule (only the two WhatsApp answers) and this branch's call (`tellWhatsapp`) are both in. `docs/OPEN-ITEMS.md`: both sides' rows; the row "pxaiyes round 1, #4" is main's newer one.

No message was sent, no new package, no database step, no switch.

## Random runs

100 runs (`OWN_SEEDS=1-100`), 7 steps each, two venues on one number. A job waits, fails, is tried again, can not be saved, or the worker starts anew or dies. Half of the moves wait for another try, and then that venue speaks again. In 1 run of 4 no code is ever carried out.

| | In 100 runs |
| --- | --- |
| Steps with a no | 285 |
| Looks at a page, each with a new request | 3,000 |
| Requests that went out | 951 |
| Looks at an older request after a no | 7,645 |
| Messages after a no | 0 |
| A page that says "on" after a no, or a request to a venue whose page does not say "on" | 0 |
| A venue held by another's move or STOP | 0 |
| A venue not at the number its page named last | 0 |
| A venue that is on, held while the other's off on its page waits as a job | 83 looks, in 36 runs; each went after it |
| A venue held while its own new yes waits as a job | 27 looks |

The same runs, starts 1 to 40, with all the changes taken out: 7 of 40 red. So they can see the faults.

Left out on purpose: a code for a second new number while the one before is used and not saved. That is what is left of row B.

## Tests

Each part ran on its own copy of a database built from all 175 migrations.

```
services/whatsapp, whole                          Test Files  32 passed (32)   Tests  954 passed (954)
API, WhatsApp: moved-open, by hand                Test Files  1 passed (1)     Tests  56 passed | 9 skipped (65)
API, WhatsApp: moved-open, random, starts 1 to 9  3 parts, each                Tests  6 passed | 59 skipped (65)
API, WhatsApp: two venues, random, 1 to 100       10 parts, each               Tests  10 passed | 62 skipped (72)
API, WhatsApp: every-on                           Test Files  1 passed (1)     Tests  74 passed (74)
API, WhatsApp: no-table                           Test Files  1 passed (1)     Tests  19 passed (19)
API, WhatsApp: forgotten, runtime, webhook,
  jobs-while-off, no-by-other-ways                Test Files  5 passed (5)     Tests  86 passed (86)
API, WhatsApp: plan-flow, notify-outbox, pause,
  join, consent-race, called-off-vote             Test Files  1 failed | 5 passed (6)   Tests  1 failed | 66 passed (67)
  consent-race again, see below                   Test Files  1 passed (1)     Tests  20 passed (20)
API, WhatsApp: two-venues, routes, review-fixes,
  venue-terms, off-holds                          Test Files  5 passed (5)     Tests  80 passed (80)
API, WhatsApp: order-and-crash, random-order      Test Files  2 passed (2)     Tests  22 passed (22)
API, WhatsApp: 1:1 plan flow, with SQL            Test Files  6 passed (6)     Tests  53 passed (53)
API, consents and privacy                         Test Files  7 passed (7)     Tests  71 passed (71)
API, sign-in safety, venue-guard, party privacy   Test Files  3 passed (3)     Tests  112 passed (112)
API, the consents module's own                    Test Files  1 passed (1)     Tests  31 passed (31)
```

Types: `api` and `services/whatsapp` clean. Lint: `services/whatsapp` and the WhatsApp, consents and privacy parts of `api` clean.

**Red in the first round, green alone.** Ten parts ran side by side then, on databases already full from the random runs:
- `consent-race`: 1 test ran out of its 30 seconds.
- `services/whatsapp`: 1 test ("400 mixed inputs") ran out of time, 953 passed.
- `no-table`: 3 red of 19. The first ran out of its 120 seconds. The two after it failed in their set-up ("messages come before the no") or in their count; the likely cause is the first one still running.

Each was run again, the two API parts on a fresh database, with no change to code or test: all green, as above.

After these runs only words changed: this file, `STATUS.md`, `docs/OPEN-ITEMS.md`, the README and one comment in `waits.ts`. Types and lint ran after that, too.

**New tests without their change** (red, as they should be; each change alone taken out of a scratch copy; 22 tests in these parts):

```
major 1                                           Tests  5 failed | 17 passed | 43 skipped (65)
major 2                                           Tests  1 failed | 21 passed | 43 skipped (65)
minor 1                                           Tests  1 failed | 21 passed | 43 skipped (65)
minor 1, services/whatsapp, review-fixes          Tests  1 failed | 38 passed (39)
row A                                             Tests  8 failed | 14 passed | 43 skipped (65)
row B, routes.ts                                  Tests  5 failed | 17 passed | 43 skipped (65)
row B, the line in persist.ts                     Tests  1 failed | 21 passed | 43 skipped (65)
```

One new test passes without its change: staff's pause while the code was not looked at. The review says that this form held before; the test guards it.

Older tests: no expectation was changed. `moved-open` runs on a truer clock. The "true time" half of its random orders no longer steps back 12 hours at night.

Not run: the rest of the api, `services/notify`, web, phone, admin, site, the database's own SQL tests, the bundle, a real phone or the real host.

## Done when

| Asked | Now |
| --- | --- |
| 1, major 1 | Yes, 5 tests |
| 2, major 2, and the clock of the hand test | Yes, 2 tests; yes, and no weaker |
| 3, minor 1 | Yes, 2 tests |
| 4, rows A and B; what is left of B is a true row | Yes, 8 and 5 tests; yes |
| 100 random runs: 0 messages after a no, the page says what is done | Yes, but for the hold in the next line |
| 100 random runs: 0 venues held by another's no | For a move or a STOP: 0. For the page's off: no, 83 looks of 3,000, until its job has run |
| Each new test red without its change | Yes, but for the one named above, which is a guard |
| Counts are in this file | Yes |
| Pushed | Yes, on this session's branch |
| No test runs any more | Yes; the local database is stopped, too |

## To decide

Two venues on one number, one switches off on its page. Until that job has run, requests to the other one wait, while its page says "on". If the job fails and is tried again, the wait is as long. `two-venues.test.ts` asks for exactly this ("for neither"), and the review did not count it as a fault, so it was left. Now that a message says whose it is, holding only the venue that is off looks like a small change. It would turn that older test around, so it needs a yes.

## Known limits

1. A STOP from a number a venue is moving to counts until the code for it runs out (7 days), now for that venue only. After that, a venue whose move was never carried out is on at its old number again.
2. What is left of row B: two codes for two new numbers, the older one used and not saved. The venue ends at the older number, on. By reading, not tried: a number that staff write down does not end an older code that waits, either.
3. The other limits of `.handover/pxwaoff2-fix5.md` still stand.

## Left

- Three rows in `docs/OPEN-ITEMS.md`, in place of "pxwaoff2-fix6, a move that is never carried out": limit 1, limit 2 (major, before WhatsApp is on) and "To decide". The other rows of pxwaoff2 stay.
- The one check by somebody who did not write this.
