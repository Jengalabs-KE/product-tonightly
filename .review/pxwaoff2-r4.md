# pxwaoff2-fix3: a venue's no on WhatsApp holds. Check round 4, the last

Reviewed commit: `8e0cdfa37`, against `origin/main` `467162255` (merged in) and `ffb4a8eed`.
Blockers: 0
Majors: 2 (both on `main` too, not made worse here; nothing can set them off while WhatsApp is off)
Minors: 3 (minor 1 is new with this work)
Tests: pass
Verdict: may it land: **yes**. The two majors get rows and must be repaired before WhatsApp is switched on. A repair for both was tried: about 8 lines.

The checker did not write the code. Made-up people, venues and numbers only, the pretend WhatsApp host, and local throw-away databases built from all 170 migrations. WhatsApp stayed off.

**In short:** the repair does what it says. Major 1 and minors 1, 2 and 4 of round 3 are closed. In 48 random starts no message went out after a no. Reading the code beside it showed two more ways in which a venue's "off" on its page can be lost. Both were there before.

**Why yes, with two majors open:** both are on `main` today, and this work neither causes nor widens them. Both need WhatsApp to be on. Not landing would keep `main` with these two and with everything that is closed here.

## 1. The findings of round 3

| Round 3 | Now | How it was checked |
| --- | --- | --- |
| Major 1, a page's off undone by an older START | Closed | One venue, two on a number, a number that is a person's own. Also a change of owner, and a venue that moved to another number. On round 3's code the same tests are red. |
| Minor 1, jobs at rest stay hidden | Closed | Tests, and in the random orders: off, then on again by the API alone. |
| Minor 2, a venue's number goes with its owner's account | Closed | Tests, own probe. It leaves minor 1 below. |
| Minor 4, a STOP marked one venue only | Closed | By a word on either number, by a tap, and with the words gone. After a restart too. One rest: minor 2. |
| Minor 3, a number with a new owner | A row, as asked | Read. |

## 2. The checker's own probe, random orders

Each start: 7 numbers, 7 steps. Two people, one venue, one venue on a person's own number, two venues on a number (twice), and two venues on a person's own number. It is stricter than the builder's: a START to the people number turns no venue on. In between the worker ran, stood still, died or failed; messages or pages came late; the host failed; the save failed; WhatsApp was switched off and on. 48 different starts, some with a clock at noon and some with the true time.

| Asked | Found |
| --- | --- |
| A request to a venue after its no | 0 of 6,000 |
| A plan message to a person after a no | 0 in 3,000 checks (see "What the probe flagged") |
| A venue's no that is lost | 0 |
| A yes made up | 0 |
| A false "off" | 0 |
| A false "on" (nothing goes) | 1 start (minor 2) |
| A request sent twice | 0 of 6,000 |
| A request that got lost | 0. Each that waited and was closed had a reason, and the organiser's side is told. |
| A job left at the end | 0 waiting. Where the worker failed many times in a row, some chat messages and a few "on again" jobs ended as failed, in plain sight. None was a no. |

**What the probe flagged and is no fault:**
- A yes in the app while a STOP stood. The number then sent START, and messages went. That is right; the probe's own rule was too strict.
- In two starts a plain text could still reach a number whose account was gone. Only the probe sends such a text by itself. The app sends plain texts as answers, and all else needs a saved yes, which was off.

The random orders do not reach the two majors. They were found by reading, and tried one by one.

## 3. What acts while WhatsApp is off

Nothing of these last changes.
- `jobs.ts`, `persist.ts`, `venue.ts` and `gateway.ts` run only in the WhatsApp worker, which does not start.
- `rest.ts` runs in the API. With WhatsApp off it does what it did before: it puts jobs to rest. Waking is only for WhatsApp on.
- On staging and production an empty setting means off. On a developer's machine it means on, so jobs are woken there.
- No page and no text changes. What changes for people when the whole work lands is in round 3, part 5.

## 4. Tests, switches, database, deletions

- New tests are red without their change (counts below). One of the three fixed starts for venues was green on the old code here, and red for the builder. The test sets its clock to noon, so the hour of the run matters a little. The other tests for the same fault are red at any hour.
- Older tests: none was taken out, none is weaker. One changed: it now asks that the API wakes the jobs, which is minor 1.
- `WA_ENABLED` and `WA_PEOPLE_FLOW` are untouched and off. No migration, no settings file, no workflow, nothing in `infra`.
- Nothing is deleted that was not deleted before. One row less is: minor 1.

