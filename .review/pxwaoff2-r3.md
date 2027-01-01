# pxwaoff2-fix2: a no on WhatsApp holds, however it is given. Check round 3

Reviewed commit: `ffb4a8eed`, against `b7a6ba3cc` and `origin/main` `c54ae9121`. `main` is one commit ahead and touches none of these files; the two merge without a clash.
Blockers: 0
Majors: 1 (on `main` too, not made worse here; nothing can set it off while WhatsApp is off)
Minors: 4 (minor 1 is new with this work)
Tests: pass
Verdict: may it land: **yes**. The major gets a row and must be repaired before WhatsApp is switched on. Its repair is 12 lines and was tried.

The checker did not write the code. Made-up people, venues and numbers only, the pretend WhatsApp host, and local throw-away databases built from all 169 migrations. WhatsApp stayed off.

**In short:** the repair does what it says. Major 1 and minors 1 to 4 of round 2 are closed. Nothing was sent to a person after a no in 2,880 checks on random orders. One hole is left, for venues: a venue's "off" on its page can be undone by an older message of its own that still waits. It was there before this work.

**Why yes, with a major open:** the fault is on `main` today, and this work neither causes nor widens it. It needs a WhatsApp message to come in, and with WhatsApp off none can. Not landing would keep `main` with this fault and with those that are closed here.

## 1. The findings of round 2

| Round 2 | Now | How it was checked |
| --- | --- | --- |
| Major 1, two venues on one number | Closed | Table, own probe. On `main` a request still went out while the off waited; here none did. |
| Minor 1, a job left for each deletion | Closed | Job table, own probe with the health check's own question. |
| Minor 2, 12 silent months | Closed | Tests. The yes stays, and the proof says the true reason. One rest: minor 3. |
| Minor 3, a START handled after the forgetting | Closed | Tests, own probe with late messages and new accounts on old numbers. |
| Minor 4, a second deletion request | Closed | Tests. |

The builder's points 6 and 7 are real. Point 6 (a venue read at the worker's start had no number) was seen on `main` here too.

## 2. WhatsApp off: jobs, health check, noes

| | Never on | Switched off after it was on |
| --- | --- | --- |
| Does a job stay behind? | No | Yes, on purpose: a no is among them |
| Does the health check show red for it? | No | No, the jobs are at rest |
| Is every no there on the day it comes on? | Yes, saved with the account and read before every message | Yes, and the jobs are done then |

- **Jobs that `main` left on a server where WhatsApp was never on:** `main` leaves one for each "off". They are put to rest when the new API starts, and the check turns from red to green. On the day WhatsApp comes on they are done, and none is left.
- **One gap:** minor 1.

## 3. The checker's own probe, random orders

Each start: 9 numbers, 7 steps. Four are people. Five are numbers with two venues each, and two of those are also a person's own number. Words: on, off, STOP, START, plain talk, deletion, account kept, account gone, new account, two noes at one moment. In between the worker ran, stood still, died or failed; messages or offs came late; the host failed; the save failed; the answers could not be read; or WhatsApp was switched off and on again. 20 starts.

| Asked | This code | With the repair of major 1 |
| --- | --- | --- |
| A message to a person after a no | 0 in 2,880 checks | 0 |
| A false "off", to a person or a venue | 0 | 0 |
| The two pages of a person say two things | 0 | 0 |
| A yes made up for a person | 0 | 0 |
| A request to a venue after its no | in 2 of 20 starts (major 1) | 0 |
| A venue's no that is lost | in the same 2 | 0 |
| A request sent twice | 0 of 3,200 | 0 |
| A request of the other venue that got lost | 1 of 3,200 (minor 2) | 1, the same |
| A job left at the end | 0 | 0 |

## 4. The other venue's message on a shared number

- **For ever?** No. It goes with the first minute's run after the off is done. If the off can not be done for long, the request is closed 2 hours before the booked time and the organiser's side is told. Tried.
- **Lost?** Not by the waiting. It is kept over a restart, goes in its order, and once. One case is lost for another reason: minor 2.

## 5. What changes for people on the day this lands, WhatsApp off

1. **Asking to delete the account also saves a no to WhatsApp.** Somebody who then keeps the account finds "WhatsApp reminders" off, and has to turn it on again. Before, it stayed as it was. The no is also in the list of consents and in "download my data".
2. **Turning WhatsApp or news and offers off or on** no longer leaves a job. The page looks the same.
3. **A venue that turns it off on its page:** the page looks the same. A venue that never had it on leaves no job.
4. **The team sees** the health check without the old WhatsApp jobs. They are not deleted.
5. **The clean-up of older consents** (by hand only) can now also find people who came in by a 1:1 plan.

