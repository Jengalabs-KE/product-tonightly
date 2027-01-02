# pxwaoff2-fix6: a venue's no holds also while a job waits. Check round 7, short, the last

Reviewed commit: `6f69a192a`, against `c4b5bb05c` and `origin/main` (`14a90f3ab`)
Blockers: 0
Majors: 2 (one is new with this change; one is what is left of an older gap that the change makes much smaller)
Minors: 1
Rows outside this change: 2, both the same on main; both are majors by weight, before WhatsApp is switched on
Tests: pass
Verdict: may it land: **yes**. Both majors and both rows must be repaired before WhatsApp is switched on.

The checker did not write the code. Made-up people, venues and numbers only, the pretend WhatsApp host, a local throw-away database built from all 172 migrations. WhatsApp stayed off. This file is public, so open faults are described by what goes wrong and where, not by steps.

**In short:** both majors and minor 1 of round 6 are closed by their own triggers. Of the near forms, most hold. Two do not, and one new fault came in: a venue that shares a number with another one can be held up, for up to 7 days, by a no that is not its own, while its page says "on".

**Why yes, with a new major:** WhatsApp is off, so nobody can be hit today. Without this work, `main` keeps the two majors of round 6, which are wider and send messages after a no. The new fault errs to silence: it sends nothing. Small fixes for everything below were tried and work. By a strict "no open major" rule the answer would be no; then major 1 alone has to be repaired first.

It joins with today's `main` without a conflict.

## 1. The findings of round 6

| Round 6 | Now | How it was checked: here / on `c4b5bb05c` |
| --- | --- | --- |
| Major 1, own trigger | Closed | Page's off and change of owner: the plain answer "no open request", the request ends. / A booking message went, 2 of 2. |
| Near: a tap in place of words | Holds | Two kinds of tap, 4 of 4. / 4 of 4 sent a booking message, 2 of them confirmed a table for a venue that was off. |
| Near: that step itself fails once and is tried again | Holds | 2 of 2. / 0 of 2. |
| Near: the venue has moved, and another venue is still on its old number | **Does not hold** | 8 of 8 sent a booking message. The same on `c4b5bb05c` and on `main`. Row A. |
| Major 2, own trigger | Closed | 4 of 4: nothing goes, the page says "stopped". / Reminder and new request went, page "on". |
| Near: a second move is asked for meanwhile | Holds | Nothing goes, page "stopped". / Both went, page "on". |
| Near: STOP, then START, while the move waits | Holds | Held, then on. The yes is not lost. |
| Near: staff lift a pause while the move waits | **Half** | Holds when the code was not looked at yet (2 of 2), not when it was used and not saved (0 of 2). Major 2. / 0 of 4. |
| Near: the move is never carried out | **New fault** | The venue itself: held, and its page says so. Another venue on the old number: major 1. |
| Minor 1, own trigger | Closed | It goes once, to the number of now. / It went to the old one. |
| Near: moves twice; moves and comes back; to a number that said STOP; a STOP after the move | Holds | 4 of 4. |
| Near: the request went out, and only the save failed | **Does not hold** | Minor 1. |
| Minor 2, README point 43 | Right | But for major 2. |

**No fault, for the record:** the page asks for the same new number once more after a STOP from there. The venue is then on at its old number until the new code comes back. Its last word was a yes on its page.

## 2. Random runs

104 runs, 6 steps each, written by the checker without the builder's rules. In each run: two venues alone on a number, and two together on one. Words: a move, a move back, off, on, a change of owner, STOP from the new and the old number to either of our numbers, START, and the venue's answers. The worker ran, stood still, failed at the first try, did the work and could not save it, started anew, died, did only one kind of job, or the host was down. The clock was the true one.

| | In 104 runs |
| --- | --- |
| Noes given | 742 |
| Requests asked for / sent at once | 5,380 / 2,204 |
| Looks at a request | 76,800 |
| Messages to a number that had said STOP | 0 |
| Runs with a message after a no, and a page that says "on" | 1 (7 messages, 6 looks at the page): row B, the same on `main` |
| Booking answers to a venue that was off | 0 (row A was not met by chance) |
| A yes that was looked at when all jobs were done / lost | 388 / 3, all three row B |
| A request held for a moment while the page says "on", because a job still waits | 251 |
| Older requests that go on after the venue's own newer yes | 80, no fault |

The same probe on `c4b5bb05c`, starts 5 to 8: 3 of 4 runs send after a no and have a page that is wrong. With this change, none of those 4 does. So it can see what was repaired.

