# pxwaoff2-fix1: a no on WhatsApp holds, however it is given. Check round 2

Reviewed commit: `b7a6ba3cc`, against `3251e3940` and `origin/main` `08a821019`. It sits straight on `main`, so there is no clash.
Blockers: 0
Majors: 1 (on `main` too, not made worse here; nothing can set it off today)
Minors: 4 (minors 1 and 2 are new with this work)
Tests: pass
Verdict: may it land: **no, not yet**. Repair minor 1 first: it counts from the day this lands, with WhatsApp off. Major 1 fits in the same go. Both repairs are a few lines and were tried.

The checker did not write the code. Made-up people, venues and numbers only, the pretend WhatsApp host, and a local throw-away database built from all 169 migrations. WhatsApp stayed off.

**In short:** the repair does what it says for people. Majors 1 to 5 and minor 1 of round 1 are closed. In 1,800 checks on random orders, nothing was sent to a person after a no, and the app never said a false "off". What is left is a venue that shares its number with another venue, and a job that stays behind for each deletion while WhatsApp is off.

## 1. The table

**Is each line true?** Yes. The table was made again here on a fresh database: 410 lines, none wrong.

**Is it whole?** Nearly. Not in it: the host failing, a save that fails, START, two noes at the same moment, "on again" for a venue, two venues on one number, and news and offers. The checker's own probe covered the first four:

- 100 made-up people, each with 9 steps in random order: yes, no, STOP, START, delete, keep the account, account gone, a new account on the same number, two noes at the same moment.
- Between the steps the worker ran, stood still, died, or failed ten times in a row; or the host failed; or the save failed.
- Each person was checked before and after the worker's turn.

| Asked of the probe | Result, five runs of 360 checks |
| --- | --- |
| A message sent after a no | 0 |
| A false "off" in the app | 0 |
| The list of consents and the WhatsApp page say two things | 0 |
| A no that did not arrive in the end | 0 |
| A START that was dropped after its 8 tries | 2 people. As on `main`. The app says "off", which is true. |

Three earlier runs used a stricter model. They showed minor 3.

Two venues on one number: major 1. "On again" for a venue was read, not tried.

## 2. The findings of round 1

| Round 1 | Now | How it was checked |
| --- | --- | --- |
| Major 1, a no in the app and then a deletion | Closed | Table, probe. Each of its two parts taken out: tests go red. |
| Major 2, deletion and somebody from a 1:1 plan | Closed | Table, probe. Taken out: tests go red. |
| Major 3, STOP comes late or is lost | Closed | Table, probe. Holds from the moment it comes in, also when its words are gone. |
| Major 4, the forgetting is dropped | Closed | Tests, probe. Taken out: a test goes red. |
| Major 5, a false "off" in Settings | Closed on the server | Tried on the server. Both pages take the WhatsApp line from this list (read, not opened). |
| Minor 1, the clean-up's count | Closed | Its new test is red on the old source. |

- **A deletion that is taken back:** WhatsApp stays off and the app says off, until the person says yes again. Right.
- **A number that comes back with a new account:** starts with no yes. One rare case is left: minor 3.
- **Two noes in two ways at once:** both are saved, no error, nothing sent.
- **A STOP while the worker is away:** nothing is sent, and the app says off at once.

## 3. Jobs that are never dropped

- **Can they pile up?** Not while the WhatsApp worker runs. With WhatsApp off they can: minor 1.
- **Do they hold up others?** No. With 1,000 of them waiting, one message took about 60 ms instead of 40 to 50. All 1,000 were done in 17 seconds. A failing one is tried once an hour at most.
- **Do they run for ever for somebody who is gone?** No. Each ends as soon as the gateway answers, also when the account, the venue or the message is gone.
- **One alarm?** One for all gone accounts together, one for each STOP number, one for each venue, one for each person who said no in the app. If the gateway is away for hours, there are as many alarms as people who said no in that time. No number, name or text was in any of them, nor in the log or the job's error.

## 4. The list of consents

- No yes was found that nobody gave. Not from a number linked to somebody else, not from an account that is gone, but for minor 3.
- No "off" was found while messages go to a person. For a venue: major 1.

## 5. Switches, database, tests

