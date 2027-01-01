# pxwaoff2-fix5: a venue's no holds also for an open request. Check round 6, short

Reviewed commit: `c4b5bb05c`, against `d049054ee` and `origin/main` (`c4c1100f9`, the main it was joined with)
Blockers: 0
Majors: 2 (both main too: older, not caused here; the repair makes both smaller and closes neither)
Minors: 2 (one is main too, one is words only)
Tests: pass
Verdict: may it land: **yes**. The two majors get rows and must be repaired before WhatsApp is switched on.

The checker did not write the code. Made-up people, venues and numbers only, the pretend WhatsApp host, local throw-away databases built from all 171 migrations. WhatsApp stayed off.

**In short:** the major of round 5 and its minors 1, 3 and 4 are closed by their own triggers. Minor 2 is closed in the code; its SQL half is open and has its row. The repair broke and opened nothing that was found. In 96 random runs nothing went out unasked after a no that the venue gave from its own number. Two older, narrow gaps came up, both when a job has to wait or is tried again.

**Why yes, with two majors open:** both are on `main` today, need WhatsApp to be on, and end sooner with this work than without it. Not landing would keep them and bring back everything that is closed here.

**Main has moved** to `f0d22ad67` since. It joins with one conflict, in `STATUS.md` only. Nothing in the WhatsApp or consents code changed there.

## 1. The findings of round 5

| Round 5 | Now | How it was checked: here / on `d049054ee` |
| --- | --- | --- |
| Major: an open request at a number the venue has left, after its STOP | Closed | STOP to either of our numbers, and a venue that moved twice with a request open at each number: no message more, also after a later START. / Reminder and closing words went. |
| Minor 1: the page's off answers "Busy" beside staff's step | Closed | 40 tries at one moment, with no pause put in: 0 "Busy", the venue off 40 of 40, staff's step lost 0 times. In 36 the page said that the venue is no longer theirs, which was true. / 36 of 40 "Busy". |
| Minor 2: a new owner after the old account went | Closed in the code. SQL half open, has its row | By papers: off, nothing goes. By a code with the new owner's own yes: on, requests go, so that yes is not lost. / By papers: on, requests went. |
| Minor 3: an "on" while the off is being saved | Closed | 24 tries at different moments: "on" kept 16 of 16, and off, on, off ended as off 8 of 8. / "On" lost in 7 and 8 of 16 (two runs). |
| Minor 4: two lines of the README | Closed | Read against the code. Points 41 and 42 are right now. The new point 43 says a little too much: minor 2 below. |

## 2. Did the repair break or open anything?

No. Asked one by one, the same on `d049054ee` unless said:

| Asked | Found |
| --- | --- |
| A yes that is lost | 0. In 189 cases where the last word was a yes, the page said on and a request went. |
| A request that ends though the venue said nothing | 1 kind: a request that was never sent (minor 1). It ends the same way on `d049054ee`, so it is not from this repair. |
| Two venues on one number, one has moved and says no | The other one's open request goes on. Its new request waits for the no to be carried out and then goes, once. Closing words that waited arrive. On `d049054ee` the messages did not wait. |
| STOP from the number the venue has left | Ends what is open there. The venue stays on at its new number, and new requests go there. |
| Words that are no STOP | End nothing. |
| A move to a number that said STOP, and START later | The old request stays over, new ones go. |
| A message after a no | Majors 1 and 2. No other. |

**No fault, for the record:** a venue switches off and at once on again with a new number, before the off was carried out. Its open request goes on at the old number. Its last word was a yes.

## 3. Random orders

96 runs from 48 starts, half at noon, half at the true time, 8 steps each. Requests were asked for before each word. In each run: two venues alone on a number, and two together on one. Words: a new number, an old one, the other venue's number, off, on, STOP and START to and from new and old numbers, an old code, a change of owner, an account that goes, the venue's answers, the organiser's answer to another time, and two words at one moment. The worker ran, stood still, died, could not save, did only one kind of job, or the host was down.

