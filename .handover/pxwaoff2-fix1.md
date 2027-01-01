# pxwaoff2-fix1: a no on WhatsApp holds, however it is given

Status: finished

Ran as: opus, effort medium. Started from `origin/claude/product-tonightly-fix-lmptar` (3251e3940). WhatsApp and `WA_PEOPLE_FLOW` stay off. Only the pretend host was used, with made-up people, venues and numbers.

## Founder said

(nothing)

## The table

Made by a test: `apps/api/src/modules/whatsapp/test/no-table.test.ts`. 410 lines. **240 were wrong on the old code, none now.** The full table is at the end. Here: wrong lines before → after, by the way to say no and by what fails.

| The way to say no | nothing | the job, once | the job, for hours | the worker stopped | the setting can not be read | All |
| --- | --- | --- | --- | --- | --- | --- |
| off in the app | 4 → 0 of 20 | 4 → 0 of 20 | 4 → 0 of 20 | 1 → 0 of 20 | 1 → 0 of 20 | 14 → 0 of 100 |
| STOP on WhatsApp | 8 → 0 of 20 | 16 → 0 of 20 | 16 → 0 of 20 | 13 → 0 of 20 | 0 → 0 of 20 | 53 → 0 of 100 |
| account to be deleted | 20 → 0 of 20 | 20 → 0 of 20 | 20 → 0 of 20 | 17 → 0 of 20 | 13 → 0 of 20 | 90 → 0 of 100 |
| account gone | 10 → 0 of 16 | 16 → 0 of 16 | 16 → 0 of 16 | 7 → 0 of 16 | 6 → 0 of 16 | 55 → 0 of 80 |
| a venue's off on its page | 3 → 0 of 3 | 3 → 0 of 3 | 3 → 0 of 3 | 3 → 0 of 3 | 3 → 0 of 3 | 15 → 0 of 15 |
| a venue's STOP on WhatsApp | 1 → 0 of 3 | 3 → 0 of 3 | 3 → 0 of 3 | 3 → 0 of 3 | 3 → 0 of 3 | 13 → 0 of 15 |

On the old code a message went out after the no in 227 lines, the no did not arrive in 110, and the app did not say what is so in 33.

How a person came in: the app, a plan's link, a 1:1 plan, linked later. What happens next: a message waits, a new message, on again, a second no in another way, the account deleted meanwhile.

- A plan has no stop of its own today. "No" in a 1:1 plan comes before any yes, and "can't make it" is an answer for the night. So the only other no is the venue's.
- "On again" after STOP: a yes in the app does not lift a STOP. The app says off, until START.
- "On again" after a deletion means it was taken back. After the account is gone it means a new account on the same number, with no answer yet.

## What changed

1. **Major 1.** Accounts marked for deletion count when the sender asks (`person.ts`, `accountsBehind`) and when an off is carried out (`jobs.ts`, `refsOf`).
2. **Major 2.** "To be deleted" is a no in `noOf`. Before accounts go, the nightly sweep queues `forget_number` for each account's own number (`worker/handlers.ts`). It carries the account's own hash of the number, for the core worker does not have the gateway's key. The WhatsApp worker finds the number by it. An old yes does not come back when somebody writes from that number later.
   **A deletion that is taken back:** WhatsApp stays off, and the app says off, until the person turns it on again in the app or sends START. The no is saved with the request (`consents/deletion.ts`). A START they sent after the request counts as their own yes, but only once they keep the account. A request made before this change gets its no when it is taken back.
3. **Major 3.** The webhook marks a message that asks to stop, by the gateway's own rule. Its job is never dropped, with the waits and the one alarm of `retryOff`. The sender sees the STOP from the moment it came in (`waits.ts`). If its words are cleared after 2 days, it still holds.
4. **Major 4.** `forget`, `forget_hash` and `forget_number` are never dropped. The alarm works without a user id: one for all gone accounts together, one for each STOP number, one for each venue. The alarm, the log and the job's error hold no number, name or text.
5. **Major 5, on the server.** The list of consents says what the gateway holds for the person's own number, by the same rules as `GET /me/whatsapp` (`held.ts`). A yes given in a chat before the account shows as on. A STOP shows as off at once. A yes is shown only if the person gave it: not one from a number linked to somebody else, not one that waits to be forgotten. Both pages read this list, so neither needs a change.
6. **Minor 1.** The clean-up counts those accounts too (`consents/cleanup.ts`).
7. **Found by the table: the venue's off on its page.** Plain messages went on inside the 24 hours. Now nothing goes, but for the answer to what the venue wrote after it. `venue_optin` is never dropped either.

