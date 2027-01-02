# pxwaoff2-fix7: a venue's no to WhatsApp, for that venue and no other. Check round 8, short, the last

Reviewed commit: `f594696cd`, against `6f69a192a` and `origin/main` (`780db35d6`)
Blockers: 0
Majors: 0
Minors: 0
Rows outside this change: 2, both known already; each gets a little more text (see the end)
Tests: pass
Verdict: may it land: **yes**. WhatsApp stays off. The rows marked "before WhatsApp is on" still come first.

The checker did not write the code. Made-up people, venues and numbers only, the pretend WhatsApp host, a local throw-away database built from all 175 migrations. This file is public, so open faults are described by what goes wrong and where, not by steps.

**In short:** both majors, minor 1 and rows A and B of round 7 are closed, by their own triggers and by every near form that was tried. In 100 random runs no message went out after a no, no page said "on" after a no, and no yes was lost. One thing is left as the hand-over says: a venue can wait for a moment while another one's off on its page is still to be carried out.

## 1. The findings of round 7

The checker wrote 66 tests of its own. All 66 are green here. On `6f69a192a` 40 of them are red, so they can see the faults.

| Round 7 | Now | Own trigger, and near forms | Here / red on `6f69a192a` |
| --- | --- | --- | --- |
| Major 1, another venue held | Closed | Three venues on the number, STOP to either of our numbers, with reminder and a tapped answer. The move goes to a number where yet another venue is. | 6 of 6 hold / 6 red |
| Major 2, a pause lifted | Closed | Lifted before and after the move is done, with a new start, one and two venues. A pause without any STOP. | 5 of 5 hold / 2 red (the other 3 held before, too) |
| Minor 1, sent and not saved | Closed | The venue moves once or twice, with and without a new start. A STOP from the number that has the request. | 5 of 5 hold / 4 red |
| Row A, an answer to a venue that is off | Closed | Two venues have left the number and one is on it. Page's off, change of owner and STOP; four kinds of words and two taps; with and without a new start. The guest takes the other time. | 37 of 37 hold / 24 red (the STOP forms held before) |
| Row B, an older code wins | Closed, but for the named rest | The page names a third number it had proven. Off and on again. It moves there after all, and that newer yes is not lost. The same code once more. | 13 of 13 hold / 4 red |

The builder's own tests for the own triggers are green, too.

## 2. Random runs

100 runs, written by the checker without the builder's rules: 33 with one venue, 34 with two, 33 with three on one number. 6 steps each, then a yes from every venue while the worker has trouble. Words: a move, a move to another venue's number, a move back, off, on, a change of owner, STOP and START from the new, the present and older numbers, answers, and staff's pause. The worker ran, stood still, failed at the first try, did the work and could not save it, started anew, died, did one kind of job or a single job only, or the host was down. About one code in six was never carried out.

| Asked | In 100 runs |
| --- | --- |
| Noes given | 317 |
| Looks at a page, each with a new request | 3,000 |
| Requests that went out | 1,037 |
| Looks at an older request | 13,410 |
| Does a message go out after a no? | 0 |
| Does a page say "on" after a no, or does a request go while the page does not say "on"? | 0 |
| Is a yes lost? | 0 of 218 |
| Is a venue held by another's move or STOP? | 0 |
| A venue that is on waits, because another's off on its page is not carried out yet | 106 looks. The known row |
| The same, because a job waits for another one that is off by a STOP and has left the number | 3 looks, in 2 runs. Not named before; belongs to the same row |
| A venue waits for its own job | 15 looks |
| A request at an older number than the one named last, when all was done | 2. In both, a code that was never carried out stood before the newer one from the same number. No fault: messages of one sender keep their order |

Can the runs see faults? On `6f69a192a`, 24 runs: a venue held by another's no, in 1 run. On `c4b5bb05c`, 36 runs: 4 messages and 4 requests after a no and 5 wrong pages, in 3 runs.

The first 100 runs did not count: all parts shared one counter for made-up numbers, so a "new" number could be one that had said STOP. Each part then had its own, and all 100 were done again.

## 3. The new tests, `moved-open`, and the join

- **New tests without their change:** red, each change alone taken out of a scratch copy. Major 1: 5. Major 2: 1. Minor 1: 1, and 1 in `services/whatsapp`. Row A: 8. Row B in `routes.ts`: 6 (the hand-over says 5; the sixth is the test for the line in `persist.ts`, which needs both). That line alone: 1. The one test that passes without its change is named as a guard, rightly.
- **`moved-open` is no weaker.** No older expectation was changed. On the source of `c4b5bb05c` it still finds the same 9 and 8 older faults as in round 7, and 20 new ones. The older file on the new code has one red test, the one whose clock was wrong, as round 7 foretold.
- **The join with `main` is whole.** `main` is wholly in the branch and has not moved since, so it can go forward without a new join. The join was done again by hand: only the two named files clash, and both are put together as the hand-over says. In `consents/routes.ts` both rules are in.

