# pxwaoff2: "WhatsApp off" always reaches the messages

Status: finished

Ran as: opus, effort medium. Started from `origin/main` 08a821019. WhatsApp and `WA_PEOPLE_FLOW` stay off. Only the pretend host was used.

## Founder said

(nothing)

## The three rows, on the code of 08a821019

| Row | Still true? | Now |
| --- | --- | --- |
| pxwaoff-chk #2 | Yes. The new tests failed on the old code. | Closed, row taken out. Held by `whatsapp/test/off-holds.test.ts` and `services/whatsapp/test/sender.test.ts`. |
| pxwaoff-chk #3 | Yes. The new tests failed on the old code. | Closed, row taken out. Held by `off-holds.test.ts` and `test/contract/consent-cleanup.test.ts`. |
| pxcons2 round 1 | No. It was closed by pxwaoff. | Row taken out. Held by `whatsapp/test/consent-race.test.ts` ("a person who came in by WhatsApp"). |

## What changed

1. **The sender asks the person's own setting before each message, and before each new try** (`whatsapp/person.ts`, `services/whatsapp/src/send/sender.ts`). This is the way chosen. A no holds from the moment it is saved, whatever becomes of the job, so the app's "off" is true at once. It also covers plain messages inside the 24 hours. If the setting can not be read, nothing is sent.
   Two things still go: the answer to what the person writes to us after their no, and the answer to STOP. Venue talk has its own opt-in and is not touched.
2. **An off job is never dropped** (`worker/worker.ts`). The wait doubles each time, up to an hour, for as long as it takes. One alarm per person while it lasts: an error in the log and a row in the audit log. The server's health check already counts such a job as failed until it works. The alarm is not raised again after a stop of the worker or a hand-over.
3. **Off reaches people who came in only by a 1:1 plan** (`whatsapp/jobs.ts`), by their account's own number. On again brings back what the off took.
4. **The clean-up counts them** (`consents/cleanup.ts`, `consent-cleanup.ts`). It needs `WA_PHONE_HASH_PEPPER`, which the API container has when WhatsApp is set up. Without it, it says they were not counted. `docs/ops/CONSENT-CLEANUP.md` says so.
5. **A no is never turned into a yes.** A yes sent on WhatsApp before the no, and read after it, does not lift the no. A person who writes to us while their off waits is asked again before they are in a plan.
6. **A yes or a no in a chat now shows in the account whose number it is**, linked or not. Before, only linked numbers did.

No row is deleted by this work, except the link of a number, as before. No migration.

## Tests

Local PostgreSQL 17 (Supabase in Docker), databases built from zero from 169 migrations. No GitHub workflow was run.

New tests on the old code (tests kept, source put back):

- `off-holds.test.ts`: `Tests  19 failed | 2 passed (21)`
- `sender.test.ts`: `Tests  4 failed | 15 passed (19)`
- `consent-cleanup.test.ts`: `Tests  2 failed | 5 passed (7)`

The tests that passed on the old code guard what already worked: other jobs still end after their tries; a stop after the off was saved; venue talk and the answer to STOP still go. The other passes in the last two files are older tests. No older test was made weaker.

With the change:

- WhatsApp set, in two halves: `Test Files  7 passed (7)` `Tests  106 passed (106)` and `Test Files  6 passed (6)` `Tests  57 passed (57)`: 163, of which 21 new
- Worker, clean-up and consent contract tests: `Test Files  7 passed (7)` `Tests  81 passed (81)`
- services/notify on a fresh database: `Test Files  10 passed (10)` `Tests  132 passed (132)`; without one: `Test Files  18 passed (18)` `Tests  292 passed (292)`
- services/whatsapp, whole: `Test Files  30 passed (30)` `Tests  922 passed (922)`
- WhatsApp 1:1 flow, with its SQL on a real Postgres: `Test Files  6 passed (6)` `Tests  53 passed (53)`
- Consent unit tests: `Test Files  1 passed (1)` `Tests  31 passed (31)`
- Types: api, services/whatsapp, services/notify clean. Lint: services/whatsapp and services/notify whole, and in the api the folders changed: clean. The api bundle builds.

Not run: the rest of the api tests, web and phone. Nothing of theirs changed.

## Done when

- The three rows are closed with tests, or left as true rows: yes, all three closed.
- The counts are here: yes.
- Pushed: yes. No test runs any more: yes.

## Database step needed by someone else

`apps/api/src/modules/whatsapp/people.migration.sql` is still not in `supabase/migrations`. Until it is, the 1:1 plan flow can not save a plan on a real database. The new tests put that file on their scratch database and take it off again. It must land before `WA_PEOPLE_FLOW=1`. This work needs no step of its own.

## Known limits

1. A message already handed to WhatsApp when the no is saved can not be called back. No new try is made.
2. Someone who said yes in a chat before they had an account has no answer in the app's list of consents. `GET /me/whatsapp` now says "on" for them; the consents list says nothing until they answer. Off works for them either way.
3. If an account changed its number, and it came in only by a 1:1 plan on the old one, that old number can not be found from the account.
4. If a number moved to another account, the earlier account's off also takes the gateway's yes for that number. The new owner then gets nothing until they say yes again. It errs on the side of no.

## Left, not in this task

- The STOP a person sends on WhatsApp, and the "forget" of a deleted account, still have a fixed number of tries. They should get the same "never dropped" rule before WhatsApp goes live.
- For Nilay: should "off" in Settings also end a 1:1 plan the person started, as STOP does? Today the plan goes on and they hear nothing more from it.

## Line for STATUS.md

> pxwaoff2: "WhatsApp off" holds from the moment it is saved. The sender asks the person's setting before each message, the job is tried until it works with one alarm, and it reaches people from 1:1 plans. Before `WA_PEOPLE_FLOW=1`: land `people.migration.sql`.
