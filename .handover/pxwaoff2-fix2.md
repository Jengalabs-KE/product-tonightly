# pxwaoff2-fix2: a no on WhatsApp holds, repair of round 2

Status: finished

Ran as: opus, effort medium (as the brief sets it). Started from `origin/claude/pxwaoff2-fix1-lhdai7` (b7a6ba3cc). WhatsApp and `WA_PEOPLE_FLOW` stay off. Only the pretend host was used, with made-up people, venues and numbers.

**In short:** major 1 and minors 1 to 4 are closed, each with tests. The two tables have no wrong line. No database step, no settings file changed, `infra/monitoring` read only. Two more faults were found by the new tests and repaired (points 6 and 7).

## Founder said

(nothing)

## What changed

1. **Major 1, two venues on one number** (`waits.ts`, `runtime.ts`; `services/whatsapp`: `sender.ts`, `flows/venue.ts`, `store/state.ts`).
   - While the off of one venue still waits as a job, nothing goes to the number. That covers a venue that moved to another number and then switched off.
   - The other venue's messages are not lost. A booking request goes back in the queue. Other words wait with the booking, in their order. Both go after the off is done, once, also after a restart.
   - A page's off now ends only that venue's own bookings, and the other venue's yes stays. A STOP is still the number's.
2. **Minor 1, jobs while WhatsApp is off** (`enqueue.ts`, `rest.ts`, `server-main.ts`, `consents/*`, `worker/handlers.ts`).
   - WhatsApp never on: no deletion, no, "on again" or venue's off leaves a job. The no itself is saved, and the sender reads it.
   - Switched off after it was on: the jobs must stay, for a no is among them. The API puts them to rest, at its start and once a minute: due in the year 2100, tries given back. The health check does not count them. The WhatsApp worker wakes them when it comes on.
3. **Minor 2, 12 silent months** (`person.ts`, `jobs.ts`, `gateway.ts`, `privacy/retention.ts`). The yes is taken back only when no account that stays has the number. The proof of consent says why a yes ended: account deleted, 12 silent months, or number removed.
4. **Minor 3** (`jobs.ts`, `privacy/consent.ts`). A message sent before the number was forgotten is not acted on. A STOP still counts, and nobody is answered.
5. **Minor 4** (`consents/deletion.ts`, `person.ts`). Each deletion request is a new no. A START is weighed by the last one.
6. **Found by the job table, on `main` too:** a venue whose row was there before the WhatsApp worker started was "on" for the gateway, but without its number. Nothing could be sent to it. Repaired (`jobs.ts`, `venue_optin`).
7. **Found by the random orders, new with fix1:** two accounts go one after the other on the same number while the first forgetting still waits. The second got no forgetting of its own, and a START sent between the two could bring the number back. Repaired (`worker/handlers.ts`).

No older test was taken out or made weaker. `no-table.test.ts` and `sender.test.ts` got new cases. Nothing is deleted that was not deleted before. No number, name or text is in an alarm or a log.

## Table 1: jobs left for the WhatsApp worker

Made by `apps/api/src/modules/whatsapp/test/jobs-while-off.test.ts`. The health check's own question to the database is read from `infra/monitoring/healthcheck.sh` and asked as of 30 minutes later (it is red from 15).

On the old code 25 of these 27 lines were wrong: each of the 25 was counted by the health check. (For that count, repair 6 was put into the old code first. Without it most of the second half fails earlier.)

| What happens | WhatsApp | Jobs left | At rest | Counted by the health check | Is the no kept | Left after it comes on | Line |
| --- | --- | --- | --- | --- | --- | --- | --- |
| off in the app | never on | none | - | no | yes | none | right |
| news and offers off | never on | none | - | no | yes | none | right |
| off, then on again | never on | none | - | no | the yes stands | none | right |
| the account is to be deleted | never on | none | - | no | yes | none | right |
| the deletion is asked for twice | never on | none | - | no | yes | none | right |
| the deletion is taken back | never on | none | - | no | yes | none | right |
| the account is gone (forget, forget_hash, forget_number) | never on | none | - | no | yes | none | right |
| silent for 12 months | never on | none | - | no | the yes stands | none | right |
| the clean-up of older withdrawals | never on | none | - | no | yes | none | right |
| a venue's off on its page | never on | none | - | no | yes | none | right |
| off in the app | off after it was on | contact_off | yes | no | yes | none | right |
| news and offers off | off after it was on | marketing_off | yes | no | yes | none | right |
| off, then on again | off after it was on | contact_off, contact_again | yes | no | the yes stands | none | right |
| the account is to be deleted | off after it was on | contact_off | yes | no | yes | none | right |
| the deletion is asked for twice | off after it was on | contact_off, contact_off | yes | no | yes | none | right |
| the deletion is taken back | off after it was on | contact_off | yes | no | yes | none | right |
| the account is gone (forget, forget_hash, forget_number) | off after it was on | contact_off, forget_number, forget_hash, forget | yes | no | yes | none | right |
| silent for 12 months | off after it was on | forget_hash | yes | no | the yes stands | none | right |
| the clean-up of older withdrawals | off after it was on | contact_off | yes | no | yes | none | right |
| a venue's off on its page | off after it was on | venue_optin | yes | no | yes | none | right |
| a no that failed six times before | off after it was on | contact_off | yes | no | yes | none | right |
| STOP on WhatsApp, not handled yet | off after it was on | whatsapp.inbound | yes | no | yes | none | right |
| on in the app, not handled yet | off after it was on | contact_on | yes | no | the yes stands | none | right |
| a venue's on, not handled yet | off after it was on | venue_optin | yes | no | the yes stands | none | right |
| a notification handed over | off after it was on | notify | yes | no | the yes stands | none | right |
| a 1:1 plan's organiser acts from the app | off after it was on | people_command | yes | no | the yes stands | none | right |
| the worker's own minute and hour jobs | off after it was on | whatsapp.tick, whatsapp.sweep | yes | no | the yes stands | none | right |

What can only come about after WhatsApp was on: with WhatsApp never on, no page or route takes it. A test asks each of them.

## Table 2: every way to say no

Made by `no-table.test.ts`: 673 lines, none wrong. New in it: WhatsApp itself failing, a save that fails, START, two noes at one moment, "on again" for a venue, two venues on one number. The new cases ran for two of the four ways in (the app, a 1:1 plan), to keep the test near 7 minutes. The full table is at the end. Here: wrong lines, by the way to say no and by what fails.

| The way to say no | nothing | the job, once | the job, for hours | the worker stopped | the setting can not be read | the host fails | the save fails | All |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| off in the app | 0 of 24 | 0 of 24 | 0 of 24 | 0 of 24 | 0 of 24 | 0 of 14 | 0 of 14 | 0 of 148 |
| STOP on WhatsApp | 0 of 24 | 0 of 24 | 0 of 24 | 0 of 24 | 0 of 24 | 0 of 14 | 0 of 14 | 0 of 148 |
| account to be deleted | 0 of 24 | 0 of 24 | 0 of 24 | 0 of 24 | 0 of 24 | 0 of 14 | 0 of 14 | 0 of 148 |
| account gone | 0 of 20 | 0 of 20 | 0 of 20 | 0 of 20 | 0 of 20 | 0 of 12 | 0 of 12 | 0 of 124 |
| a venue's off on its page | 0 of 5 | 0 of 5 | 0 of 5 | 0 of 5 | 0 of 5 | 0 of 5 | 0 of 5 | 0 of 35 |
| a venue's STOP on WhatsApp | 0 of 5 | 0 of 5 | 0 of 5 | 0 of 5 | 0 of 5 | 0 of 5 | 0 of 5 | 0 of 35 |
| one of two venues on the number, on its page | 0 of 5 | 0 of 5 | 0 of 5 | 0 of 5 | 0 of 5 | 0 of 5 | 0 of 5 | 0 of 35 |

On the old code the two venues on one number were wrong in 11 of 35 lines. The venue's own STOP was right in all 35. The people's part of the longer table was not run on the old code.

**Random orders** (`random-order.test.ts`): 12 people, 7 words each, from a fixed start, about 25 seconds. The worker runs, stands still, dies, fails ten times, handles messages late, WhatsApp is down, or a save fails. Red on the old code. Besides the fixed start, eight more starts ran on the final code, all right.

## Tests

Local PostgreSQL (Supabase in Docker), each part on its own copy of a fresh database built from all 169 migrations. No GitHub workflow was run.

New tests on the old source (red, as they should be; the helpers it lacks were put in as empty ones):

```
forgotten.test.ts, two-venues.test.ts                Tests  14 failed | 7 passed (21)
jobs-while-off.test.ts                               Tests  28 failed | 3 passed (31)
random-order.test.ts                                 Tests  1 failed (1)
no-table.test.ts, the venue part                     Tests  2 failed | 1 passed | 16 skipped (19)
shared-number.test.ts, sender.test.ts (services)     Tests  8 failed | 23 passed (31)
```

The new tests that pass on the old source guard what was right already (for example "both venues off", "a START after the last request").

One guard taken out at a time, on `two-venues`, `forgotten` and `jobs-while-off` (52 tests):