## Majors

**1. A venue's off on its page can be undone when its confirmation code comes in a second time.**
`apps/api/src/modules/whatsapp/adapters.ts:534` (`DbClaimClient.verifyByWhatsapp`, a code that is used), saved through `services/whatsapp/src/gateway.ts:316` (`onClaim`).
- When: a code that was used a short time ago is handled again, and the venue switched requests off on its page in between. The code counts as a new yes. The page turns to "on" by itself, and requests go out. No fault is needed.
- Why it is a no that is lost: the code says of this case "nothing changes twice", but the yes is given a second time. `pageOffFirst` runs before it, and the yes comes after.
- Today nothing can set it off, also because the venue terms are still a draft: no code gives a yes until they are final.
- Smallest fix: a used code gives no yes when the venue was switched off after it was used. 3 lines.
- Tried: the fault yes, the fix yes.
- `main` too: yes.

**2. A venue's off on its page can be lost when it is saved in the very moment the worker handles something of the same venue.**
`apps/api/src/modules/whatsapp/jobs.ts:304` (`venue_optin`), `apps/api/src/modules/whatsapp/persist.ts:240` (`venue`).
- Case A: the worker is carrying out the venue's own "on". It read the row before the off, and saves "on" over it. The page then says "on", requests go out, and the off's own job finds nothing to do.
- Case B: the worker is handling the venue's STOP. The save writes "stop" over the page's reason. Nothing goes at first, but a later START turns requests on, which a START may not do after a page's off. This is limit 3 of the builder's hand-over, now tried.
- How likely: small. A is open for a few thousandths of a second, longer when the worker has just started. B is open for as long as WhatsApp takes to answer.
- This work closed the same hole for a START that is being handled (`persist.ts:239`). These two are left.
- Smallest fix: A, read the row inside the unit of work. B, a STOP that is saved leaves a page's or a new owner's reason. 5 lines.
- Tried: both faults yes, both fixes yes. A tiny gap stays in A, between the read and the save. To close it fully, the save must see an off that it did not know of.
- `main` too: yes, both.

## Minors

**1. The number of an account that is gone stays saved after the venue no longer needs it. New with this work.**
`apps/api/src/modules/whatsapp/jobs.ts:226` (`forgetNumber`).
- When: a venue's number was its owner's own, the account is gone, and the venue switches requests off later (or its off still waits when the account goes). The number stays in the table of contacts, sealed and with no name beside it, until it has been silent for 12 months. Before, the row was gone at once.
- Why minor: nothing is sent by it, nobody is named, and the venue's own row keeps the number anyway.
- Smallest fix: when the last venue on a number goes off, and no account has the number, forget it. Close the people line's 24-hour window as well when a number is kept only for a venue.
- Tried: the fault yes, the fix no.
- `main` too: no. There the number went at once, and the venue could not be reached.

**2. A page can say "on" while nothing goes, also without a restart.**
`apps/api/src/modules/whatsapp/jobs.ts:329` (`venue_optin`, "the venue sent STOP").
- When: a venue turns requests on again on its page, and a STOP and a START to our people number are handled before that is carried out. The STOP does not mark the venue.
- It errs to no. It belongs to the builder's row "a venue on again at a restart".
- Smallest fix: when "on" meets a STOP, mark the venue as stopped. Tried: it helps when the page's job runs between the two messages, and not when it runs after both. Take care with the fix named in the builder's row: here it would turn the venue on after its STOP.
- `main` too: yes.

**3. The new random test for venues depends a little on the hour.**
`apps/api/src/modules/whatsapp/test/random-order.test.ts:312` (`noon`).
- When: it runs before noon in Nairobi, so its clock is ahead of the database's. One of its three starts then does not see the old fault. On this code it is green at any hour that was tried.
- Smallest fix: run each start with both clocks. Tried: no.
- `main` too: no, the test is new.

## Tests

Tests: pass