| | In 96 runs |
| --- | --- |
| Requests asked for / sent at once | 2,424 / 1,258 |
| Looks at a request after a no | 15,355 |
| Messages that went unasked after a no (major 2 is counted below) | 0 |
| A page that says "on" after a no (not asked while a move waits: major 2) | 0 |
| A yes that is lost | 0 |
| A page that says "on" while nothing goes, or the other way round | 0 |
| A booking answer to a venue that was off and wrote to us | 3 (major 1) |
| Messages while a move and a STOP from the new number both wait | 10 (major 2; counted, not held against a run) |
| A request that was never sent and ended | 1 (minor 1) |
| Messages that rightly went on after a move without a no | 151 |

The same probe on `d049054ee`, starts 201 to 204: 8 runs, 3 red, 8 findings. On `c4b5bb05c` the same 8 runs are green. So it can see what was repaired.

The first round of it was red in 6 runs. Two of those were major 1 and one was minor 1. The other three were mistakes of the probe: a noon clock that was set back at each step, and a START after a yes on the page that was counted as no yes. They were put right, and all 96 runs were done again.

One ordinary message (not a STOP) used up its 8 tries, because the probe let the worker fail that often. That is as designed.

## Majors

**1. A venue that is off gets a booking message when it writes to us, if its off still waits and the worker has started anew. Main too.**
`apps/api/src/modules/whatsapp/jobs.ts:275` (`pageFirst`).
- Trigger: the page's off or a change of owner is saved but not carried out yet. The worker starts anew in that moment, or a save of it fails. Then the venue writes something. After such a start the gateway already knows that the venue is off, so the step that would end its open request is left out. The words are read as an answer to that request.
- What goes: one message, with the guest's first name, party size and time. When the venue names a time, the organiser can be told of it, too.
- It is an answer to the venue's own words. Nothing goes unasked: the timers stay silent. But it is a booking message after a no, so it is a major by the measure of this check.
- Here the request ends right after it. On `d049054ee` and on `main` it stays open.
- Smallest fix, 1 line: a venue is "as its page says" only when it also has no open request: `... revokedBy === "page" && !gw.ctx.bookings.open().some((b) => b.venueId === r.placeId)`.
- Tried: the fault yes, the fix yes. The venue then gets the plain answer that there is no open booking. All suites named under "Tests" stay green, and the runs that had shown it are green.

**2. A STOP from the new number does not count for the venue while its move to that number still waits. Main too.**
`apps/api/src/modules/whatsapp/waits.ts:76` (`stopWaitsElsewhere`); the builder's known limit 1, which has a row as "minor".
- Trigger: the code from the new number could not be handled at its first try and waits for the next one (about 9 seconds at first, longer later). A STOP that follows it from the same number does not wait. Until the code is handled, the venue is still on at its old number.
- What goes in that time: the reminder of an open request, and also a new request, to the old number. The page says "on".
- Once the code is handled, all is right: the venue is stopped and its requests are over. On `d049054ee` and on `main` the open ones went on after that, too.
- Why not "minor": the venue has said no, a request goes, and the page says "on". The number that said STOP itself gets nothing.
- Smallest fix: for as long as a code of the venue for another number is unused, and that number has said STOP since the code was made, treat it like a STOP that waits: hold the messages, and let the page say "stopped". About 10 lines, in `waits.ts` and in `venueWhatsapp` of `routes.ts`.
- Tried: the fault yes, the fix no.

## Minors

**1. A request that waits to be sent goes to the number the venue had when it was asked for, or ends unsent. Main too.**
`services/whatsapp/src/flows/venue.ts:318` (`sendQueued`).
- Trigger: a request waits for the morning, or for another venue's no on the number, and the venue moves meanwhile. In the first case the old number gets it. In the second it ends unsent, though the venue is on.
- Why minor: nobody said no, and the booking agent is told that it did not arrive.
- Smallest fix, 1 line: before the first send, take the number the venue has now: `if (venue) b.venueHash = venue.phoneHash;`.
- Tried: the fault yes, the fix yes.
- On `main`: the first case, yes. The second is different there: the request goes out while the other venue's no waits.

**2. Point 43 of the README says that nothing goes to the old number while a no still waits.**
`apps/api/src/modules/whatsapp/README.md:239`. True, but for majors 1 and 2. Smallest fix: name the two cases, or repair them. Tried: no. `main` too: no.

## Tests

Tests: pass

Each part ran on its own copy of a fresh database.