No database step was needed. No row of a person is deleted that was not deleted before.

One older test changed: `services/whatsapp/test/privacy.test.ts`, "a person who comes back after deletion keeps new and old consent rows". It took the old yes as still standing after the deletion, which is what major 2 forbids. It now asks for more: no yes on coming back, a yes after START, and all three rows kept.

## Tests

Local PostgreSQL 17 (Supabase in Docker), databases built from zero from 169 migrations. No GitHub workflow was run. Parts ran side by side, each on its own copy of a fresh database.

New tests on the old source:

```
no-table.test.ts           Tests  18 failed (18)
no-by-other-ways.test.ts   Tests  16 failed (16)
consent-cleanup.test.ts    Tests  1 failed | 7 passed (8)      (the 7 are older)
sender.test.ts, privacy.test.ts (services/whatsapp)
                           Tests  3 failed | 37 passed (40)    (the 37 are older)
```

With the change:

```
WhatsApp set, whole, in one run              Test Files  15 passed (15)   Tests  197 passed (197)
Worker, account deletion, hand-over          Test Files  6 passed (6)     Tests  105 passed (105)
Consent, terms, feedback                     Test Files  6 passed (6)     Tests  75 passed (75)
Other tests that delete accounts, 1          Test Files  13 passed (13)   Tests  202 passed (202)
Other tests that delete accounts, 2          Test Files  6 passed (6)     Tests  105 passed (105)
Takes: photo consent, moderation             Test Files  2 passed (2)     Tests  64 passed (64)
Consent unit tests                           Test Files  1 passed (1)     Tests  31 passed (31)
1:1 plan flow, with its SQL on a database    Test Files  6 passed (6)     Tests  53 passed (53)
services/notify on a fresh database          Test Files  10 passed (10)   Tests  132 passed (132)
services/notify without one                  Test Files  18 passed (18)   Tests  292 passed (292)
services/whatsapp, whole                     Test Files  30 passed (30)   Tests  924 passed (924)
```

Types: api, services/whatsapp, services/notify clean. Lint: api and services/whatsapp clean. The api bundle builds.

Not run: the rest of the api tests, web and phone. The two settings pages were not opened.

## Done when

- Majors 1 to 5 and minor 1 are closed with tests: yes.
- The table and the counts are here: yes.
- Rows for `people.migration.sql` and minor 2 are in `docs/OPEN-ITEMS.md`: yes.
- It is pushed: yes. No test runs any more: yes.

## Known limits

1. A message that was already handed to WhatsApp can not be called back.
2. An event older than 7 days when it reaches us is still ignored, a STOP too. That is the guard against repeats.
3. A START that waits more than 2 days loses its words and is not carried out. It must be sent again. This errs to no.
4. A JOIN sent before the account was deleted, and handled after the gateway forgot the number, starts them again. It needs a failing job at that very moment.
5. An account deleted by hand in the database, not by the nightly sweep, makes no `forget_number`. A person from a 1:1 plan is then not forgotten.
6. The list of consents needs the gateway's key, so it says more only where WhatsApp runs with the api (`WA_WITH_API=1`). Without it, it holds the stored answers alone, as before.
7. `forget_number` compares every number the gateway holds, one job for each deleted account. Fine for thousands of numbers. Look again before hundreds of thousands.
8. Checked on the pretend host only. Tries of many hours were brought forward, not waited for.

## Left

- `people.migration.sql` must move into `supabase/migrations` before `WA_PEOPLE_FLOW=1` (row in OPEN-ITEMS).
- Minor 2, an old number after a change of number (row in OPEN-ITEMS).

## The full table, on this code