```
The table, off in the app                         Tests  4 passed | 15 skipped (19)
The table, STOP                                   Tests  4 passed | 15 skipped (19)
The table, account to be deleted                  Tests  4 passed | 15 skipped (19)
The table, account gone                           Tests  4 passed | 15 skipped (19)
The table, venues                                 Tests  3 passed | 16 skipped (19)
random-order, jobs-while-off, forgotten           Test Files  3 passed (3)     Tests  53 passed (53)
off-holds, no-by-other-ways, order-and-crash,
two-venues                                        Test Files  4 passed (4)     Tests  69 passed (69)
runtime, review-fixes, venue-terms, webhook       Test Files  4 passed (4)     Tests  48 passed (48)
routes, plan-flow, notify-outbox, pause, join,
consent-race, called-off-vote                     Test Files  7 passed (7)     Tests  79 passed (79)
random-order, two other starts                    Tests  2 passed (2), each
services/whatsapp, whole                          Test Files  31 passed (31)   Tests  935 passed (935)
```

That is the whole WhatsApp set of the api. Types: `api` and `services/whatsapp` clean. Lint: `services/whatsapp`, and the changed parts of `api`, clean.

New tests on the source of round 3 (red, as they should be):

```
two-venues, jobs-while-off                        Tests  14 failed | 35 passed (49)
random-order                                      Tests  2 failed | 2 passed (4)
no-table, the venue part                          Tests  2 failed | 1 passed | 16 skipped (19)
shared-number (services/whatsapp)                 Tests  1 failed | 9 passed (10)
```

With the tried repairs, in a scratch copy:

```
two-venues, venue-terms, routes, runtime, webhook Test Files  5 passed (5)     Tests  59 passed (59)
review-fixes, order-and-crash, no-by-other-ways,
plan-flow                                         Test Files  4 passed (4)     Tests  51 passed (51)
The table, venues                                 Tests  3 passed | 16 skipped (19)
```

The checker's own probes ran in scratch copies. They are not in the repository.

Not checked:
- A real phone, a real WhatsApp number, the real host. A real outage of hours: tries were brought forward.
- The rest of the api test set, `services/notify`, web, phone, the database's own SQL tests and the api bundle. None of their files changed in this step; the builder ran most of them.
- The builder's list of guards taken out one at a time was not repeated. The number of lines in the table (701) was not counted again; all its tests pass.
- The nightly clean-up over 12 months (the builder's limit 4): read, not run.
- News and offers in the random orders. Their own tests ran.
- The health check itself: only its question to the database.

## Ready rows for docs/OPEN-ITEMS.md

| Where from | File | What | Weight |
| --- | --- | --- | --- |
| pxwaoff2 round 4, #1 | `.review/pxwaoff2-r4.md`; apps/api/src/modules/whatsapp/adapters.ts (`verifyByWhatsapp`) | A venue's confirmation code that is handled a second time counts as a new yes, also when the venue switched requests off on its page in between. Fix, tried, 3 lines: a used code gives no yes when the venue was switched off after it was used. Add a test. On `main` before this work too. | major, before WhatsApp is on and before the venue terms are final |
| pxwaoff2 round 4, #2 | `.review/pxwaoff2-r4.md`; apps/api/src/modules/whatsapp/jobs.ts (`venue_optin`), persist.ts (`venue`) | A venue's off on its page can be lost when it is saved in the very moment the worker carries out its "on", or handles its STOP. Fix, tried, 5 lines: read the row inside the unit of work, and let a saved STOP leave the page's or a new owner's reason. Add a test for each. On `main` before this work too. | major, before WhatsApp is on |
| pxwaoff2 round 4, minor 1 | `.review/pxwaoff2-r4.md`; apps/api/src/modules/whatsapp/jobs.ts (`forgetNumber`) | A venue's number that was its gone owner's own stays in the table of contacts, sealed and without a name, up to 12 months after the venue switched off. Fix, not tried: forget it when the last venue on it goes off and no account has it. | minor, before WhatsApp is on |
| pxwaoff2 round 4, minor 2 | `.review/pxwaoff2-r4.md`; apps/api/src/modules/whatsapp/jobs.ts (`venue_optin`) | Take into the row "a venue on again at a restart": the page can also say "on" with nothing going when a STOP, and a START to the people number, come before the page's "on" is carried out. The fix named in that row would then turn the venue on after its STOP: settle both together. | minor, before WhatsApp is on |
| pxwaoff2 round 4, minor 3 | `.review/pxwaoff2-r4.md`; apps/api/src/modules/whatsapp/test/random-order.test.ts | The venue part sets its clock to noon, so before noon it sees a little less. Fix, not tried: run each start with the true time as well. | minor |