Nothing else was found. No message goes out, no new page, no new text.

## 6. Switches, database, deletions

- `WA_ENABLED` and `WA_PEOPLE_FLOW` are untouched and off. No migration, no settings file, no workflow, nothing in `infra`.
- Nothing is deleted that was not deleted before. Less is: the link of an account that stays is kept.
- Older tests: none was taken out, none is weaker. The lines that changed ask for more.

## Majors

**1. A venue's off on its page can be undone by a message of its own that still waits.**
`services/whatsapp/src/flows/venue.ts` (`handleVenueMessage`, START), saved by `apps/api/src/modules/whatsapp/persist.ts` (`venue`).
- When: a START from the venue is still to be handled at the moment it turns requests off on its page. The START is judged by what the gateway remembers, not by what the page saved. The page then turns to "on" by itself, and requests go out. It needs no fault, only a worker that is a little behind.
- Why it is a no that is lost: START is not meant to undo the page's off. The code says so, and an older test holds it for the case where the off is already done. For people the same hole is closed by `noFirst`. Venues have no such step.
- Smallest fix: before a message from a number is read, carry out every off that a page saved for a venue on it. 12 lines in `apps/api/src/modules/whatsapp/jobs.ts`, beside `noFirst`.
- Tried: the fault yes, with one venue and with two on a number. The fix yes: the fault is gone in all cases and all 20 starts, the venue part of the table stays right (105 lines), and 85 WhatsApp tests pass.
- `main` too: yes, and in round 2's code. It was not seen before because the table has no line for it: add "START, before and after" to the venue's off on its page.

## Minors

**1. After WhatsApp is switched on, jobs at rest stay hidden if its worker does not start. New with this work.**
`apps/api/src/modules/whatsapp/rest.ts` (`restWhileOff`).
- When: WhatsApp is set to on, and its worker does not come up. Only that worker wakes the jobs. Until something new comes in, the health check stays green, though a no waits.
- Why minor: with no worker nothing is sent, so every no holds. The first new message makes the check red.
- Smallest fix: the API wakes them itself when it starts with WhatsApp on.
- Tried: the fault yes. The fix yes: the check turns red, and the 31 job tests pass.
- `main` too: no, there it is always red.

**2. A venue's number goes when an account on the same number goes, at the worker's next start.**
`apps/api/src/modules/whatsapp/jobs.ts` (`forgetNumber`), `services/whatsapp/src/privacy/retention.ts` (`keepNumber`).
- When: a venue's number is also its owner's own, and that account is deleted. The gateway keeps the number for the venue in memory only; the row is gone. After the next start nothing can be sent to the venue. Its page still says "on", and a request that waits is closed.
- It errs to silence, and the organiser's side is told.
- Smallest fix: save the number again when it is kept for a venue.
- Tried: the fault yes, the fix no.
- `main` too: yes, there at once instead of after the next start.

**3. A number with a new owner: after 12 silent months the old owner's yes now stays.**
`apps/api/src/modules/whatsapp/person.ts` (`accountStays`).
- When: an account changed its number, and somebody else has the old one. The new owner's page says "off", while the old yes still counts. Round 2's code ended that yes after 12 silent months. This code keeps it.
- This would be a false "off", so a major, if it could come about. Nothing in the app changes a number today. The row of round 1, minor 2 already covers the change of number: this belongs to it.
- Smallest fix: keep the yes only for an account that gave it and still has the number.
- Tried: the fault yes, by changing the number in the database. The fix no.
- `main` too: yes.

**4. Two venues on one number: after STOP, and a START to the other of our two numbers, one venue's page says "on" but nothing goes.**
`services/whatsapp/src/flows/venue.ts` (`venueStop`).
- It errs to no. It belongs to the builder's own row "two venues, STOP then START": only one of the two is marked as stopped.
- Smallest fix: mark every venue on the number.
- Tried: the fault yes, the fix no.
- `main` too: yes.

## Tests

Tests: pass