```
The number is not held while the off waits           1 failed | 51 passed
A venue that moved number is not seen                2 failed | 50 passed
A job is left though nobody was on WhatsApp          7 failed | 45 passed
The yes of an account that stays is taken back       3 failed | 49 passed
A message from before the forgetting is acted on     7 failed | 45 passed
A second request saves no new no                     1 failed | 51 passed
A START is weighed by the first request              1 failed | 51 passed
A venue read at the start gets no number             17 failed | 35 passed
Tries are not given back at rest                     1 failed | 51 passed
A page's off ends the other venue's bookings         1 failed | 51 passed
A number that comes back loses its account           1 failed | 51 passed
The proof never says "account deleted"               1 failed | 51 passed
```

With the change:

```
WhatsApp set, all but the table, in one run          Test Files  18 passed (18)   Tests  232 passed (232)
The table, off in the app                            Tests  4 passed | 15 skipped (19)
The table, STOP                                      Tests  4 passed | 15 skipped (19)
The table, account to be deleted and gone            Tests  8 passed | 11 skipped (19)
The table, venues                                    Tests  3 passed | 16 skipped (19)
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
services/whatsapp, whole                             Test Files  31 passed (31)   Tests  934 passed (934)
```

Part 1 was red once: a guard that nobody may start the clean-up of old consents found its name in a new test. The new test was changed, not the guard, and the part ran again. After that only test files changed.

Types: api, services/whatsapp, services/notify clean. Lint: api and services/whatsapp clean. The api bundle builds.

Not run: web and phone. The settings pages were not opened. The health check itself was not run, only its question to the database.

## Done when

- Major 1 closed with tests: yes.
- Minor 1 closed with tests: yes. Every job is in table 1.
- Minors 2, 3 and 4 closed with tests: yes.
- The table has the missing cases, and the random orders are a test with a fixed start: yes.
- Both tables and the counts are here: yes.
- It is pushed: yes. No test runs any more: yes.

## Known limits

1. After WhatsApp was off for long, what still waited is done late: a chat message gets a late answer, an organiser's tap a late effect. Row in OPEN-ITEMS.
2. Jobs are put to rest by the API process. If it does not run, they are counted after 15 minutes.
3. On one number with two venues, START after a STOP turns on only the venue that was not marked off. The other turns it on again on its page. It errs to no. Row in OPEN-ITEMS.
4. If a venue's off can not be carried out for long, the other venue's request waits too. From 2 hours before the booked time it is not sent any more.
5. After 12 silent months nothing can be sent until the person writes again, for the number is gone, though the app shows their yes as on.
6. A message carries whole seconds. A START sent in the same second as a no counts as sent after it, as before.
7. A message sent after an account went, and before the forgetting has run, is a new start.
8. When a silent number is gone from the table too, all accounts' numbers are compared in memory, 1,000 at a time, and only if a yes is still held. Look again before hundreds of thousands of accounts.
9. Limits 1, 2, 3, 5, 6 and 8 of `.handover/pxwaoff2-fix1.md` still stand. Its limit 4 is closed here.

## Left

- `people.migration.sql` must move into `supabase/migrations` before `WA_PEOPLE_FLOW=1` (row in OPEN-ITEMS).
- Round 1, minor 2: an old number after a change of number (row in OPEN-ITEMS).
- The two new rows in OPEN-ITEMS (limits 1 and 3).

## The full table 2, on this code

