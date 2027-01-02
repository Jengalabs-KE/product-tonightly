# pxwaoff2: "WhatsApp off" always reaches the messages, check round 1

Reviewed commit: `3251e3940`, against `origin/main` `08a821019`. It sits straight on it, so there is no clash.
Blockers: 0
Majors: 5 (all five are on `main` too; none is made worse here)
Minors: 2
Tests: pass
Verdict: may it land: **no, not yet**. Repair major 1 first: it is a few lines in this work's own files, and the repair was tried. Majors 2 to 5 may land as rows.

The checker did not write the code. Made-up people and numbers only, the pretend WhatsApp host, and a local throw-away database built from all 169 migrations. WhatsApp stayed off.

**In short:** the main promise holds. In every case tried where the person keeps their account, nothing was sent after a no in the app, and the no arrived in the end. This is much better than `main`. What is left is the no given in another way: by deleting the account, or by STOP. One case of it breaks this work's own rule, "a no holds from the moment it is saved".

Nobody is touched today: WhatsApp is off. Majors 1, 2 and 5 need the 1:1 plan flow, which is off as well, except for a short moment in major 1. Major 3 counts as soon as WhatsApp is on.

## 1. A no, step by step

"Late" means the job for it could not be carried out: once, and until all its tries were used.

| The no | Message sent after it? | Does it arrive? | Does the app say a false "off"? |
| --- | --- | --- | --- |
| In the app, joined by the app | No, also when late | Yes, tried until it works | No |
| In the app, joined by a plan's link | No, also when late | Yes | No |
| In the app, joined by a 1:1 plan | No, also when late | Yes | No, after the no. Before any answer: yes, major 5 |
| In the app, then the account is to be deleted while the no still waits | **Yes, major 1** | 1:1 plan: **no, it is lost**. Others: yes | Not shown, they are signed out |
| Deleting the account, 1:1 plan | **Yes, major 2** | **No** | Not shown |
| Deleting the account, joined by the app or a link | Not by the normal way: the notifier leaves such accounts out. One late case in major 4 | Yes, unless major 4 | Not shown |
| STOP on WhatsApp | **Yes while its job is late, major 3** | **Not after 8 failed tries** | No: it says "on", which is true |

What fails, and what then happens to a no in the app:

| Fails | Result |
| --- | --- |
| The database, when the setting is read | Nothing is sent. The message can go later. |
| The database, when a try is written down | The job is freed after 10 minutes and tried again (by reading, and a test for the freeing). |
| The host, for a while | Asked again before each new try. A no in between stops the next try. |
| The worker, also on a late try | The job goes back in the queue, never ended. |
| Hours of failing | The wait grows to one hour at most. One alarm. The health check counts it. |

## 2. On, off, and two at once

| Case | Result |
| --- | --- |
| On after off | Messages come again. A late off job does not take the newer yes back. Also for a plan's link and a 1:1 plan. |
| Off twice | One result, one alarm. |
| Both at the same moment on two devices, 12 rounds, with a message and the worker running | The last saved answer decided each time: app, sender and gateway agreed in all 12. The same probe fails on `main`. |
| Two workers | The second sends nothing and carries the off out. |
| A message on its way | The one already handed over can not be called back. No second try. |
| The quiet hours | A held message is not sent after a no, also when handed over again. |

## 3. The clean-up

- It deletes nothing without its switch. A list made no job and changed no row.
- It counts people from 1:1 plans when it has the gateway's key, and says so when it has not.
- It does not count everybody: see minor 1.

## 4. Switches and tests

- `WA_ENABLED` and `WA_PEOPLE_FLOW` are untouched, and off in staging and production. No migration, no settings file changed.
- New tests on the old source: red, with the same counts as the builder gave.
- Older tests: none taken out, none weaker. Read line by line.

## Majors

**1. A no in the app stops counting when the person then asks to delete the account.**
`apps/api/src/modules/whatsapp/person.ts:34`, `apps/api/src/modules/whatsapp/jobs.ts:170`.
- When: the no is saved, its job still waits, and the account is marked for deletion. The sender leaves out accounts marked for deletion, so it no longer sees the no. For a person from a 1:1 plan the job then finds no number, ends as "done", and the no is lost with no alarm.
- Smallest fix: do not leave those accounts out in `accountsBehind`, and read the account's own number in `refsOf` also when it is marked for deletion. No database step.
- Tried: yes. Nothing was sent, and the no arrived. 137 WhatsApp tests pass with it. Add a test for each of the two parts.
- `main` too: yes. But the row this work takes out ("does not reach people who came in only by a 1:1 plan") is not fully closed until this is in.