- `WA_ENABLED` and `WA_PEOPLE_FLOW` are untouched and off. No migration. No settings file changed.
- Nothing is deleted that was not deleted before.
- With WhatsApp off, one thing changes: minor 1.
- New tests on the old source are red, with the builder's own counts. Ten guards were taken out one at a time: each made at least one test red.
- Older tests: one changed (`services/whatsapp/test/privacy.test.ts`). It now asks for more. None was taken out, none is weaker.

## Majors

**1. Two venues on one number: the no of one does not hold until its job has run.**
`apps/api/src/modules/whatsapp/waits.ts:38` (`venueOffSince`).
- When: one of them turns WhatsApp off on its page and the job for it still waits. The check holds a number only when every venue on it is off. So a booking request for the venue that is off can still go out, while its page says "off". After the job it is right.
- Smallest fix: also hold the number while a `venue_optin` job waits for a venue on it that is off. The other venue's messages wait for that short time only.
- Tried: the fault yes. The fix yes: nothing was sent, all 410 lines of the table stay right, and 58 WhatsApp tests pass.
- `main` too: yes. Nobody is touched today: WhatsApp is off, and nothing in the app queues a booking request yet. If it does not go in with minor 1, it may land as a row.

## Minors

**1. With WhatsApp off, each deletion request leaves a job that nobody takes. New with this work.**
`apps/api/src/modules/consents/deletion.ts:25`.
- When: an account with a phone number asks to be deleted, on a server where the WhatsApp worker does not run. That is every server today. The job waits for good, also after the account is gone. The server's health check then counts a queue that is 15 minutes late or more, and shows red until somebody removes the job (`infra/monitoring/healthcheck.sh:97` and `:286`). A real queue fault would be hidden behind it.
- Smallest fix: queue the job only when somebody is on WhatsApp at all, with the same question the nightly sweep already asks. The no itself is still saved, and the sender reads that.
- Tried: the job left behind yes, and that the old source leaves none. The fix yes: no job is left, the table stays right, and the deletion tests pass. The health check itself was read, not run.
- `main` too: no.

**2. Twelve silent months: a person who keeps the account loses their yes, and the app still says "on". New with this work.**
`services/whatsapp/src/gateway.ts:412`; `apps/api/src/modules/whatsapp/jobs.ts:512` (`forget_hash`).
- When: the yearly clean-up removes the number of somebody who did not write for 12 months. It uses the same job as a deleted account, and that job now takes the yes back. If they write again, no plan message goes, though the app says "on". The proof of consent also says "account deleted", which is not so.
- Smallest fix: take the yes back only when no account that stays has this number.
- Tried: the fault yes, the fix no.
- `main` too: no, there the yes came back. It errs to no, so it is minor.

**3. A START or JOIN that is handled after the number was forgotten starts it again.**
`apps/api/src/modules/whatsapp/jobs.ts:750` (`handleMessage`).
- When: the person asked for the deletion, then sent START or JOIN, and that message was still waiting when the account went. The number and its yes come back. A new account on that number then shows WhatsApp as on. This is the builder's known limit 4, which names JOIN only. It does not need a failing job at that very moment: waiting behind an older message is enough.
- It is the person's own later message, so it is not counted as a yes made up.
- Smallest fix: the gateway already keeps when a number was forgotten. Do not act on a message that was sent before that.
- Tried: the fault yes, the fix no.
- `main` too: yes.

**4. A second deletion request does not count as a newer no.**
`apps/api/src/modules/consents/deletion.ts:19`; `apps/api/src/modules/whatsapp/person.ts:60`.
- When: a deletion is asked for twice, with a START between the two that is handled late, and the account is then kept. The START wins.
- Both apps hide the button after the first request, so nobody can get there from a page.
- Smallest fix: save a new no at each request, and weigh a START by the last one.
- Tried: the fault yes. A first, smaller fix did not help. The one above was not tried.
- `main` too: yes.

## Tests

Tests: pass

```
The table, 410 lines                              Test Files  1 passed (1)     Tests  18 passed (18)
WhatsApp set, first half                          Test Files  7 passed (7)     Tests  104 passed (104)
WhatsApp set, second half                         Test Files  7 passed (7)     Tests  75 passed (75)
Worker, consents, clean-up, terms, hand-over,
privacy and deletion                              Test Files  11 passed (11)   Tests  135 passed (135)
services/whatsapp, whole                          Test Files  30 passed (30)   Tests  924 passed (924)
1:1 plan flow, with its SQL on a database         Test Files  6 passed (6)     Tests  53 passed (53)
```