| The way to say no | Came in by | What fails | What happens next | Anything sent after the no | Does the no arrive | The app says | Line |
| --- | --- | --- | --- | --- | --- | --- | --- |
| off in the app | the app | nothing | a message was waiting | no | yes | off | right |
| off in the app | the app | nothing | a new message | no | yes | off | right |
| off in the app | the app | nothing | on again | no | yes | on | right |
| off in the app | the app | nothing | a second no in another way | no | yes | off | right |
| off in the app | the app | nothing | the account deleted meanwhile | no | yes | signed out | right |
| off in the app | the app | nothing | START after it | no | yes | off, then on | right |
| off in the app | the app | nothing | two noes at one moment | no | yes | off | right |
| off in the app | the app | the job, once | a message was waiting | no | yes | off | right |
| off in the app | the app | the job, once | a new message | no | yes | off | right |
| off in the app | the app | the job, once | on again | no | yes | on | right |
| off in the app | the app | the job, once | a second no in another way | no | yes | off | right |
| off in the app | the app | the job, once | the account deleted meanwhile | no | yes | signed out | right |
| off in the app | the app | the job, once | START after it | no | yes | off, then on | right |
| off in the app | the app | the job, once | two noes at one moment | no | yes | off | right |
| off in the app | the app | the job, for hours | a message was waiting | no | yes | off | right |
| off in the app | the app | the job, for hours | a new message | no | yes | off | right |
| off in the app | the app | the job, for hours | on again | no | yes | on | right |
| off in the app | the app | the job, for hours | a second no in another way | no | yes | off | right |
| off in the app | the app | the job, for hours | the account deleted meanwhile | no | yes | signed out | right |
| off in the app | the app | the job, for hours | START after it | no | yes | off, then on | right |
| off in the app | the app | the job, for hours | two noes at one moment | no | yes | off | right |
| off in the app | the app | the worker stopped | a message was waiting | no | yes | off | right |
| off in the app | the app | the worker stopped | a new message | no | yes | off | right |
| off in the app | the app | the worker stopped | on again | no | yes | on | right |
| off in the app | the app | the worker stopped | a second no in another way | no | yes | off | right |
| off in the app | the app | the worker stopped | the account deleted meanwhile | no | yes | signed out | right |
| off in the app | the app | the worker stopped | START after it | no | yes | off, then on | right |
| off in the app | the app | the worker stopped | two noes at one moment | no | yes | off | right |
| off in the app | the app | the setting can not be read | a message was waiting | no | yes | off | right |
| off in the app | the app | the setting can not be read | a new message | no | yes | off | right |
| off in the app | the app | the setting can not be read | on again | no | yes | on | right |
| off in the app | the app | the setting can not be read | a second no in another way | no | yes | off | right |
| off in the app | the app | the setting can not be read | the account deleted meanwhile | no | yes | signed out | right |
| off in the app | the app | the setting can not be read | START after it | no | yes | off, then on | right |
| off in the app | the app | the setting can not be read | two noes at one moment | no | yes | off | right |
| off in the app | the app | the host fails | a message was waiting | no | yes | off | right |
| off in the app | the app | the host fails | a new message | no | yes | off | right |
| off in the app | the app | the host fails | on again | no | yes | on | right |
| off in the app | the app | the host fails | a second no in another way | no | yes | off | right |
| off in the app | the app | the host fails | the account deleted meanwhile | no | yes | signed out | right |
| off in the app | the app | the host fails | START after it | no | yes | off, then on | right |
| off in the app | the app | the host fails | two noes at one moment | no | yes | off | right |
| off in the app | the app | the save fails | a message was waiting | no | yes | off | right |
| off in the app | the app | the save fails | a new message | no | yes | off | right |
| off in the app | the app | the save fails | on again | no | yes | on | right |
| off in the app | the app | the save fails | a second no in another way | no | yes | off | right |
| off in the app | the app | the save fails | the account deleted meanwhile | no | yes | signed out | right |
| off in the app | the app | the save fails | START after it | no | yes | off, then on | right |
| off in the app | the app | the save fails | two noes at one moment | no | yes | off | right |
| off in the app | a plan's link | nothing | a message was waiting | no | yes | off | right |
| off in the app | a plan's link | nothing | a new message | no | yes | off | right |
| off in the app | a plan's link | nothing | on again | no | yes | on | right |
| off in the app | a plan's link | nothing | a second no in another way | no | yes | off | right |
| off in the app | a plan's link | nothing | the account deleted meanwhile | no | yes | signed out | right |
| off in the app | a plan's link | the job, once | a message was waiting | no | yes | off | right |
| off in the app | a plan's link | the job, once | a new message | no | yes | off | right |
| off in the app | a plan's link | the job, once | on again | no | yes | on | right |
| off in the app | a plan's link | the job, once | a second no in another way | no | yes | off | right |
| off in the app | a plan's link | the job, once | the account deleted meanwhile | no | yes | signed out | right |
| off in the app | a plan's link | the job, for hours | a message was waiting | no | yes | off | right |
| off in the app | a plan's link | the job, for hours | a new message | no | yes | off | right |
| off in the app | a plan's link | the job, for hours | on again | no | yes | on | right |
| off in the app | a plan's link | the job, for hours | a second no in another way | no | yes | off | right |
| off in the app | a plan's link | the job, for hours | the account deleted meanwhile | no | yes | signed out | right |
| off in the app | a plan's link | the worker stopped | a message was waiting | no | yes | off | right |
| off in the app | a plan's link | the worker stopped | a new message | no | yes | off | right |
| off in the app | a plan's link | the worker stopped | on again | no | yes | on | right |
| off in the app | a plan's link | the worker stopped | a second no in another way | no | yes | off | right |
| off in the app | a plan's link | the worker stopped | the account deleted meanwhile | no | yes | signed out | right |
| off in the app | a plan's link | the setting can not be read | a message was waiting | no | yes | off | right |
| off in the app | a plan's link | the setting can not be read | a new message | no | yes | off | right |
| off in the app | a plan's link | the setting can not be read | on again | no | yes | on | right |
| off in the app | a plan's link | the setting can not be read | a second no in another way | no | yes | off | right |
| off in the app | a plan's link | the setting can not be read | the account deleted meanwhile | no | yes | signed out | right |
| off in the app | a 1:1 plan | nothing | a message was waiting | no | yes | off | right |
| off in the app | a 1:1 plan | nothing | a new message | no | yes | off | right |
| off in the app | a 1:1 plan | nothing | on again | no | yes | on | right |
| off in the app | a 1:1 plan | nothing | a second no in another way | no | yes | off | right |
| off in the app | a 1:1 plan | nothing | the account deleted meanwhile | no | yes | signed out | right |
| off in the app | a 1:1 plan | nothing | START after it | no | yes | off, then on | right |
| off in the app | a 1:1 plan | nothing | two noes at one moment | no | yes | off | right |
| off in the app | a 1:1 plan | the job, once | a message was waiting | no | yes | off | right |
| off in the app | a 1:1 plan | the job, once | a new message | no | yes | off | right |
| off in the app | a 1:1 plan | the job, once | on again | no | yes | on | right |
| off in the app | a 1:1 plan | the job, once | a second no in another way | no | yes | off | right |
| off in the app | a 1:1 plan | the job, once | the account deleted meanwhile | no | yes | signed out | right |
| off in the app | a 1:1 plan | the job, once | START after it | no | yes | off, then on | right |
| off in the app | a 1:1 plan | the job, once | two noes at one moment | no | yes | off | right |
| off in the app | a 1:1 plan | the job, for hours | a message was waiting | no | yes | off | right |
| off in the app | a 1:1 plan | the job, for hours | a new message | no | yes | off | right |
| off in the app | a 1:1 plan | the job, for hours | on again | no | yes | on | right |
| off in the app | a 1:1 plan | the job, for hours | a second no in another way | no | yes | off | right |
| off in the app | a 1:1 plan | the job, for hours | the account deleted meanwhile | no | yes | signed out | right |
| off in the app | a 1:1 plan | the job, for hours | START after it | no | yes | off, then on | right |
| off in the app | a 1:1 plan | the job, for hours | two noes at one moment | no | yes | off | right |
| off in the app | a 1:1 plan | the worker stopped | a message was waiting | no | yes | off | right |
| off in the app | a 1:1 plan | the worker stopped | a new message | no | yes | off | right |
| off in the app | a 1:1 plan | the worker stopped | on again | no | yes | on | right |
| off in the app | a 1:1 plan | the worker stopped | a second no in another way | no | yes | off | right |
| off in the app | a 1:1 plan | the worker stopped | the account deleted meanwhile | no | yes | signed out | right |
| off in the app | a 1:1 plan | the worker stopped | START after it | no | yes | off, then on | right |
| off in the app | a 1:1 plan | the worker stopped | two noes at one moment | no | yes | off | right |
| off in the app | a 1:1 plan | the setting can not be read | a message was waiting | no | yes | off | right |
| off in the app | a 1:1 plan | the setting can not be read | a new message | no | yes | off | right |
| off in the app | a 1:1 plan | the setting can not be read | on again | no | yes | on | right |
| off in the app | a 1:1 plan | the setting can not be read | a second no in another way | no | yes | off | right |
| off in the app | a 1:1 plan | the setting can not be read | the account deleted meanwhile | no | yes | signed out | right |
| off in the app | a 1:1 plan | the setting can not be read | START after it | no | yes | off, then on | right |
| off in the app | a 1:1 plan | the setting can not be read | two noes at one moment | no | yes | off | right |
| off in the app | a 1:1 plan | the host fails | a message was waiting | no | yes | off | right |
| off in the app | a 1:1 plan | the host fails | a new message | no | yes | off | right |
| off in the app | a 1:1 plan | the host fails | on again | no | yes | on | right |
| off in the app | a 1:1 plan | the host fails | a second no in another way | no | yes | off | right |
| off in the app | a 1:1 plan | the host fails | the account deleted meanwhile | no | yes | signed out | right |
| off in the app | a 1:1 plan | the host fails | START after it | no | yes | off, then on | right |
| off in the app | a 1:1 plan | the host fails | two noes at one moment | no | yes | off | right |
| off in the app | a 1:1 plan | the save fails | a message was waiting | no | yes | off | right |
| off in the app | a 1:1 plan | the save fails | a new message | no | yes | off | right |
| off in the app | a 1:1 plan | the save fails | on again | no | yes | on | right |
| off in the app | a 1:1 plan | the save fails | a second no in another way | no | yes | off | right |
| off in the app | a 1:1 plan | the save fails | the account deleted meanwhile | no | yes | signed out | right |
| off in the app | a 1:1 plan | the save fails | START after it | no | yes | off, then on | right |
| off in the app | a 1:1 plan | the save fails | two noes at one moment | no | yes | off | right |
| off in the app | linked later | nothing | a message was waiting | no | yes | off | right |
| off in the app | linked later | nothing | a new message | no | yes | off | right |
| off in the app | linked later | nothing | on again | no | yes | on | right |
| off in the app | linked later | nothing | a second no in another way | no | yes | off | right |
| off in the app | linked later | nothing | the account deleted meanwhile | no | yes | signed out | right |
| off in the app | linked later | the job, once | a message was waiting | no | yes | off | right |
| off in the app | linked later | the job, once | a new message | no | yes | off | right |
| off in the app | linked later | the job, once | on again | no | yes | on | right |
| off in the app | linked later | the job, once | a second no in another way | no | yes | off | right |
| off in the app | linked later | the job, once | the account deleted meanwhile | no | yes | signed out | right |
| off in the app | linked later | the job, for hours | a message was waiting | no | yes | off | right |
| off in the app | linked later | the job, for hours | a new message | no | yes | off | right |
| off in the app | linked later | the job, for hours | on again | no | yes | on | right |
| off in the app | linked later | the job, for hours | a second no in another way | no | yes | off | right |
| off in the app | linked later | the job, for hours | the account deleted meanwhile | no | yes | signed out | right |
| off in the app | linked later | the worker stopped | a message was waiting | no | yes | off | right |
| off in the app | linked later | the worker stopped | a new message | no | yes | off | right |
| off in the app | linked later | the worker stopped | on again | no | yes | on | right |
| off in the app | linked later | the worker stopped | a second no in another way | no | yes | off | right |
| off in the app | linked later | the worker stopped | the account deleted meanwhile | no | yes | signed out | right |
| off in the app | linked later | the setting can not be read | a message was waiting | no | yes | off | right |
| off in the app | linked later | the setting can not be read | a new message | no | yes | off | right |
| off in the app | linked later | the setting can not be read | on again | no | yes | on | right |
| off in the app | linked later | the setting can not be read | a second no in another way | no | yes | off | right |
| off in the app | linked later | the setting can not be read | the account deleted meanwhile | no | yes | signed out | right |
| STOP on WhatsApp | the app | nothing | a message was waiting | no | yes | off | right |
| STOP on WhatsApp | the app | nothing | a new message | no | yes | off | right |
| STOP on WhatsApp | the app | nothing | on again | no | yes | off | right |
| STOP on WhatsApp | the app | nothing | a second no in another way | no | yes | off | right |
| STOP on WhatsApp | the app | nothing | the account deleted meanwhile | no | yes | signed out | right |
| STOP on WhatsApp | the app | nothing | START after it | no | yes | off, then on | right |
| STOP on WhatsApp | the app | nothing | two noes at one moment | no | yes | off | right |
| STOP on WhatsApp | the app | the job, once | a message was waiting | no | yes | off | right |
| STOP on WhatsApp | the app | the job, once | a new message | no | yes | off | right |
| STOP on WhatsApp | the app | the job, once | on again | no | yes | off | right |
| STOP on WhatsApp | the app | the job, once | a second no in another way | no | yes | off | right |
| STOP on WhatsApp | the app | the job, once | the account deleted meanwhile | no | yes | signed out | right |
| STOP on WhatsApp | the app | the job, once | START after it | no | yes | off, then on | right |
| STOP on WhatsApp | the app | the job, once | two noes at one moment | no | yes | off | right |
| STOP on WhatsApp | the app | the job, for hours | a message was waiting | no | yes | off | right |
| STOP on WhatsApp | the app | the job, for hours | a new message | no | yes | off | right |
| STOP on WhatsApp | the app | the job, for hours | on again | no | yes | off | right |
| STOP on WhatsApp | the app | the job, for hours | a second no in another way | no | yes | off | right |
| STOP on WhatsApp | the app | the job, for hours | the account deleted meanwhile | no | yes | signed out | right |
| STOP on WhatsApp | the app | the job, for hours | START after it | no | yes | off, then on | right |
| STOP on WhatsApp | the app | the job, for hours | two noes at one moment | no | yes | off | right |
| STOP on WhatsApp | the app | the worker stopped | a message was waiting | no | yes | off | right |
| STOP on WhatsApp | the app | the worker stopped | a new message | no | yes | off | right |
| STOP on WhatsApp | the app | the worker stopped | on again | no | yes | off | right |
| STOP on WhatsApp | the app | the worker stopped | a second no in another way | no | yes | off | right |
| STOP on WhatsApp | the app | the worker stopped | the account deleted meanwhile | no | yes | signed out | right |
| STOP on WhatsApp | the app | the worker stopped | START after it | no | yes | off, then on | right |
| STOP on WhatsApp | the app | the worker stopped | two noes at one moment | no | yes | off | right |
| STOP on WhatsApp | the app | the setting can not be read | a message was waiting | no | yes | off | right |
| STOP on WhatsApp | the app | the setting can not be read | a new message | no | yes | off | right |
| STOP on WhatsApp | the app | the setting can not be read | on again | no | yes | off | right |
| STOP on WhatsApp | the app | the setting can not be read | a second no in another way | no | yes | off | right |
| STOP on WhatsApp | the app | the setting can not be read | the account deleted meanwhile | no | yes | signed out | right |
| STOP on WhatsApp | the app | the setting can not be read | START after it | no | yes | off, then on | right |
| STOP on WhatsApp | the app | the setting can not be read | two noes at one moment | no | yes | off | right |
| STOP on WhatsApp | the app | the host fails | a message was waiting | no | yes | off | right |
| STOP on WhatsApp | the app | the host fails | a new message | no | yes | off | right |
| STOP on WhatsApp | the app | the host fails | on again | no | yes | off | right |
| STOP on WhatsApp | the app | the host fails | a second no in another way | no | yes | off | right |
| STOP on WhatsApp | the app | the host fails | the account deleted meanwhile | no | yes | signed out | right |
| STOP on WhatsApp | the app | the host fails | START after it | no | yes | off, then on | right |
| STOP on WhatsApp | the app | the host fails | two noes at one moment | no | yes | off | right |
| STOP on WhatsApp | the app | the save fails | a message was waiting | no | yes | off | right |
| STOP on WhatsApp | the app | the save fails | a new message | no | yes | off | right |
| STOP on WhatsApp | the app | the save fails | on again | no | yes | off | right |
| STOP on WhatsApp | the app | the save fails | a second no in another way | no | yes | off | right |
| STOP on WhatsApp | the app | the save fails | the account deleted meanwhile | no | yes | signed out | right |
| STOP on WhatsApp | the app | the save fails | START after it | no | yes | off, then on | right |
| STOP on WhatsApp | the app | the save fails | two noes at one moment | no | yes | off | right |
| STOP on WhatsApp | a plan's link | nothing | a message was waiting | no | yes | off | right |
| STOP on WhatsApp | a plan's link | nothing | a new message | no | yes | off | right |
| STOP on WhatsApp | a plan's link | nothing | on again | no | yes | off | right |
| STOP on WhatsApp | a plan's link | nothing | a second no in another way | no | yes | off | right |
| STOP on WhatsApp | a plan's link | nothing | the account deleted meanwhile | no | yes | signed out | right |
| STOP on WhatsApp | a plan's link | the job, once | a message was waiting | no | yes | off | right |
| STOP on WhatsApp | a plan's link | the job, once | a new message | no | yes | off | right |
| STOP on WhatsApp | a plan's link | the job, once | on again | no | yes | off | right |
| STOP on WhatsApp | a plan's link | the job, once | a second no in another way | no | yes | off | right |
| STOP on WhatsApp | a plan's link | the job, once | the account deleted meanwhile | no | yes | signed out | right |
| STOP on WhatsApp | a plan's link | the job, for hours | a message was waiting | no | yes | off | right |
| STOP on WhatsApp | a plan's link | the job, for hours | a new message | no | yes | off | right |
| STOP on WhatsApp | a plan's link | the job, for hours | on again | no | yes | off | right |
| STOP on WhatsApp | a plan's link | the job, for hours | a second no in another way | no | yes | off | right |
| STOP on WhatsApp | a plan's link | the job, for hours | the account deleted meanwhile | no | yes | signed out | right |
| STOP on WhatsApp | a plan's link | the worker stopped | a message was waiting | no | yes | off | right |
| STOP on WhatsApp | a plan's link | the worker stopped | a new message | no | yes | off | right |
| STOP on WhatsApp | a plan's link | the worker stopped | on again | no | yes | off | right |
| STOP on WhatsApp | a plan's link | the worker stopped | a second no in another way | no | yes | off | right |
| STOP on WhatsApp | a plan's link | the worker stopped | the account deleted meanwhile | no | yes | signed out | right |
| STOP on WhatsApp | a plan's link | the setting can not be read | a message was waiting | no | yes | off | right |
| STOP on WhatsApp | a plan's link | the setting can not be read | a new message | no | yes | off | right |
| STOP on WhatsApp | a plan's link | the setting can not be read | on again | no | yes | off | right |
| STOP on WhatsApp | a plan's link | the setting can not be read | a second no in another way | no | yes | off | right |
| STOP on WhatsApp | a plan's link | the setting can not be read | the account deleted meanwhile | no | yes | signed out | right |
| STOP on WhatsApp | a 1:1 plan | nothing | a message was waiting | no | yes | off | right |
| STOP on WhatsApp | a 1:1 plan | nothing | a new message | no | yes | off | right |
| STOP on WhatsApp | a 1:1 plan | nothing | on again | no | yes | off | right |
| STOP on WhatsApp | a 1:1 plan | nothing | a second no in another way | no | yes | off | right |
| STOP on WhatsApp | a 1:1 plan | nothing | the account deleted meanwhile | no | yes | signed out | right |
| STOP on WhatsApp | a 1:1 plan | nothing | START after it | no | yes | off, then on | right |
| STOP on WhatsApp | a 1:1 plan | nothing | two noes at one moment | no | yes | off | right |
| STOP on WhatsApp | a 1:1 plan | the job, once | a message was waiting | no | yes | off | right |
| STOP on WhatsApp | a 1:1 plan | the job, once | a new message | no | yes | off | right |
| STOP on WhatsApp | a 1:1 plan | the job, once | on again | no | yes | off | right |
| STOP on WhatsApp | a 1:1 plan | the job, once | a second no in another way | no | yes | off | right |
| STOP on WhatsApp | a 1:1 plan | the job, once | the account deleted meanwhile | no | yes | signed out | right |
| STOP on WhatsApp | a 1:1 plan | the job, once | START after it | no | yes | off, then on | right |
| STOP on WhatsApp | a 1:1 plan | the job, once | two noes at one moment | no | yes | off | right |
| STOP on WhatsApp | a 1:1 plan | the job, for hours | a message was waiting | no | yes | off | right |
| STOP on WhatsApp | a 1:1 plan | the job, for hours | a new message | no | yes | off | right |
| STOP on WhatsApp | a 1:1 plan | the job, for hours | on again | no | yes | off | right |
| STOP on WhatsApp | a 1:1 plan | the job, for hours | a second no in another way | no | yes | off | right |
| STOP on WhatsApp | a 1:1 plan | the job, for hours | the account deleted meanwhile | no | yes | signed out | right |
| STOP on WhatsApp | a 1:1 plan | the job, for hours | START after it | no | yes | off, then on | right |
| STOP on WhatsApp | a 1:1 plan | the job, for hours | two noes at one moment | no | yes | off | right |
| STOP on WhatsApp | a 1:1 plan | the worker stopped | a message was waiting | no | yes | off | right |
| STOP on WhatsApp | a 1:1 plan | the worker stopped | a new message | no | yes | off | right |
| STOP on WhatsApp | a 1:1 plan | the worker stopped | on again | no | yes | off | right |
| STOP on WhatsApp | a 1:1 plan | the worker stopped | a second no in another way | no | yes | off | right |
| STOP on WhatsApp | a 1:1 plan | the worker stopped | the account deleted meanwhile | no | yes | signed out | right |
| STOP on WhatsApp | a 1:1 plan | the worker stopped | START after it | no | yes | off, then on | right |
| STOP on WhatsApp | a 1:1 plan | the worker stopped | two noes at one moment | no | yes | off | right |
| STOP on WhatsApp | a 1:1 plan | the setting can not be read | a message was waiting | no | yes | off | right |
| STOP on WhatsApp | a 1:1 plan | the setting can not be read | a new message | no | yes | off | right |
| STOP on WhatsApp | a 1:1 plan | the setting can not be read | on again | no | yes | off | right |
| STOP on WhatsApp | a 1:1 plan | the setting can not be read | a second no in another way | no | yes | off | right |
| STOP on WhatsApp | a 1:1 plan | the setting can not be read | the account deleted meanwhile | no | yes | signed out | right |
| STOP on WhatsApp | a 1:1 plan | the setting can not be read | START after it | no | yes | off, then on | right |
| STOP on WhatsApp | a 1:1 plan | the setting can not be read | two noes at one moment | no | yes | off | right |
| STOP on WhatsApp | a 1:1 plan | the host fails | a message was waiting | no | yes | off | right |
| STOP on WhatsApp | a 1:1 plan | the host fails | a new message | no | yes | off | right |
| STOP on WhatsApp | a 1:1 plan | the host fails | on again | no | yes | off | right |
| STOP on WhatsApp | a 1:1 plan | the host fails | a second no in another way | no | yes | off | right |
| STOP on WhatsApp | a 1:1 plan | the host fails | the account deleted meanwhile | no | yes | signed out | right |
| STOP on WhatsApp | a 1:1 plan | the host fails | START after it | no | yes | off, then on | right |
| STOP on WhatsApp | a 1:1 plan | the host fails | two noes at one moment | no | yes | off | right |
| STOP on WhatsApp | a 1:1 plan | the save fails | a message was waiting | no | yes | off | right |
| STOP on WhatsApp | a 1:1 plan | the save fails | a new message | no | yes | off | right |
| STOP on WhatsApp | a 1:1 plan | the save fails | on again | no | yes | off | right |
| STOP on WhatsApp | a 1:1 plan | the save fails | a second no in another way | no | yes | off | right |
| STOP on WhatsApp | a 1:1 plan | the save fails | the account deleted meanwhile | no | yes | signed out | right |
| STOP on WhatsApp | a 1:1 plan | the save fails | START after it | no | yes | off, then on | right |
| STOP on WhatsApp | a 1:1 plan | the save fails | two noes at one moment | no | yes | off | right |
| STOP on WhatsApp | linked later | nothing | a message was waiting | no | yes | off | right |
| STOP on WhatsApp | linked later | nothing | a new message | no | yes | off | right |
| STOP on WhatsApp | linked later | nothing | on again | no | yes | off | right |
| STOP on WhatsApp | linked later | nothing | a second no in another way | no | yes | off | right |
| STOP on WhatsApp | linked later | nothing | the account deleted meanwhile | no | yes | signed out | right |
| STOP on WhatsApp | linked later | the job, once | a message was waiting | no | yes | off | right |
| STOP on WhatsApp | linked later | the job, once | a new message | no | yes | off | right |
| STOP on WhatsApp | linked later | the job, once | on again | no | yes | off | right |
| STOP on WhatsApp | linked later | the job, once | a second no in another way | no | yes | off | right |
| STOP on WhatsApp | linked later | the job, once | the account deleted meanwhile | no | yes | signed out | right |
| STOP on WhatsApp | linked later | the job, for hours | a message was waiting | no | yes | off | right |
| STOP on WhatsApp | linked later | the job, for hours | a new message | no | yes | off | right |
| STOP on WhatsApp | linked later | the job, for hours | on again | no | yes | off | right |
| STOP on WhatsApp | linked later | the job, for hours | a second no in another way | no | yes | off | right |
| STOP on WhatsApp | linked later | the job, for hours | the account deleted meanwhile | no | yes | signed out | right |
| STOP on WhatsApp | linked later | the worker stopped | a message was waiting | no | yes | off | right |
| STOP on WhatsApp | linked later | the worker stopped | a new message | no | yes | off | right |
| STOP on WhatsApp | linked later | the worker stopped | on again | no | yes | off | right |
| STOP on WhatsApp | linked later | the worker stopped | a second no in another way | no | yes | off | right |
| STOP on WhatsApp | linked later | the worker stopped | the account deleted meanwhile | no | yes | signed out | right |
| STOP on WhatsApp | linked later | the setting can not be read | a message was waiting | no | yes | off | right |
| STOP on WhatsApp | linked later | the setting can not be read | a new message | no | yes | off | right |
| STOP on WhatsApp | linked later | the setting can not be read | on again | no | yes | off | right |
| STOP on WhatsApp | linked later | the setting can not be read | a second no in another way | no | yes | off | right |
| STOP on WhatsApp | linked later | the setting can not be read | the account deleted meanwhile | no | yes | signed out | right |
| account to be deleted | the app | nothing | a message was waiting | no | yes | signed out | right |
| account to be deleted | the app | nothing | a new message | no | yes | signed out | right |
| account to be deleted | the app | nothing | on again | no | yes | off | right |
| account to be deleted | the app | nothing | a second no in another way | no | yes | signed out | right |
| account to be deleted | the app | nothing | the account deleted meanwhile | no | yes | signed out | right |
| account to be deleted | the app | nothing | START after it | no | yes | signed out | right |
| account to be deleted | the app | nothing | two noes at one moment | no | yes | signed out | right |
| account to be deleted | the app | the job, once | a message was waiting | no | yes | signed out | right |
| account to be deleted | the app | the job, once | a new message | no | yes | signed out | right |
| account to be deleted | the app | the job, once | on again | no | yes | off | right |
| account to be deleted | the app | the job, once | a second no in another way | no | yes | signed out | right |
| account to be deleted | the app | the job, once | the account deleted meanwhile | no | yes | signed out | right |
| account to be deleted | the app | the job, once | START after it | no | yes | signed out | right |
| account to be deleted | the app | the job, once | two noes at one moment | no | yes | signed out | right |
| account to be deleted | the app | the job, for hours | a message was waiting | no | yes | signed out | right |
| account to be deleted | the app | the job, for hours | a new message | no | yes | signed out | right |
| account to be deleted | the app | the job, for hours | on again | no | yes | off | right |
| account to be deleted | the app | the job, for hours | a second no in another way | no | yes | signed out | right |
| account to be deleted | the app | the job, for hours | the account deleted meanwhile | no | yes | signed out | right |
| account to be deleted | the app | the job, for hours | START after it | no | yes | signed out | right |
| account to be deleted | the app | the job, for hours | two noes at one moment | no | yes | signed out | right |
| account to be deleted | the app | the worker stopped | a message was waiting | no | yes | signed out | right |
| account to be deleted | the app | the worker stopped | a new message | no | yes | signed out | right |
| account to be deleted | the app | the worker stopped | on again | no | yes | off | right |
| account to be deleted | the app | the worker stopped | a second no in another way | no | yes | signed out | right |
| account to be deleted | the app | the worker stopped | the account deleted meanwhile | no | yes | signed out | right |
| account to be deleted | the app | the worker stopped | START after it | no | yes | signed out | right |
| account to be deleted | the app | the worker stopped | two noes at one moment | no | yes | signed out | right |
| account to be deleted | the app | the setting can not be read | a message was waiting | no | yes | signed out | right |
| account to be deleted | the app | the setting can not be read | a new message | no | yes | signed out | right |
| account to be deleted | the app | the setting can not be read | on again | no | yes | off | right |
| account to be deleted | the app | the setting can not be read | a second no in another way | no | yes | signed out | right |
| account to be deleted | the app | the setting can not be read | the account deleted meanwhile | no | yes | signed out | right |
| account to be deleted | the app | the setting can not be read | START after it | no | yes | signed out | right |
| account to be deleted | the app | the setting can not be read | two noes at one moment | no | yes | signed out | right |
| account to be deleted | the app | the host fails | a message was waiting | no | yes | signed out | right |
| account to be deleted | the app | the host fails | a new message | no | yes | signed out | right |
| account to be deleted | the app | the host fails | on again | no | yes | off | right |
| account to be deleted | the app | the host fails | a second no in another way | no | yes | signed out | right |
| account to be deleted | the app | the host fails | the account deleted meanwhile | no | yes | signed out | right |
| account to be deleted | the app | the host fails | START after it | no | yes | signed out | right |
| account to be deleted | the app | the host fails | two noes at one moment | no | yes | signed out | right |
| account to be deleted | the app | the save fails | a message was waiting | no | yes | signed out | right |
| account to be deleted | the app | the save fails | a new message | no | yes | signed out | right |
| account to be deleted | the app | the save fails | on again | no | yes | off | right |
| account to be deleted | the app | the save fails | a second no in another way | no | yes | signed out | right |
| account to be deleted | the app | the save fails | the account deleted meanwhile | no | yes | signed out | right |
| account to be deleted | the app | the save fails | START after it | no | yes | signed out | right |
| account to be deleted | the app | the save fails | two noes at one moment | no | yes | signed out | right |
| account to be deleted | a plan's link | nothing | a message was waiting | no | yes | signed out | right |
| account to be deleted | a plan's link | nothing | a new message | no | yes | signed out | right |
| account to be deleted | a plan's link | nothing | on again | no | yes | off | right |
| account to be deleted | a plan's link | nothing | a second no in another way | no | yes | signed out | right |
| account to be deleted | a plan's link | nothing | the account deleted meanwhile | no | yes | signed out | right |
| account to be deleted | a plan's link | the job, once | a message was waiting | no | yes | signed out | right |
| account to be deleted | a plan's link | the job, once | a new message | no | yes | signed out | right |
| account to be deleted | a plan's link | the job, once | on again | no | yes | off | right |
| account to be deleted | a plan's link | the job, once | a second no in another way | no | yes | signed out | right |
| account to be deleted | a plan's link | the job, once | the account deleted meanwhile | no | yes | signed out | right |
| account to be deleted | a plan's link | the job, for hours | a message was waiting | no | yes | signed out | right |
| account to be deleted | a plan's link | the job, for hours | a new message | no | yes | signed out | right |
| account to be deleted | a plan's link | the job, for hours | on again | no | yes | off | right |
| account to be deleted | a plan's link | the job, for hours | a second no in another way | no | yes | signed out | right |
| account to be deleted | a plan's link | the job, for hours | the account deleted meanwhile | no | yes | signed out | right |
| account to be deleted | a plan's link | the worker stopped | a message was waiting | no | yes | signed out | right |
| account to be deleted | a plan's link | the worker stopped | a new message | no | yes | signed out | right |
| account to be deleted | a plan's link | the worker stopped | on again | no | yes | off | right |
| account to be deleted | a plan's link | the worker stopped | a second no in another way | no | yes | signed out | right |
| account to be deleted | a plan's link | the worker stopped | the account deleted meanwhile | no | yes | signed out | right |
| account to be deleted | a plan's link | the setting can not be read | a message was waiting | no | yes | signed out | right |
| account to be deleted | a plan's link | the setting can not be read | a new message | no | yes | signed out | right |
| account to be deleted | a plan's link | the setting can not be read | on again | no | yes | off | right |
| account to be deleted | a plan's link | the setting can not be read | a second no in another way | no | yes | signed out | right |
| account to be deleted | a plan's link | the setting can not be read | the account deleted meanwhile | no | yes | signed out | right |
| account to be deleted | a 1:1 plan | nothing | a message was waiting | no | yes | signed out | right |
| account to be deleted | a 1:1 plan | nothing | a new message | no | yes | signed out | right |
| account to be deleted | a 1:1 plan | nothing | on again | no | yes | off | right |
| account to be deleted | a 1:1 plan | nothing | a second no in another way | no | yes | signed out | right |
| account to be deleted | a 1:1 plan | nothing | the account deleted meanwhile | no | yes | signed out | right |
| account to be deleted | a 1:1 plan | nothing | START after it | no | yes | signed out | right |
| account to be deleted | a 1:1 plan | nothing | two noes at one moment | no | yes | signed out | right |
| account to be deleted | a 1:1 plan | the job, once | a message was waiting | no | yes | signed out | right |
| account to be deleted | a 1:1 plan | the job, once | a new message | no | yes | signed out | right |
| account to be deleted | a 1:1 plan | the job, once | on again | no | yes | off | right |
| account to be deleted | a 1:1 plan | the job, once | a second no in another way | no | yes | signed out | right |
| account to be deleted | a 1:1 plan | the job, once | the account deleted meanwhile | no | yes | signed out | right |
| account to be deleted | a 1:1 plan | the job, once | START after it | no | yes | signed out | right |
| account to be deleted | a 1:1 plan | the job, once | two noes at one moment | no | yes | signed out | right |
| account to be deleted | a 1:1 plan | the job, for hours | a message was waiting | no | yes | signed out | right |
| account to be deleted | a 1:1 plan | the job, for hours | a new message | no | yes | signed out | right |
| account to be deleted | a 1:1 plan | the job, for hours | on again | no | yes | off | right |
| account to be deleted | a 1:1 plan | the job, for hours | a second no in another way | no | yes | signed out | right |
| account to be deleted | a 1:1 plan | the job, for hours | the account deleted meanwhile | no | yes | signed out | right |
| account to be deleted | a 1:1 plan | the job, for hours | START after it | no | yes | signed out | right |
| account to be deleted | a 1:1 plan | the job, for hours | two noes at one moment | no | yes | signed out | right |
| account to be deleted | a 1:1 plan | the worker stopped | a message was waiting | no | yes | signed out | right |
| account to be deleted | a 1:1 plan | the worker stopped | a new message | no | yes | signed out | right |
| account to be deleted | a 1:1 plan | the worker stopped | on again | no | yes | off | right |
| account to be deleted | a 1:1 plan | the worker stopped | a second no in another way | no | yes | signed out | right |
| account to be deleted | a 1:1 plan | the worker stopped | the account deleted meanwhile | no | yes | signed out | right |
| account to be deleted | a 1:1 plan | the worker stopped | START after it | no | yes | signed out | right |
| account to be deleted | a 1:1 plan | the worker stopped | two noes at one moment | no | yes | signed out | right |
| account to be deleted | a 1:1 plan | the setting can not be read | a message was waiting | no | yes | signed out | right |
| account to be deleted | a 1:1 plan | the setting can not be read | a new message | no | yes | signed out | right |
| account to be deleted | a 1:1 plan | the setting can not be read | on again | no | yes | off | right |
| account to be deleted | a 1:1 plan | the setting can not be read | a second no in another way | no | yes | signed out | right |
| account to be deleted | a 1:1 plan | the setting can not be read | the account deleted meanwhile | no | yes | signed out | right |
| account to be deleted | a 1:1 plan | the setting can not be read | START after it | no | yes | signed out | right |
| account to be deleted | a 1:1 plan | the setting can not be read | two noes at one moment | no | yes | signed out | right |
| account to be deleted | a 1:1 plan | the host fails | a message was waiting | no | yes | signed out | right |
| account to be deleted | a 1:1 plan | the host fails | a new message | no | yes | signed out | right |
| account to be deleted | a 1:1 plan | the host fails | on again | no | yes | off | right |
| account to be deleted | a 1:1 plan | the host fails | a second no in another way | no | yes | signed out | right |
| account to be deleted | a 1:1 plan | the host fails | the account deleted meanwhile | no | yes | signed out | right |
| account to be deleted | a 1:1 plan | the host fails | START after it | no | yes | signed out | right |
| account to be deleted | a 1:1 plan | the host fails | two noes at one moment | no | yes | signed out | right |
| account to be deleted | a 1:1 plan | the save fails | a message was waiting | no | yes | signed out | right |
| account to be deleted | a 1:1 plan | the save fails | a new message | no | yes | signed out | right |
| account to be deleted | a 1:1 plan | the save fails | on again | no | yes | off | right |
| account to be deleted | a 1:1 plan | the save fails | a second no in another way | no | yes | signed out | right |
| account to be deleted | a 1:1 plan | the save fails | the account deleted meanwhile | no | yes | signed out | right |
| account to be deleted | a 1:1 plan | the save fails | START after it | no | yes | signed out | right |
| account to be deleted | a 1:1 plan | the save fails | two noes at one moment | no | yes | signed out | right |
| account to be deleted | linked later | nothing | a message was waiting | no | yes | signed out | right |
| account to be deleted | linked later | nothing | a new message | no | yes | signed out | right |
| account to be deleted | linked later | nothing | on again | no | yes | off | right |
| account to be deleted | linked later | nothing | a second no in another way | no | yes | signed out | right |
| account to be deleted | linked later | nothing | the account deleted meanwhile | no | yes | signed out | right |
| account to be deleted | linked later | the job, once | a message was waiting | no | yes | signed out | right |
| account to be deleted | linked later | the job, once | a new message | no | yes | signed out | right |
| account to be deleted | linked later | the job, once | on again | no | yes | off | right |
| account to be deleted | linked later | the job, once | a second no in another way | no | yes | signed out | right |
| account to be deleted | linked later | the job, once | the account deleted meanwhile | no | yes | signed out | right |
| account to be deleted | linked later | the job, for hours | a message was waiting | no | yes | signed out | right |
| account to be deleted | linked later | the job, for hours | a new message | no | yes | signed out | right |
| account to be deleted | linked later | the job, for hours | on again | no | yes | off | right |
| account to be deleted | linked later | the job, for hours | a second no in another way | no | yes | signed out | right |
| account to be deleted | linked later | the job, for hours | the account deleted meanwhile | no | yes | signed out | right |
| account to be deleted | linked later | the worker stopped | a message was waiting | no | yes | signed out | right |
| account to be deleted | linked later | the worker stopped | a new message | no | yes | signed out | right |
| account to be deleted | linked later | the worker stopped | on again | no | yes | off | right |
| account to be deleted | linked later | the worker stopped | a second no in another way | no | yes | signed out | right |
| account to be deleted | linked later | the worker stopped | the account deleted meanwhile | no | yes | signed out | right |
| account to be deleted | linked later | the setting can not be read | a message was waiting | no | yes | signed out | right |
| account to be deleted | linked later | the setting can not be read | a new message | no | yes | signed out | right |
| account to be deleted | linked later | the setting can not be read | on again | no | yes | off | right |
| account to be deleted | linked later | the setting can not be read | a second no in another way | no | yes | signed out | right |
| account to be deleted | linked later | the setting can not be read | the account deleted meanwhile | no | yes | signed out | right |
| account gone | the app | nothing | a message was waiting | no | yes | signed out | right |
| account gone | the app | nothing | a new message | no | yes | signed out | right |
| account gone | the app | nothing | on again | no | yes | off | right |
| account gone | the app | nothing | a second no in another way | no | yes | signed out | right |
| account gone | the app | nothing | START after it | no | yes | signed out | right |
| account gone | the app | nothing | two noes at one moment | no | yes | signed out | right |
| account gone | the app | the job, once | a message was waiting | no | yes | signed out | right |
| account gone | the app | the job, once | a new message | no | yes | signed out | right |
| account gone | the app | the job, once | on again | no | yes | off | right |
| account gone | the app | the job, once | a second no in another way | no | yes | signed out | right |
| account gone | the app | the job, once | START after it | no | yes | signed out | right |
| account gone | the app | the job, once | two noes at one moment | no | yes | signed out | right |
| account gone | the app | the job, for hours | a message was waiting | no | yes | signed out | right |
| account gone | the app | the job, for hours | a new message | no | yes | signed out | right |
| account gone | the app | the job, for hours | on again | no | yes | off | right |
| account gone | the app | the job, for hours | a second no in another way | no | yes | signed out | right |
| account gone | the app | the job, for hours | START after it | no | yes | signed out | right |
| account gone | the app | the job, for hours | two noes at one moment | no | yes | signed out | right |
| account gone | the app | the worker stopped | a message was waiting | no | yes | signed out | right |
| account gone | the app | the worker stopped | a new message | no | yes | signed out | right |
| account gone | the app | the worker stopped | on again | no | yes | off | right |
| account gone | the app | the worker stopped | a second no in another way | no | yes | signed out | right |
| account gone | the app | the worker stopped | START after it | no | yes | signed out | right |
| account gone | the app | the worker stopped | two noes at one moment | no | yes | signed out | right |
| account gone | the app | the setting can not be read | a message was waiting | no | yes | signed out | right |
| account gone | the app | the setting can not be read | a new message | no | yes | signed out | right |
| account gone | the app | the setting can not be read | on again | no | yes | off | right |
| account gone | the app | the setting can not be read | a second no in another way | no | yes | signed out | right |
| account gone | the app | the setting can not be read | START after it | no | yes | signed out | right |
| account gone | the app | the setting can not be read | two noes at one moment | no | yes | signed out | right |
| account gone | the app | the host fails | a message was waiting | no | yes | signed out | right |
| account gone | the app | the host fails | a new message | no | yes | signed out | right |
| account gone | the app | the host fails | on again | no | yes | off | right |
| account gone | the app | the host fails | a second no in another way | no | yes | signed out | right |
| account gone | the app | the host fails | START after it | no | yes | signed out | right |
| account gone | the app | the host fails | two noes at one moment | no | yes | signed out | right |
| account gone | the app | the save fails | a message was waiting | no | yes | signed out | right |
| account gone | the app | the save fails | a new message | no | yes | signed out | right |
| account gone | the app | the save fails | on again | no | yes | off | right |
| account gone | the app | the save fails | a second no in another way | no | yes | signed out | right |
| account gone | the app | the save fails | START after it | no | yes | signed out | right |
| account gone | the app | the save fails | two noes at one moment | no | yes | signed out | right |
| account gone | a plan's link | nothing | a message was waiting | no | yes | signed out | right |
| account gone | a plan's link | nothing | a new message | no | yes | signed out | right |
| account gone | a plan's link | nothing | on again | no | yes | off | right |
| account gone | a plan's link | nothing | a second no in another way | no | yes | signed out | right |
| account gone | a plan's link | the job, once | a message was waiting | no | yes | signed out | right |
| account gone | a plan's link | the job, once | a new message | no | yes | signed out | right |
| account gone | a plan's link | the job, once | on again | no | yes | off | right |
| account gone | a plan's link | the job, once | a second no in another way | no | yes | signed out | right |
| account gone | a plan's link | the job, for hours | a message was waiting | no | yes | signed out | right |
| account gone | a plan's link | the job, for hours | a new message | no | yes | signed out | right |
| account gone | a plan's link | the job, for hours | on again | no | yes | off | right |
| account gone | a plan's link | the job, for hours | a second no in another way | no | yes | signed out | right |
| account gone | a plan's link | the worker stopped | a message was waiting | no | yes | signed out | right |
| account gone | a plan's link | the worker stopped | a new message | no | yes | signed out | right |
| account gone | a plan's link | the worker stopped | on again | no | yes | off | right |
| account gone | a plan's link | the worker stopped | a second no in another way | no | yes | signed out | right |
| account gone | a plan's link | the setting can not be read | a message was waiting | no | yes | signed out | right |
| account gone | a plan's link | the setting can not be read | a new message | no | yes | signed out | right |
| account gone | a plan's link | the setting can not be read | on again | no | yes | off | right |
| account gone | a plan's link | the setting can not be read | a second no in another way | no | yes | signed out | right |
| account gone | a 1:1 plan | nothing | a message was waiting | no | yes | signed out | right |
| account gone | a 1:1 plan | nothing | a new message | no | yes | signed out | right |
| account gone | a 1:1 plan | nothing | on again | no | yes | off | right |
| account gone | a 1:1 plan | nothing | a second no in another way | no | yes | signed out | right |
| account gone | a 1:1 plan | nothing | START after it | no | yes | signed out | right |
| account gone | a 1:1 plan | nothing | two noes at one moment | no | yes | signed out | right |
| account gone | a 1:1 plan | the job, once | a message was waiting | no | yes | signed out | right |
| account gone | a 1:1 plan | the job, once | a new message | no | yes | signed out | right |
| account gone | a 1:1 plan | the job, once | on again | no | yes | off | right |
| account gone | a 1:1 plan | the job, once | a second no in another way | no | yes | signed out | right |
| account gone | a 1:1 plan | the job, once | START after it | no | yes | signed out | right |
| account gone | a 1:1 plan | the job, once | two noes at one moment | no | yes | signed out | right |
| account gone | a 1:1 plan | the job, for hours | a message was waiting | no | yes | signed out | right |
| account gone | a 1:1 plan | the job, for hours | a new message | no | yes | signed out | right |
| account gone | a 1:1 plan | the job, for hours | on again | no | yes | off | right |
| account gone | a 1:1 plan | the job, for hours | a second no in another way | no | yes | signed out | right |
| account gone | a 1:1 plan | the job, for hours | START after it | no | yes | signed out | right |
| account gone | a 1:1 plan | the job, for hours | two noes at one moment | no | yes | signed out | right |
| account gone | a 1:1 plan | the worker stopped | a message was waiting | no | yes | signed out | right |
| account gone | a 1:1 plan | the worker stopped | a new message | no | yes | signed out | right |
| account gone | a 1:1 plan | the worker stopped | on again | no | yes | off | right |
| account gone | a 1:1 plan | the worker stopped | a second no in another way | no | yes | signed out | right |
| account gone | a 1:1 plan | the worker stopped | START after it | no | yes | signed out | right |
| account gone | a 1:1 plan | the worker stopped | two noes at one moment | no | yes | signed out | right |
| account gone | a 1:1 plan | the setting can not be read | a message was waiting | no | yes | signed out | right |
| account gone | a 1:1 plan | the setting can not be read | a new message | no | yes | signed out | right |
| account gone | a 1:1 plan | the setting can not be read | on again | no | yes | off | right |
| account gone | a 1:1 plan | the setting can not be read | a second no in another way | no | yes | signed out | right |
| account gone | a 1:1 plan | the setting can not be read | START after it | no | yes | signed out | right |
| account gone | a 1:1 plan | the setting can not be read | two noes at one moment | no | yes | signed out | right |
| account gone | a 1:1 plan | the host fails | a message was waiting | no | yes | signed out | right |
| account gone | a 1:1 plan | the host fails | a new message | no | yes | signed out | right |
| account gone | a 1:1 plan | the host fails | on again | no | yes | off | right |
| account gone | a 1:1 plan | the host fails | a second no in another way | no | yes | signed out | right |
| account gone | a 1:1 plan | the host fails | START after it | no | yes | signed out | right |
| account gone | a 1:1 plan | the host fails | two noes at one moment | no | yes | signed out | right |
| account gone | a 1:1 plan | the save fails | a message was waiting | no | yes | signed out | right |
| account gone | a 1:1 plan | the save fails | a new message | no | yes | signed out | right |
| account gone | a 1:1 plan | the save fails | on again | no | yes | off | right |
| account gone | a 1:1 plan | the save fails | a second no in another way | no | yes | signed out | right |
| account gone | a 1:1 plan | the save fails | START after it | no | yes | signed out | right |
| account gone | a 1:1 plan | the save fails | two noes at one moment | no | yes | signed out | right |
| account gone | linked later | nothing | a message was waiting | no | yes | signed out | right |
| account gone | linked later | nothing | a new message | no | yes | signed out | right |
| account gone | linked later | nothing | on again | no | yes | off | right |
| account gone | linked later | nothing | a second no in another way | no | yes | signed out | right |
| account gone | linked later | the job, once | a message was waiting | no | yes | signed out | right |
| account gone | linked later | the job, once | a new message | no | yes | signed out | right |
| account gone | linked later | the job, once | on again | no | yes | off | right |
| account gone | linked later | the job, once | a second no in another way | no | yes | signed out | right |
| account gone | linked later | the job, for hours | a message was waiting | no | yes | signed out | right |
| account gone | linked later | the job, for hours | a new message | no | yes | signed out | right |
| account gone | linked later | the job, for hours | on again | no | yes | off | right |
| account gone | linked later | the job, for hours | a second no in another way | no | yes | signed out | right |
| account gone | linked later | the worker stopped | a message was waiting | no | yes | signed out | right |
| account gone | linked later | the worker stopped | a new message | no | yes | signed out | right |
| account gone | linked later | the worker stopped | on again | no | yes | off | right |
| account gone | linked later | the worker stopped | a second no in another way | no | yes | signed out | right |
| account gone | linked later | the setting can not be read | a message was waiting | no | yes | signed out | right |
| account gone | linked later | the setting can not be read | a new message | no | yes | signed out | right |
| account gone | linked later | the setting can not be read | on again | no | yes | off | right |
| account gone | linked later | the setting can not be read | a second no in another way | no | yes | signed out | right |
| a venue's off on its page | its page | nothing | a message was waiting | no | yes | off | right |
| a venue's off on its page | its page | nothing | a new message | no | yes | off | right |
| a venue's off on its page | its page | nothing | a second no in another way | no | yes | off | right |
| a venue's off on its page | its page | nothing | on again | no | yes | on | right |
| a venue's off on its page | its page | nothing | two noes at one moment | no | yes | off | right |
| a venue's off on its page | its page | the job, once | a message was waiting | no | yes | off | right |
| a venue's off on its page | its page | the job, once | a new message | no | yes | off | right |
| a venue's off on its page | its page | the job, once | a second no in another way | no | yes | off | right |
| a venue's off on its page | its page | the job, once | on again | no | yes | on | right |
| a venue's off on its page | its page | the job, once | two noes at one moment | no | yes | off | right |
| a venue's off on its page | its page | the job, for hours | a message was waiting | no | yes | off | right |
| a venue's off on its page | its page | the job, for hours | a new message | no | yes | off | right |
| a venue's off on its page | its page | the job, for hours | a second no in another way | no | yes | off | right |
| a venue's off on its page | its page | the job, for hours | on again | no | yes | on | right |
| a venue's off on its page | its page | the job, for hours | two noes at one moment | no | yes | off | right |
| a venue's off on its page | its page | the worker stopped | a message was waiting | no | yes | off | right |
| a venue's off on its page | its page | the worker stopped | a new message | no | yes | off | right |
| a venue's off on its page | its page | the worker stopped | a second no in another way | no | yes | off | right |
| a venue's off on its page | its page | the worker stopped | on again | no | yes | on | right |
| a venue's off on its page | its page | the worker stopped | two noes at one moment | no | yes | off | right |
| a venue's off on its page | its page | the setting can not be read | a message was waiting | no | yes | off | right |
| a venue's off on its page | its page | the setting can not be read | a new message | no | yes | off | right |
| a venue's off on its page | its page | the setting can not be read | a second no in another way | no | yes | off | right |
| a venue's off on its page | its page | the setting can not be read | on again | no | yes | on | right |
| a venue's off on its page | its page | the setting can not be read | two noes at one moment | no | yes | off | right |
| a venue's off on its page | its page | the host fails | a message was waiting | no | yes | off | right |
| a venue's off on its page | its page | the host fails | a new message | no | yes | off | right |
| a venue's off on its page | its page | the host fails | a second no in another way | no | yes | off | right |
| a venue's off on its page | its page | the host fails | on again | no | yes | on | right |
| a venue's off on its page | its page | the host fails | two noes at one moment | no | yes | off | right |
| a venue's off on its page | its page | the save fails | a message was waiting | no | yes | off | right |
| a venue's off on its page | its page | the save fails | a new message | no | yes | off | right |
| a venue's off on its page | its page | the save fails | a second no in another way | no | yes | off | right |
| a venue's off on its page | its page | the save fails | on again | no | yes | on | right |
| a venue's off on its page | its page | the save fails | two noes at one moment | no | yes | off | right |
| a venue's STOP on WhatsApp | its page | nothing | a message was waiting | no | yes | off | right |
| a venue's STOP on WhatsApp | its page | nothing | a new message | no | yes | off | right |
| a venue's STOP on WhatsApp | its page | nothing | a second no in another way | no | yes | off | right |
| a venue's STOP on WhatsApp | its page | nothing | on again | no | yes | off, then on | right |
| a venue's STOP on WhatsApp | its page | nothing | two noes at one moment | no | yes | off | right |
| a venue's STOP on WhatsApp | its page | the job, once | a message was waiting | no | yes | off | right |
| a venue's STOP on WhatsApp | its page | the job, once | a new message | no | yes | off | right |
| a venue's STOP on WhatsApp | its page | the job, once | a second no in another way | no | yes | off | right |
| a venue's STOP on WhatsApp | its page | the job, once | on again | no | yes | off, then on | right |
| a venue's STOP on WhatsApp | its page | the job, once | two noes at one moment | no | yes | off | right |
| a venue's STOP on WhatsApp | its page | the job, for hours | a message was waiting | no | yes | off | right |
| a venue's STOP on WhatsApp | its page | the job, for hours | a new message | no | yes | off | right |
| a venue's STOP on WhatsApp | its page | the job, for hours | a second no in another way | no | yes | off | right |
| a venue's STOP on WhatsApp | its page | the job, for hours | on again | no | yes | off, then on | right |
| a venue's STOP on WhatsApp | its page | the job, for hours | two noes at one moment | no | yes | off | right |
| a venue's STOP on WhatsApp | its page | the worker stopped | a message was waiting | no | yes | off | right |
| a venue's STOP on WhatsApp | its page | the worker stopped | a new message | no | yes | off | right |
| a venue's STOP on WhatsApp | its page | the worker stopped | a second no in another way | no | yes | off | right |
| a venue's STOP on WhatsApp | its page | the worker stopped | on again | no | yes | off, then on | right |
| a venue's STOP on WhatsApp | its page | the worker stopped | two noes at one moment | no | yes | off | right |
| a venue's STOP on WhatsApp | its page | the setting can not be read | a message was waiting | no | yes | off | right |
| a venue's STOP on WhatsApp | its page | the setting can not be read | a new message | no | yes | off | right |
| a venue's STOP on WhatsApp | its page | the setting can not be read | a second no in another way | no | yes | off | right |
| a venue's STOP on WhatsApp | its page | the setting can not be read | on again | no | yes | off, then on | right |
| a venue's STOP on WhatsApp | its page | the setting can not be read | two noes at one moment | no | yes | off | right |
| a venue's STOP on WhatsApp | its page | the host fails | a message was waiting | no | yes | off | right |
| a venue's STOP on WhatsApp | its page | the host fails | a new message | no | yes | off | right |
| a venue's STOP on WhatsApp | its page | the host fails | a second no in another way | no | yes | off | right |
| a venue's STOP on WhatsApp | its page | the host fails | on again | no | yes | off, then on | right |
| a venue's STOP on WhatsApp | its page | the host fails | two noes at one moment | no | yes | off | right |
| a venue's STOP on WhatsApp | its page | the save fails | a message was waiting | no | yes | off | right |
| a venue's STOP on WhatsApp | its page | the save fails | a new message | no | yes | off | right |
| a venue's STOP on WhatsApp | its page | the save fails | a second no in another way | no | yes | off | right |
| a venue's STOP on WhatsApp | its page | the save fails | on again | no | yes | off, then on | right |
| a venue's STOP on WhatsApp | its page | the save fails | two noes at one moment | no | yes | off | right |
| one of two venues on the number, on its page | its page | nothing | a message was waiting | no | yes | off | right |
| one of two venues on the number, on its page | its page | nothing | a new message | no | yes | off | right |
| one of two venues on the number, on its page | its page | nothing | a second no in another way | no | yes | off | right |
| one of two venues on the number, on its page | its page | nothing | on again | no | yes | on | right |
| one of two venues on the number, on its page | its page | nothing | two noes at one moment | no | yes | off | right |
| one of two venues on the number, on its page | its page | the job, once | a message was waiting | no | yes | off | right |
| one of two venues on the number, on its page | its page | the job, once | a new message | no | yes | off | right |
| one of two venues on the number, on its page | its page | the job, once | a second no in another way | no | yes | off | right |
| one of two venues on the number, on its page | its page | the job, once | on again | no | yes | on | right |
| one of two venues on the number, on its page | its page | the job, once | two noes at one moment | no | yes | off | right |
| one of two venues on the number, on its page | its page | the job, for hours | a message was waiting | no | yes | off | right |
| one of two venues on the number, on its page | its page | the job, for hours | a new message | no | yes | off | right |
| one of two venues on the number, on its page | its page | the job, for hours | a second no in another way | no | yes | off | right |
| one of two venues on the number, on its page | its page | the job, for hours | on again | no | yes | on | right |
| one of two venues on the number, on its page | its page | the job, for hours | two noes at one moment | no | yes | off | right |
| one of two venues on the number, on its page | its page | the worker stopped | a message was waiting | no | yes | off | right |
| one of two venues on the number, on its page | its page | the worker stopped | a new message | no | yes | off | right |
| one of two venues on the number, on its page | its page | the worker stopped | a second no in another way | no | yes | off | right |
| one of two venues on the number, on its page | its page | the worker stopped | on again | no | yes | on | right |
| one of two venues on the number, on its page | its page | the worker stopped | two noes at one moment | no | yes | off | right |
| one of two venues on the number, on its page | its page | the setting can not be read | a message was waiting | no | yes | off | right |
| one of two venues on the number, on its page | its page | the setting can not be read | a new message | no | yes | off | right |
| one of two venues on the number, on its page | its page | the setting can not be read | a second no in another way | no | yes | off | right |
| one of two venues on the number, on its page | its page | the setting can not be read | on again | no | yes | on | right |
| one of two venues on the number, on its page | its page | the setting can not be read | two noes at one moment | no | yes | off | right |
| one of two venues on the number, on its page | its page | the host fails | a message was waiting | no | yes | off | right |
| one of two venues on the number, on its page | its page | the host fails | a new message | no | yes | off | right |
| one of two venues on the number, on its page | its page | the host fails | a second no in another way | no | yes | off | right |
| one of two venues on the number, on its page | its page | the host fails | on again | no | yes | on | right |
| one of two venues on the number, on its page | its page | the host fails | two noes at one moment | no | yes | off | right |
| one of two venues on the number, on its page | its page | the save fails | a message was waiting | no | yes | off | right |
| one of two venues on the number, on its page | its page | the save fails | a new message | no | yes | off | right |
| one of two venues on the number, on its page | its page | the save fails | a second no in another way | no | yes | off | right |
| one of two venues on the number, on its page | its page | the save fails | on again | no | yes | on | right |
| one of two venues on the number, on its page | its page | the save fails | two noes at one moment | no | yes | off | right |