```
services/whatsapp, whole                          Test Files  32 passed (32)   Tests  952 passed (952)
moved-open (new)                                  Test Files  1 passed (1)     Tests  19 passed (19)
two-venues, off-holds, order-and-crash            Test Files  3 passed (3)     Tests  56 passed (56)
routes, review-fixes, venue-terms                 Test Files  3 passed (3)     Tests  39 passed (39)
every-on                                          Test Files  1 passed (1)     Tests  74 passed (74)
random-order                                      Test Files  1 passed (1)     Tests  7 passed (7)
no-table, in 5 parts                              Tests  4 + 4 + 4 + 4 + 3 passed (19)
forgotten, runtime, webhook, jobs-while-off,
  no-by-other-ways                                Test Files  5 passed (5)     Tests  86 passed (86)
plan-flow, notify-outbox, pause, join,
  consent-race, called-off-vote                   Test Files  6 passed (6)     Tests  67 passed (67)
The checker's random orders, 96 runs, 11 parts    Tests  12 + 12 + 12 + 8 + 8 + 8 + 8 + 8 + 8 + 6 + 6 passed (96)
```

`no-table` was cut off once by the checker's own time limit and then ran whole, in parts. So did five parts of the random orders.

Types: `api` and `services/whatsapp` clean. Lint: `services/whatsapp` and the WhatsApp part of `api` clean.

New tests on the source of `d049054ee` (red, as they should be):

```
left-number (services/whatsapp)                   Tests  10 failed | 5 passed (15)
moved-open, whole                                 Tests  12 failed (of 19)
```

With the two tried fixes (major 1, minor 1), in a scratch copy:

```
services/whatsapp, whole                          Test Files  32 passed (32)   Tests  952 passed (952)
every-on                                          Tests  74 passed (74)
moved-open, two-venues                            Test Files  2 passed (2)     Tests  39 passed (39)
order-and-crash, off-holds, routes, venue-terms,
  review-fixes                                    Test Files  5 passed (5)     Tests  75 passed (75)
```

One random run was red with the fixes: the probe still looked for a request at the old number, and minor 1's fix had sent it to the new one. The venue there had said no such no.

The checker's own probes ran in scratch copies. They are not in the repository.

Not checked:
- A real phone, a real WhatsApp number, the real host.
- The console's step in SQL (minor 2 of round 5): read as open, not run.
- The rest of the api, consents and privacy, `services/notify`, web, phone, admin, site, the database's own SQL tests and the bundle. The builder ran consents and privacy.
- The 1:1 plan flow with its own database step.
- The join with today's `main` was tried for conflicts only. No test ran on it.

## Ready rows for docs/OPEN-ITEMS.md

The row of round 5, minor 2 (`private.admin_claim_decide`) stays. The row "pxwaoff2-fix5, a no from a number that is not the venue's yet" is replaced by the second one here.

| Where from | File | What | Weight |
| --- | --- | --- | --- |
| pxwaoff2 round 6, #1 (main too) | `.review/pxwaoff2-r6.md`; apps/api/src/modules/whatsapp/jobs.ts (`pageFirst`) | A venue that is off can get one booking message as the answer to its own words, when its off still waits and the worker has started anew. Fix, tried, 1 line: `pageFirst` also carries the off out when the venue still has an open request. Add a test with a new start in between. | major, before WhatsApp is on |
| pxwaoff2 round 6, #2 (main too) | `.review/pxwaoff2-r6.md`; apps/api/src/modules/whatsapp/waits.ts (`stopWaitsElsewhere`), routes.ts (`venueWhatsapp`) | While a venue's move to a new number waits for another try, a STOP from that number does not count for the venue: requests still go to the old number and the page says "on". Fix, not tried: an unused code for a number that has said STOP since holds the venue's messages, and its page says "stopped". Set README point 43 right with it. | major, before WhatsApp is on |
| pxwaoff2 round 6, minor 1 (main too) | `.review/pxwaoff2-r6.md`; services/whatsapp/src/flows/venue.ts (`sendQueued`) | A request that waits to be sent goes to the number the venue had when it was asked for, or ends unsent, when the venue moves meanwhile. Fix, tried, 1 line: take the venue's number of now before the first send. Add a test. | minor, before WhatsApp is on |