## Blockers, majors, minors

None.

## Rows: not in what this change touches

**1. A venue waits for another's job, while its page says "on"** (`waits.ts`, `venueOff`). Known; the builder asks for a decision. It is the same on `6f69a192a`. It is not on `main`: `main` holds nothing back at all there, which is worse. It errs to silence, and the request goes as soon as the job has run (tried). If that job keeps failing, the wait is as long. By the measure of this check it is no major, because this change does not touch it and round 7 counted it as no fault. New here: it is also so when the other venue has left the number and is off by a STOP. **Advice:** hold only the venue that is off.

**2. What is left of row B** (`routes.ts`). The same on `6f69a192a`; by round 7 on `main`, too. The part about staff was "by reading, not tried". Tried now: a number that staff write down loses to an older code only when that code was used and not saved. When the code was not looked at yet, staff's number stands.

## Tests

Tests: pass

Each database part ran on its own copy of a fresh database.

```
services/whatsapp, whole                          Test Files  32 passed (32)   Tests  954 passed (954)
moved-open, by hand                               Test Files  1 passed (1)     Tests  56 passed | 9 skipped (65)
moved-open, random, both kinds, starts 1 to 3     Test Files  1 passed (1)     Tests  9 passed | 56 skipped (65)
two-venues, off-holds, review-fixes, routes,
  venue-terms                                     Test Files  5 passed (5)     Tests  80 passed (80)
consents (5 files) and privacy                    Test Files  6 passed (6)     Tests  57 passed (57)
The checker's hand tests, in 3 parts              Tests  11 passed, 37 passed, 18 passed (66 in all)
The checker's random runs, 100, in 8 parts        Tests  13, 13, 13, 13, 13, 12, 12, 11 passed (they count, they do not fail)
```

Types and lint: `services/whatsapp` clean. `api`: types clean; lint clean for the WhatsApp, consents and privacy parts.

Without the change (red, as they should be):

```
major 1                                           Tests  5 failed | 17 passed | 43 skipped (65)
major 2                                           Tests  1 failed | 21 passed | 43 skipped (65)
minor 1                                           Tests  1 failed | 21 passed | 43 skipped (65)
minor 1, services/whatsapp, review-fixes          Tests  1 failed | 38 passed (39)
row A                                             Tests  8 failed | 14 passed | 43 skipped (65)
row B, routes.ts                                  Tests  6 failed | 16 passed | 43 skipped (65)
row B, the line in persist.ts                     Tests  1 failed | 21 passed | 43 skipped (65)
moved-open of now on the source of c4b5bb05c      Tests  37 failed | 19 passed | 9 skipped (65)
moved-open of 6f69a192a on the new source         Tests  1 failed | 34 passed | 6 skipped (41)
```

The checker's tests and the changed copies were scratch and are not in the repository.

Not checked:
- A real phone, a real WhatsApp number, the real host.
- `every-on`, `no-table`, `random-order`, `order-and-crash`, `forgotten`, `runtime`, `webhook`, `jobs-while-off`, `no-by-other-ways`, `plan-flow` and the other WhatsApp files. The builder ran them on this commit.
- The random runs on `main`. What is said of `main` in the rows is by reading, and by round 7.
- The rest of the api, `services/notify`, web, phone, admin, site, the database's own SQL tests and the bundle.

## Ready rows for docs/OPEN-ITEMS.md

Each takes the place of the row of the same name. The other rows of pxwaoff2 stay.

| Where from | File | What | Weight |
| --- | --- | --- | --- |
| pxwaoff2-fix7, the page's off beside another venue | `.review/pxwaoff2-r8.md`; apps/api/src/modules/whatsapp/waits.ts (`venueOff`) | Two venues on one number, and one switches off on its page: until the job of that off has run, requests to the other one wait too, while its page says "on". It is also so when the other one has left the number, is off by a STOP, and any job of its page or of staff's pause waits. They go after it. This is the older rule, and `two-venues.test.ts` asks for it. Now that a message says whose request it is, only the venue that is off could be held. To decide; it changes that test. | minor, before WhatsApp is on |
| pxwaoff2 round 7, row B, what is left (main too) | `.review/pxwaoff2-r8.md`; apps/api/src/modules/whatsapp/routes.ts (`putVenueWhatsapp`, `staffRecordVenueOptIn`) | Two codes for two new numbers, and the older one was used and not saved: the venue ends at the older number, on. A STOP from the number it named last does not stop it there. Tried in round 8: a number that staff write down loses in the same way to an older code that was used and not saved. One that was not looked at yet does no harm there. | major, before WhatsApp is on |