Left out of the random runs and done by hand: the pause by staff, and a move that is never carried out.

The first rounds of the probe had two mistakes of its own (a clock that ran ahead, and a newer yes counted as a no). They were put right, and the 104 runs were done after that.

## Majors

**1. A venue that shares its number can get no requests for up to 7 days, while its page says "on". New with this change; not on `c4b5bb05c`, not on main.**
`apps/api/src/modules/whatsapp/waits.ts:102` (`stopWaitsElsewhere`).
- What is wrong: the no of a venue that is moving holds back every message to its old number, also those for another venue there. That other venue has said no no.
- When the move waits for its next try, this lasts seconds or minutes. When the move is never carried out, it lasts until the code runs out, 7 days. Its requests wait, and then end unsent as "no reply".
- The builder names it as limit 1, with a row as "minor". By the measure of this check it is a major: the page says something else than what is done.
- Smallest fix, about 8 short changes in 4 files: the sender also says whose request a message is about, and only the move of that venue holds it (`sender.ts`, `venue.ts`, `runtime.ts`, `waits.ts`).
- Tried: the fault yes, the fix yes. The other venue's requests go, and the venue that said no is still held.

**2. A pause that staff lift can undo the STOP for as long as the move still waits. Older: on main the gap is wider.**
`apps/api/src/modules/whatsapp/waits.ts:89` (`o.updated_at < k.used_at`).
- What is wrong: whether the move was saved is read from the time the row was last written. Staff's pause writes the row, too. The page then says "on", and a reminder and a new request go to the old number.
- Only when the code was used and its save failed, and only until the next try. Then the venue is stopped.
- Smallest fix, 1 line: ask for the time of the venue's last yes, which a pause does not touch: `o.opted_in_at < k.used_at`.
- Tried: the fault yes, the fix yes. One hand test of `moved-open` is then red, because its clock stands at an earlier hour than the database's. With the true clock all 13 of that part are green. Set its clock right together with the fix.

## Minors

**1. A request that went out, but was not saved as sent, is moved to the new number in our books. New with this change.**
`services/whatsapp/src/flows/venue.ts:328` (`sendQueued`).
- What is wrong: the old number has the request, we note the new one. The reminder then goes to a number that never saw the request, and a STOP from the old number does not end it.
- Why minor: it needs a failed save and a move between two tries, and the venue is on at the number that gets the reminder.
- Smallest fix, 2 lines: when the send answers that it went out before, keep the number it was sent to.
- Tried: the fault yes, the fix yes.

## Rows: not in what this change touches, and the same on main

**A. A venue that is off can still get a booking message as the answer to words from its old number, when another venue is on that number.**
`apps/api/src/modules/whatsapp/jobs.ts:268` (`pageFirst`, `here`).
- The off is not carried out yet, and `pageFirst` looks only for venues that have this number now. It does not see one that has moved and still has a request open there. No new start is needed.
- It is the sister of round 6, major 1. Nothing goes unasked: it is an answer to what was written from that number.
- Smallest fix, 1 line: `here` also takes the venues of the requests that are open at this number. Tried: fault yes, fix yes (8 of 8).

**B. An older code that waits is carried out after a newer yes on the page, and wins.**
`apps/api/src/modules/whatsapp/routes.ts:269` (`putVenueWhatsapp`, the number that is proven).
- The venue then stands at the number of the older code. A yes for the number named last is lost. A STOP from the number named last does not count for the venue: the page says "on", and requests go to the other number. This does not end by itself.
- Smallest fix, 2 lines: a yes on the page for a proven number deletes the unused codes and takes the yes from used codes for other numbers, as the page's off does.
- Tried: fault yes, fix yes (6 of the 7 forms that were wrong). Left: two codes for two new numbers, the older one used and not saved. The venue ends at the older number, on.

## Tests

Tests: pass

Each database part ran on its own copy of a fresh database.

```
services/whatsapp, whole                          Test Files  32 passed (32)   Tests  953 passed (953)
moved-open, the move waits                        Test Files  1 passed (1)     Tests  13 passed | 28 skipped (41)
moved-open, the rest by hand                      Test Files  1 passed (1)     Tests  22 passed | 19 skipped (41)
moved-open, random, starts 1 to 3                 Test Files  1 passed (1)     Tests  6 passed | 35 skipped (41)
moved-open, random, starts 4 and 5                Test Files  1 passed (1)     Tests  4 passed | 35 skipped (39)
moved-open, random, starts 6 and 7                Test Files  1 passed (1)     Tests  4 passed | 35 skipped (39)
two-venues, off-holds                             Test Files  2 passed (2)     Tests  41 passed (41)
The checker's random runs, 104, in 8 parts        Tests  13 passed (13), 8 times (they count, they do not fail)
```