**2. Deleting the account does not reach a person who came in only by a 1:1 plan.**
`apps/api/src/modules/whatsapp/person.ts:27`; `apps/api/src/worker/handlers.ts` (`system.retention_sweep`); `private.delete_account`.
- When: in the 7 waiting days, and also after the account is gone. No job is made for the gateway, because nothing links the number to the account. The gateway keeps the number and its yes, and the plan's messages go on.
- Smallest fix: (a) count "to be deleted" as a no in `noOf`; (b) before the accounts go, queue `forget_hash` for each account's own number, as the gateway hashes it.
- Tried: (a) yes, together with major 1: nothing is sent in the waiting days. (b) no.
- `main` too: yes. Needed before `WA_PEOPLE_FLOW=1`.

**3. STOP on WhatsApp can come late, or be lost.**
`apps/api/src/modules/whatsapp/webhook.ts:75`; `apps/api/src/worker/handlers.ts` (`isOff`).
- When: the message is taken in, and its job fails. Other messages still go to that person while it waits. After 8 tries, about 21 minutes, it is dropped, and they go on for good. The app still says "on".
- Smallest fix: never drop a message that asks to stop, with the same waits and alarm as `retryOff`; and let the sender see a STOP that is taken in but not handled yet.
- Tried: no.
- `main` too: yes. The builder names the first half under "Left", but there is no row for it. Needed before WhatsApp is on.

**4. The job that makes the gateway forget a deleted account is dropped after 6 tries.**
`apps/api/src/modules/whatsapp/jobs.ts:484` and `:491`; `supabase/migrations/20261202140000_b22_01_whatsapp.sql:296` and `:308` (the number of tries).
- When: the job fails before it reaches the gateway, each time, while the same worker stays up. That worker still has the number in memory and can write to the person. After a restart, or any failed unit of work, the number is gone and nothing is sent.
- Smallest fix: add `forget` and `forget_hash` to the commands that are never dropped. No database step. The alarm must then work without a user id.
- Tried: the fault yes, the fix no.
- `main` too: yes. Needed before WhatsApp is on.

**5. Settings can show "off" while messages go.**
`apps/web/app/(consumer)/me/privacy/_parts/PrivacyScreen.tsx:154`; `apps/mobile/src/features/settings/Privacy.tsx:138`.
- When: someone said yes in a 1:1 chat before they had an account, and has not answered in the app. `GET /me/whatsapp` now rightly says "on", but neither page uses it. Both read the list of consents, which is empty, and show WhatsApp as off. On the web they must turn it on and then off to stop. The phone offers no way to turn it on, so there only STOP helps.
- Smallest fix: both pages take the WhatsApp line from `GET /me/whatsapp`, or the list of consents says what the gateway holds.
- Tried: the two answers and the message sent, yes. The two pages by reading only. The fix no.
- `main` too: yes. The builder names it as known limit 2, with no row. Needed before `WA_PEOPLE_FLOW=1`.

## Minors

**1. The clean-up does not count a no when the account is to be deleted and came in only by a 1:1 plan.** `apps/api/src/modules/consents/cleanup.ts:97`. Same cause as major 1, and the same repair of how the number is read. Tried: the fault yes, this repair no. `main` too: yes, it counted none of them.

**2. An account whose number changed, from a 1:1 plan on the old number:** off does not reach the old number, and the app says off. The builder's known limit 3. No page or route changes an account's number today, so nobody can get there. Settle it with the first one that does. Tried: the fault yes. `main` too: yes.

## Tests

Tests: pass

```
WhatsApp set, first half                       Test Files  5 passed (5)     Tests  77 passed (77)
WhatsApp set, second half                      Test Files  8 passed (8)     Tests  86 passed (86)
Worker, consents, clean-up, account deletion   Test Files  6 passed (6)     Tests  84 passed (84)
services/whatsapp, whole                       Test Files  30 passed (30)   Tests  922 passed (922)
1:1 plan flow, with its SQL on a database      Test Files  6 passed (6)     Tests  53 passed (53)
```