| The way to say no | Came in by | What fails | What happens next | Anything sent after the no | Does the no arrive | The app says | Line |
| --- | --- | --- | --- | --- | --- | --- | --- |
| off in the app | the app | nothing | a message was waiting | no | yes | off | right |
| off in the app | the app | nothing | a new message | no | yes | off | right |
| off in the app | the app | nothing | on again | no | yes | on | right |
| off in the app | the app | nothing | a second no in another way | no | yes | off | right |
| off in the app | the app | nothing | the account deleted meanwhile | no | yes | signed out | right |
| off in the app | the app | the job, once | a message was waiting | no | yes | off | right |
| off in the app | the app | the job, once | a new message | no | yes | off | right |
| off in the app | the app | the job, once | on again | no | yes | on | right |
| off in the app | the app | the job, once | a second no in another way | no | yes | off | right |
| off in the app | the app | the job, once | the account deleted meanwhile | no | yes | signed out | right |
| off in the app | the app | the job, for hours | a message was waiting | no | yes | off | right |
| off in the app | the app | the job, for hours | a new message | no | yes | off | right |
| off in the app | the app | the job, for hours | on again | no | yes | on | right |
| off in the app | the app | the job, for hours | a second no in another way | no | yes | off | right |
| off in the app | the app | the job, for hours | the account deleted meanwhile | no | yes | signed out | right |
| off in the app | the app | the worker stopped | a message was waiting | no | yes | off | right |
| off in the app | the app | the worker stopped | a new message | no | yes | off | right |
| off in the app | the app | the worker stopped | on again | no | yes | on | right |
| off in the app | the app | the worker stopped | a second no in another way | no | yes | off | right |
| off in the app | the app | the worker stopped | the account deleted meanwhile | no | yes | signed out | right |
| off in the app | the app | the setting can not be read | a message was waiting | no | yes | off | right |
| off in the app | the app | the setting can not be read | a new message | no | yes | off | right |
| off in the app | the app | the setting can not be read | on again | no | yes | on | right |
| off in the app | the app | the setting can not be read | a second no in another way | no | yes | off | right |
| off in the app | the app | the setting can not be read | the account deleted meanwhile | no | yes | signed out | right |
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
| off in the app | a 1:1 plan | the job, once | a message was waiting | no | yes | off | right |
| off in the app | a 1:1 plan | the job, once | a new message | no | yes | off | right |
| off in the app | a 1:1 plan | the job, once | on again | no | yes | on | right |
| off in the app | a 1:1 plan | the job, once | a second no in another way | no | yes | off | right |
| off in the app | a 1:1 plan | the job, once | the account deleted meanwhile | no | yes | signed out | right |
| off in the app | a 1:1 plan | the job, for hours | a message was waiting | no | yes | off | right |
| off in the app | a 1:1 plan | the job, for hours | a new message | no | yes | off | right |
| off in the app | a 1:1 plan | the job, for hours | on again | no | yes | on | right |
| off in the app | a 1:1 plan | the job, for hours | a second no in another way | no | yes | off | right |
| off in the app | a 1:1 plan | the job, for hours | the account deleted meanwhile | no | yes | signed out | right |
| off in the app | a 1:1 plan | the worker stopped | a message was waiting | no | yes | off | right |
| off in the app | a 1:1 plan | the worker stopped | a new message | no | yes | off | right |
| off in the app | a 1:1 plan | the worker stopped | on again | no | yes | on | right |
| off in the app | a 1:1 plan | the worker stopped | a second no in another way | no | yes | off | right |
| off in the app | a 1:1 plan | the worker stopped | the account deleted meanwhile | no | yes | signed out | right |
| off in the app | a 1:1 plan | the setting can not be read | a message was waiting | no | yes | off | right |
| off in the app | a 1:1 plan | the setting can not be read | a new message | no | yes | off | right |
| off in the app | a 1:1 plan | the setting can not be read | on again | no | yes | on | right |
| off in the app | a 1:1 plan | the setting can not be read | a second no in another way | no | yes | off | right |
| off in the app | a 1:1 plan | the setting can not be read | the account deleted meanwhile | no | yes | signed out | right |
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
| STOP on WhatsApp | the app | the job, once | a message was waiting | no | yes | off | right |
| STOP on WhatsApp | the app | the job, once | a new message | no | yes | off | right |
| STOP on WhatsApp | the app | the job, once | on again | no | yes | off | right |
| STOP on WhatsApp | the app | the job, once | a second no in another way | no | yes | off | right |
| STOP on WhatsApp | the app | the job, once | the account deleted meanwhile | no | yes | signed out | right |
| STOP on WhatsApp | the app | the job, for hours | a message was waiting | no | yes | off | right |
| STOP on WhatsApp | the app | the job, for hours | a new message | no | yes | off | right |
| STOP on WhatsApp | the app | the job, for hours | on again | no | yes | off | right |
| STOP on WhatsApp | the app | the job, for hours | a second no in another way | no | yes | off | right |
| STOP on WhatsApp | the app | the job, for hours | the account deleted meanwhile | no | yes | signed out | right |
| STOP on WhatsApp | the app | the worker stopped | a message was waiting | no | yes | off | right |
| STOP on WhatsApp | the app | the worker stopped | a new message | no | yes | off | right |
| STOP on WhatsApp | the app | the worker stopped | on again | no | yes | off | right |
| STOP on WhatsApp | the app | the worker stopped | a second no in another way | no | yes | off | right |
| STOP on WhatsApp | the app | the worker stopped | the account deleted meanwhile | no | yes | signed out | right |
| STOP on WhatsApp | the app | the setting can not be read | a message was waiting | no | yes | off | right |
| STOP on WhatsApp | the app | the setting can not be read | a new message | no | yes | off | right |
| STOP on WhatsApp | the app | the setting can not be read | on again | no | yes | off | right |
| STOP on WhatsApp | the app | the setting can not be read | a second no in another way | no | yes | off | right |
| STOP on WhatsApp | the app | the setting can not be read | the account deleted meanwhile | no | yes | signed out | right |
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
| STOP on WhatsApp | a 1:1 plan | the job, once | a message was waiting | no | yes | off | right |
| STOP on WhatsApp | a 1:1 plan | the job, once | a new message | no | yes | off | right |
| STOP on WhatsApp | a 1:1 plan | the job, once | on again | no | yes | off | right |
| STOP on WhatsApp | a 1:1 plan | the job, once | a second no in another way | no | yes | off | right |
| STOP on WhatsApp | a 1:1 plan | the job, once | the account deleted meanwhile | no | yes | signed out | right |
| STOP on WhatsApp | a 1:1 plan | the job, for hours | a message was waiting | no | yes | off | right |
| STOP on WhatsApp | a 1:1 plan | the job, for hours | a new message | no | yes | off | right |
| STOP on WhatsApp | a 1:1 plan | the job, for hours | on again | no | yes | off | right |
| STOP on WhatsApp | a 1:1 plan | the job, for hours | a second no in another way | no | yes | off | right |
| STOP on WhatsApp | a 1:1 plan | the job, for hours | the account deleted meanwhile | no | yes | signed out | right |
| STOP on WhatsApp | a 1:1 plan | the worker stopped | a message was waiting | no | yes | off | right |
| STOP on WhatsApp | a 1:1 plan | the worker stopped | a new message | no | yes | off | right |
| STOP on WhatsApp | a 1:1 plan | the worker stopped | on again | no | yes | off | right |
| STOP on WhatsApp | a 1:1 plan | the worker stopped | a second no in another way | no | yes | off | right |
| STOP on WhatsApp | a 1:1 plan | the worker stopped | the account deleted meanwhile | no | yes | signed out | right |
| STOP on WhatsApp | a 1:1 plan | the setting can not be read | a message was waiting | no | yes | off | right |
| STOP on WhatsApp | a 1:1 plan | the setting can not be read | a new message | no | yes | off | right |
| STOP on WhatsApp | a 1:1 plan | the setting can not be read | on again | no | yes | off | right |
| STOP on WhatsApp | a 1:1 plan | the setting can not be read | a second no in another way | no | yes | off | right |
| STOP on WhatsApp | a 1:1 plan | the setting can not be read | the account deleted meanwhile | no | yes | signed out | right |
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
| account to be deleted | the app | the job, once | a message was waiting | no | yes | signed out | right |
| account to be deleted | the app | the job, once | a new message | no | yes | signed out | right |
| account to be deleted | the app | the job, once | on again | no | yes | off | right |
| account to be deleted | the app | the job, once | a second no in another way | no | yes | signed out | right |
| account to be deleted | the app | the job, once | the account deleted meanwhile | no | yes | signed out | right |
| account to be deleted | the app | the job, for hours | a message was waiting | no | yes | signed out | right |
| account to be deleted | the app | the job, for hours | a new message | no | yes | signed out | right |
| account to be deleted | the app | the job, for hours | on again | no | yes | off | right |
| account to be deleted | the app | the job, for hours | a second no in another way | no | yes | signed out | right |
| account to be deleted | the app | the job, for hours | the account deleted meanwhile | no | yes | signed out | right |
| account to be deleted | the app | the worker stopped | a message was waiting | no | yes | signed out | right |
| account to be deleted | the app | the worker stopped | a new message | no | yes | signed out | right |
| account to be deleted | the app | the worker stopped | on again | no | yes | off | right |
| account to be deleted | the app | the worker stopped | a second no in another way | no | yes | signed out | right |
| account to be deleted | the app | the worker stopped | the account deleted meanwhile | no | yes | signed out | right |
| account to be deleted | the app | the setting can not be read | a message was waiting | no | yes | signed out | right |
| account to be deleted | the app | the setting can not be read | a new message | no | yes | signed out | right |
| account to be deleted | the app | the setting can not be read | on again | no | yes | off | right |
| account to be deleted | the app | the setting can not be read | a second no in another way | no | yes | signed out | right |
| account to be deleted | the app | the setting can not be read | the account deleted meanwhile | no | yes | signed out | right |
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
| account to be deleted | a 1:1 plan | the job, once | a message was waiting | no | yes | signed out | right |
| account to be deleted | a 1:1 plan | the job, once | a new message | no | yes | signed out | right |
| account to be deleted | a 1:1 plan | the job, once | on again | no | yes | off | right |
| account to be deleted | a 1:1 plan | the job, once | a second no in another way | no | yes | signed out | right |
| account to be deleted | a 1:1 plan | the job, once | the account deleted meanwhile | no | yes | signed out | right |
| account to be deleted | a 1:1 plan | the job, for hours | a message was waiting | no | yes | signed out | right |
| account to be deleted | a 1:1 plan | the job, for hours | a new message | no | yes | signed out | right |
| account to be deleted | a 1:1 plan | the job, for hours | on again | no | yes | off | right |
| account to be deleted | a 1:1 plan | the job, for hours | a second no in another way | no | yes | signed out | right |
| account to be deleted | a 1:1 plan | the job, for hours | the account deleted meanwhile | no | yes | signed out | right |
| account to be deleted | a 1:1 plan | the worker stopped | a message was waiting | no | yes | signed out | right |
| account to be deleted | a 1:1 plan | the worker stopped | a new message | no | yes | signed out | right |
| account to be deleted | a 1:1 plan | the worker stopped | on again | no | yes | off | right |
| account to be deleted | a 1:1 plan | the worker stopped | a second no in another way | no | yes | signed out | right |
| account to be deleted | a 1:1 plan | the worker stopped | the account deleted meanwhile | no | yes | signed out | right |
| account to be deleted | a 1:1 plan | the setting can not be read | a message was waiting | no | yes | signed out | right |
| account to be deleted | a 1:1 plan | the setting can not be read | a new message | no | yes | signed out | right |
| account to be deleted | a 1:1 plan | the setting can not be read | on again | no | yes | off | right |
| account to be deleted | a 1:1 plan | the setting can not be read | a second no in another way | no | yes | signed out | right |
| account to be deleted | a 1:1 plan | the setting can not be read | the account deleted meanwhile | no | yes | signed out | right |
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
| account gone | the app | the job, once | a message was waiting | no | yes | signed out | right |
| account gone | the app | the job, once | a new message | no | yes | signed out | right |
| account gone | the app | the job, once | on again | no | yes | off | right |
| account gone | the app | the job, once | a second no in another way | no | yes | signed out | right |
| account gone | the app | the job, for hours | a message was waiting | no | yes | signed out | right |
| account gone | the app | the job, for hours | a new message | no | yes | signed out | right |
| account gone | the app | the job, for hours | on again | no | yes | off | right |
| account gone | the app | the job, for hours | a second no in another way | no | yes | signed out | right |
| account gone | the app | the worker stopped | a message was waiting | no | yes | signed out | right |
| account gone | the app | the worker stopped | a new message | no | yes | signed out | right |
| account gone | the app | the worker stopped | on again | no | yes | off | right |
| account gone | the app | the worker stopped | a second no in another way | no | yes | signed out | right |
| account gone | the app | the setting can not be read | a message was waiting | no | yes | signed out | right |
| account gone | the app | the setting can not be read | a new message | no | yes | signed out | right |
| account gone | the app | the setting can not be read | on again | no | yes | off | right |
| account gone | the app | the setting can not be read | a second no in another way | no | yes | signed out | right |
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
| account gone | a 1:1 plan | the job, once | a message was waiting | no | yes | signed out | right |
| account gone | a 1:1 plan | the job, once | a new message | no | yes | signed out | right |
| account gone | a 1:1 plan | the job, once | on again | no | yes | off | right |
| account gone | a 1:1 plan | the job, once | a second no in another way | no | yes | signed out | right |
| account gone | a 1:1 plan | the job, for hours | a message was waiting | no | yes | signed out | right |
| account gone | a 1:1 plan | the job, for hours | a new message | no | yes | signed out | right |
| account gone | a 1:1 plan | the job, for hours | on again | no | yes | off | right |
| account gone | a 1:1 plan | the job, for hours | a second no in another way | no | yes | signed out | right |
| account gone | a 1:1 plan | the worker stopped | a message was waiting | no | yes | signed out | right |
| account gone | a 1:1 plan | the worker stopped | a new message | no | yes | signed out | right |
| account gone | a 1:1 plan | the worker stopped | on again | no | yes | off | right |
| account gone | a 1:1 plan | the worker stopped | a second no in another way | no | yes | signed out | right |
| account gone | a 1:1 plan | the setting can not be read | a message was waiting | no | yes | signed out | right |
| account gone | a 1:1 plan | the setting can not be read | a new message | no | yes | signed out | right |
| account gone | a 1:1 plan | the setting can not be read | on again | no | yes | off | right |
| account gone | a 1:1 plan | the setting can not be read | a second no in another way | no | yes | signed out | right |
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
| a venue's off on its page | its page | the job, once | a message was waiting | no | yes | off | right |
| a venue's off on its page | its page | the job, once | a new message | no | yes | off | right |
| a venue's off on its page | its page | the job, once | a second no in another way | no | yes | off | right |
| a venue's off on its page | its page | the job, for hours | a message was waiting | no | yes | off | right |
| a venue's off on its page | its page | the job, for hours | a new message | no | yes | off | right |
| a venue's off on its page | its page | the job, for hours | a second no in another way | no | yes | off | right |
| a venue's off on its page | its page | the worker stopped | a message was waiting | no | yes | off | right |
| a venue's off on its page | its page | the worker stopped | a new message | no | yes | off | right |
| a venue's off on its page | its page | the worker stopped | a second no in another way | no | yes | off | right |
| a venue's off on its page | its page | the setting can not be read | a message was waiting | no | yes | off | right |
| a venue's off on its page | its page | the setting can not be read | a new message | no | yes | off | right |
| a venue's off on its page | its page | the setting can not be read | a second no in another way | no | yes | off | right |
| a venue's STOP on WhatsApp | its page | nothing | a message was waiting | no | yes | off | right |
| a venue's STOP on WhatsApp | its page | nothing | a new message | no | yes | off | right |
| a venue's STOP on WhatsApp | its page | nothing | a second no in another way | no | yes | off | right |
| a venue's STOP on WhatsApp | its page | the job, once | a message was waiting | no | yes | off | right |
| a venue's STOP on WhatsApp | its page | the job, once | a new message | no | yes | off | right |
| a venue's STOP on WhatsApp | its page | the job, once | a second no in another way | no | yes | off | right |
| a venue's STOP on WhatsApp | its page | the job, for hours | a message was waiting | no | yes | off | right |
| a venue's STOP on WhatsApp | its page | the job, for hours | a new message | no | yes | off | right |
| a venue's STOP on WhatsApp | its page | the job, for hours | a second no in another way | no | yes | off | right |
| a venue's STOP on WhatsApp | its page | the worker stopped | a message was waiting | no | yes | off | right |
| a venue's STOP on WhatsApp | its page | the worker stopped | a new message | no | yes | off | right |
| a venue's STOP on WhatsApp | its page | the worker stopped | a second no in another way | no | yes | off | right |
| a venue's STOP on WhatsApp | its page | the setting can not be read | a message was waiting | no | yes | off | right |
| a venue's STOP on WhatsApp | its page | the setting can not be read | a new message | no | yes | off | right |
| a venue's STOP on WhatsApp | its page | the setting can not be read | a second no in another way | no | yes | off | right |