Types and lint: `services/whatsapp` and the WhatsApp part of `api` clean.

New tests on the source of `c4b5bb05c` (red, as they should be; the same counts as in the hand-over):

```
moved-open: new start, and never sent             Tests  9 failed | 32 skipped (41)
moved-open: the move waits, and a STOP            Tests  8 failed | 5 passed | 28 skipped (41)
review-fixes (services/whatsapp)                  Tests  1 failed | 37 passed (38)
```

The 5 that pass there guard a yes, so they are right to pass.

With all five tried fixes together, in a scratch copy (types clean):

```
services/whatsapp, whole                          Test Files  32 passed (32)   Tests  953 passed (953)
two-venues, off-holds                             Test Files  2 passed (2)     Tests  41 passed (41)
routes, venue-terms, review-fixes, webhook,
  runtime                                         Test Files  5 passed (5)     Tests  60 passed (60)
moved-open, by hand                               Tests  1 failed | 34 passed | 6 skipped (41)   (major 2, the clock)
moved-open, the move waits, with the true clock   Tests  13 passed | 28 skipped (41)
The 4 random runs that showed row B               0 messages after a no, 0 wrong pages, 0 lost yeses
```

The checker's probes and the tried fixes are in scratch copies, not in the repository.

Not checked:
- A real phone, a real WhatsApp number, the real host.
- `every-on`, `no-table`, `random-order`, `order-and-crash`, `forgotten`, consents, privacy, parties and the 1:1 plan flow. The builder ran them on this commit. `random-order` is red at night in Nairobi and has its row.
- The join with `main` in the privacy routes: that it joins, not what it does.
- Minor 1 on `main`. The rest of the api, `services/notify`, web, phone, admin, site, the database's own SQL tests and the bundle.

## Ready rows for docs/OPEN-ITEMS.md

The first row takes the place of "pxwaoff2-fix6, a move that is never carried out". The other rows of pxwaoff2 stay.

| Where from | File | What | Weight |
| --- | --- | --- | --- |
| pxwaoff2 round 7, major 1, and fix6, limits 1 and 2 | `.review/pxwaoff2-r7.md`; apps/api/src/modules/whatsapp/waits.ts (`stopWaitsElsewhere`) | The no of a venue that is moving also holds the requests of another venue on its old number, for up to 7 days if the move is never carried out, while that one's page says "on". Fix, tried: the sender says whose request it is, and only that venue's move holds it. Still to decide: what a move that failed for good means. After the 7 days the venue is on at its old number again. | major, before WhatsApp is on |
| pxwaoff2 round 7, major 2 | `.review/pxwaoff2-r7.md`; apps/api/src/modules/whatsapp/waits.ts (`stoppedWhileMoving`) | Staff lifting a pause can undo a STOP until a move that was not saved is tried again. Fix, tried, 1 line: compare with the venue's last yes, not with the last write. Set the clock of one test in `moved-open.test.ts` right with it. | major, before WhatsApp is on |
| pxwaoff2 round 7, row A (main too) | `.review/pxwaoff2-r7.md`; apps/api/src/modules/whatsapp/jobs.ts (`pageFirst`) | A venue that is off can get a booking message as the answer to words from a number it has left, when another venue is on that number. Fix, tried, 1 line: also look at the venues whose requests are open at the number. | major, before WhatsApp is on |
| pxwaoff2 round 7, row B (main too) | `.review/pxwaoff2-r7.md`; apps/api/src/modules/whatsapp/routes.ts (`putVenueWhatsapp`) | An older code that waits wins over a newer yes on the page. The venue stands at the wrong number, and a STOP from the number it named last does not stop it. Fix, tried, 2 lines: a yes for a proven number ends the older codes. Left after it: two codes for two new numbers, the older one used and not saved. | major, before WhatsApp is on |
| pxwaoff2 round 7, minor 1 | `.review/pxwaoff2-r7.md`; services/whatsapp/src/flows/venue.ts (`sendQueued`) | A request that went out and was not saved as sent is noted at the venue's new number, not at the one that has it. Fix, tried, 2 lines. | minor, before WhatsApp is on |