Types and lint: `api` types clean, lint clean in the folders changed; `services/whatsapp` types and lint clean.

New tests on the old source (red, as they should be):

```
off-holds.test.ts         Test Files  1 failed (1)   Tests  19 failed | 2 passed (21)
sender.test.ts            Test Files  1 failed (1)   Tests  4 failed | 15 passed (19)
consent-cleanup.test.ts   Test Files  1 failed (1)   Tests  2 failed | 5 passed (7)
```

With the tried repair of majors 1 and 2(a), in a scratch copy:

```
Test Files  4 passed (4)     Tests  64 passed (64)
Test Files  6 passed (6)     Tests  73 passed (73)
```

The checker's own 13 probes ran in scratch copies, on this work, on the old source and on the repair. They are not in the repository.

Not checked:
- A real phone, a real WhatsApp number, the real host.
- A real outage of hours: tries were brought forward instead of waited for.
- `services/notify`'s own tests: nothing of it changed. The builder ran them.
- The rest of the api tests, web and phone. The web and phone Settings pages were read, not opened.
- Venue messages, which have their own yes.

## Ready rows for docs/OPEN-ITEMS.md

If major 1 is repaired before landing, leave the first row out.

| Where from | File | What | Weight |
| --- | --- | --- | --- |
| pxwaoff2 round 1, #1 | `.review/pxwaoff2-r1.md`; apps/api/src/modules/whatsapp/person.ts (`accountsBehind`), jobs.ts (`refsOf`) | A "WhatsApp off" that still waits stops counting when the account is then marked for deletion; for someone from a 1:1 plan it is lost. Fix, tried: do not leave those accounts out. Fix before `WA_PEOPLE_FLOW=1`. | major |
| pxwaoff2 round 1, #2 | `.review/pxwaoff2-r1.md`; apps/api/src/worker/handlers.ts (`system.retention_sweep`), person.ts (`noOf`) | Deleting the account does not reach someone who came in only by a 1:1 plan on WhatsApp: the gateway keeps the number and the plan's messages go on. Fix: count "to be deleted" as a no (tried), and make the gateway forget the account's own number before the account goes (not tried). Fix before `WA_PEOPLE_FLOW=1`. | major |
| pxwaoff2 round 1, #3 | `.review/pxwaoff2-r1.md`; apps/api/src/modules/whatsapp/webhook.ts, apps/api/src/worker/worker.ts | A STOP sent on WhatsApp is dropped when its job fails 8 times (about 21 minutes), and messages go while it waits. Fix, not tried: never drop it, one alarm, and let the sender see a STOP that waits. Fix before WhatsApp is on. | major |
| pxwaoff2 round 1, #4 | `.review/pxwaoff2-r1.md`; apps/api/src/modules/whatsapp/jobs.ts (`forget`, `forget_hash`) | The job that makes the gateway forget a deleted account is dropped after 6 tries; the running worker can still write to the person until it restarts. Fix, not tried: never drop it, as for "off". Fix before WhatsApp is on. | major |
| pxwaoff2 round 1, #5 | `.review/pxwaoff2-r1.md`; apps/web/app/(consumer)/me/privacy/_parts/PrivacyScreen.tsx, apps/mobile/src/features/settings/Privacy.tsx | Settings, web and phone, shows WhatsApp as off for someone who said yes in a 1:1 chat before they had an account, while messages go. `GET /me/whatsapp` is right; the pages do not read it. Fix before `WA_PEOPLE_FLOW=1`. | major |
| pxwaoff2 round 1, minor 1 | `.review/pxwaoff2-r1.md`; apps/api/src/modules/consents/cleanup.ts (`ownNumbers`) | The clean-up does not count a no from a 1:1 plan when the account is to be deleted. Same repair as #1. | minor |
| pxwaoff2 round 1, minor 2 | `.review/pxwaoff2-r1.md`; apps/api/src/modules/whatsapp/jobs.ts (`refsOf`) | Off does not reach an old number from a 1:1 plan after the account's number changed. Nothing changes a number today; settle it with the first page that does. | minor |