```
The table, off in the app                         Tests  4 passed | 15 skipped (19)
The table, STOP                                   Tests  4 passed | 15 skipped (19)
The table, account to be deleted and gone         Tests  8 passed | 11 skipped (19)
The table, venues                                 Tests  3 passed | 16 skipped (19)
  all four: 673 lines right, 0 wrong
two-venues, forgotten, random-order,
jobs-while-off                                    Tests  53 passed (53)
WhatsApp set, the other files, part 1             Test Files  6 passed (6)     Tests  98 passed (98)
WhatsApp set, the other files, part 2             Test Files  8 passed (8)     Tests  81 passed (81)
Worker, consents, clean-up, privacy, terms,
hand-over, claims, venue guard                    Test Files  12 passed (12)   Tests  224 passed (224)
services/whatsapp, whole                          Test Files  31 passed (31)   Tests  934 passed (934)
```

Types and lint: `api` and `services/whatsapp` clean.

New tests on the source of round 2 (red, as they should be; `rest.ts`, which it lacks, was put in as an empty helper):

```
two-venues, forgotten, random-order               Tests  15 failed | 7 passed (22)
jobs-while-off                                    Tests  28 failed | 3 passed (31)
no-table, the venue part                          Tests  2 failed | 1 passed | 16 skipped (19)   11 lines wrong
shared-number, sender (services/whatsapp)         Tests  8 failed | 23 passed (31)
```

These are the builder's own counts.

With the tried repairs, in a scratch copy:

```
Major 1: seven WhatsApp files                     Test Files  7 passed (7)     Tests  85 passed (85)
Major 1: the table, a venue's off, a venue's STOP Tests  1 passed | 18 skipped (19), each
Major 1: the table, two venues on one number      Tests  1 passed | 18 skipped (19)
Minor 1: jobs-while-off                           Tests  31 passed (31)
```

The last part of the table was red twice on the repaired copy first. The databases had been used many times by then, and a made-up number met an older made-up account. It then passed on the repaired copy (35 lines), and on this code on three used databases. The whole table on this code passed at the first go.

The checker's own probes ran in scratch copies. They are not in the repository.

Not checked:
- A real phone, a real WhatsApp number, the real host.
- A real outage of hours: tries were brought forward instead of waited for.
- The whole api test set, `services/notify`, the 1:1 plan flow with its SQL, and the api bundle. The builder ran them.
- The builder's list of guards taken out one at a time was not repeated.
- News and offers in the random orders. Their own tests ran.
- The web and phone Settings pages: read, not opened. Web and phone tests did not run.
- The health check itself: only its question to the database ran.
- This work together with the newest commit of `main`: merged without a clash, not tested together.

## Ready rows for docs/OPEN-ITEMS.md

| Where from | File | What | Weight |
| --- | --- | --- | --- |
| pxwaoff2 round 3, #1 | `.review/pxwaoff2-r3.md`; services/whatsapp/src/flows/venue.ts (`handleVenueMessage`), apps/api/src/modules/whatsapp/jobs.ts (`handleMessage`) | A venue's "off" on its page can be undone by an older message of its own that still waits. Fix, tried, 12 lines: carry out the page's off before a message from that number is read, as `noFirst` does for people. Add START to the venue lines of the table of noes. On `main` before this work too. | major, before WhatsApp is on |
| pxwaoff2 round 3, minor 1 | `.review/pxwaoff2-r3.md`; apps/api/src/modules/whatsapp/rest.ts (`restWhileOff`) | WhatsApp is set to on and its worker does not start: the jobs at rest stay hidden from the health check. Fix, tried: the API wakes them when it starts with WhatsApp on. | minor, before WhatsApp is on |
| pxwaoff2 round 3, minor 2 | `.review/pxwaoff2-r3.md`; apps/api/src/modules/whatsapp/jobs.ts (`forgetNumber`) | A venue's number that is also its owner's own goes with the owner's account at the worker's next start. The page says "on", and nothing can be sent. Fix, not tried: save the number again when it is kept for a venue. | minor, before WhatsApp is on |
| pxwaoff2 round 3, minor 3 | `.review/pxwaoff2-r3.md`; apps/api/src/modules/whatsapp/person.ts (`accountStays`) | A number with a new owner keeps the old owner's yes, now also after 12 silent months, while the new owner's page says "off". Nothing changes a number today. Settle it together with the row of round 1, minor 2, before the first page that does. | before a number can be changed |
| pxwaoff2 round 3, minor 4 | `.review/pxwaoff2-r3.md`; services/whatsapp/src/flows/venue.ts (`venueStop`) | Two venues on one number, STOP and then START to our other number: one page says "on" and nothing goes. Fix, not tried: mark every venue on the number as stopped. Take it into the row "two venues, STOP then START". | minor |