Types: `api` and `services/whatsapp` clean. Lint: `services/whatsapp` and the changed folders of `api` clean.

New tests on the old source (red, as they should be):

```
no-table.test.ts, in two parts   Tests  10 failed | 8 skipped (18)   and   Tests  8 failed | 10 skipped (18)
no-by-other-ways.test.ts         Tests  16 failed (16)
consent-cleanup.test.ts          Tests  1 failed | 7 passed (8)
sender.test.ts, privacy.test.ts  Tests  3 failed | 37 passed (40)
```

One guard taken out at a time, on `no-by-other-ways.test.ts` (16 tests):

```
A waiting STOP is not seen              4 failed | 12 passed
"To be deleted" is no no                2 failed | 14 passed
Forgetting is dropped again             1 failed | 15 passed
The number stays in the error           2 failed | 14 passed
A gone account's yes is shown           1 failed | 15 passed
The yes outlives the forgetting         3 failed | 13 passed
A finished forgetting is not closed     1 failed | 15 passed
Off leaves out marked accounts          1 failed | 15 passed
No no when a deletion is taken back     1 failed | 15 passed
The sweep queues no forgetting          4 failed | 12 passed
```

With the tried repairs of major 1 and minor 1, in a scratch copy:

```
The table, in two parts          Tests  10 passed | 8 skipped (18)   and   Tests  8 passed | 10 skipped (18)
WhatsApp, four files             Test Files  4 passed (4)     Tests  58 passed (58)
Deletion and clean-up            Test Files  2 passed (2)     Tests  21 passed (21)
```

The checker's own probes ran in scratch copies. They are not in the repository.

Not checked:
- A real phone, a real WhatsApp number, the real host.
- A real outage of hours: tries were brought forward instead of waited for.
- The random orders with the 1:1 plan flow switched on. Its own tests ran; people from a 1:1 plan were made by the yes that the flow leaves behind.
- News and offers, in the random orders. Their own tests ran.
- The web and phone Settings pages: read, not opened. Web and phone tests did not run.
- `services/notify`: nothing of it changed. The builder ran its tests.
- The rest of the api tests.
- "`main` too" was tried on `3251e3940`, which is `main` with the first part of this work, and read on `main` itself.

## Ready rows for docs/OPEN-ITEMS.md

Leave out the rows of what is repaired before landing.

| Where from | File | What | Weight |
| --- | --- | --- | --- |
| pxwaoff2 round 2, #1 | `.review/pxwaoff2-r2.md`; apps/api/src/modules/whatsapp/waits.ts (`venueOffSince`) | Two venues on one WhatsApp number: when one turns it off on its page, a booking request for it can still go out until its job has run. Fix, tried: hold the number while that job waits. Fix before anything queues a booking request on WhatsApp. | major |
| pxwaoff2 round 2, minor 1 | `.review/pxwaoff2-r2.md`; apps/api/src/modules/consents/deletion.ts | With WhatsApp off, each deletion request leaves a job that nobody takes, and the server's health check then shows a late queue for good. Fix, tried: queue it only when somebody is on WhatsApp. Fix before this work lands. | minor, before landing |
| pxwaoff2 round 2, minor 2 | `.review/pxwaoff2-r2.md`; services/whatsapp/src/gateway.ts (`forgetPerson`), apps/api/src/modules/whatsapp/jobs.ts (`forget_hash`) | After 12 months without a message, a person who keeps the account loses their WhatsApp yes while the app still says "on", and the proof says "account deleted". Fix, not tried: take the yes back only when no account that stays has the number. Fix before WhatsApp has been on for a year. | minor |
| pxwaoff2 round 2, minor 3 | `.review/pxwaoff2-r2.md`; apps/api/src/modules/whatsapp/jobs.ts (`handleMessage`) | A START or JOIN that still waits when the account goes, and is handled after the number was forgotten, starts the number again. Fix, not tried: do not act on a message sent before the number was forgotten. | minor |
| pxwaoff2 round 2, minor 4 | `.review/pxwaoff2-r2.md`; apps/api/src/modules/consents/deletion.ts, apps/api/src/modules/whatsapp/person.ts (`noOf`) | A second deletion request is not saved as a newer no. No page lets anybody ask twice today; settle it with the first one that does. | minor |
