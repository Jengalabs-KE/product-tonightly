# pxwaminor-fix1: WhatsApp join fixes, repair of check round 1

Status: finished
Run as: the model the brief names, effort medium.
Base: the pxwaminor fix branch at a91b315b7, on origin/main at 27ffd33b4 (looked up again at the end: not moved).
WhatsApp stays off: no switch, no real message, no key, no database step. Made-up data only.

## What changed

1. Finding 1. Somebody invited who has not answered, or waiting in line, who sends JOIN or taps "I'm in"
   is now put through the app's own "I'm in". With a seat free they are counted as in and read "you're in"
   (with place and time on a decided plan). On a full plan they read their number in line, with no place
   or time, and the plan stays full. (`apps/api/src/modules/whatsapp/adapters.ts`)
2. Finding 2. The look at the plan is made only for a decided plan. If it fails for any reason the person
   still reads at once that they are in, how to stop, and to open the app for the place and time.
3. Finding 3. "join" and plansy, sunday, events, tables, member, myself, always, baadae or nakuru is no
   longer read as a code. In capitals each is still read as a code. (`flows/scope-guard.ts`)
4. Finding 4. JOIN after "can't make it" reads "Welcome back. You're in the ... plan again.", and the
   booking agent is told they are back. (`adapters.ts`, `flows/user.ts`, `clients/huddle.ts`)
5. Finding 5. JOIN on a decided plan whose time is over reads that it has ended. (`flows/user.ts`)
6. Finding 6 was small enough: JOIN on an open plan with no time, and the invite, now say "no time set
   yet" and name no made-up time. The invite's template always needs a value there, so the words stand in
   for the time. (`flows/format.ts`, one line)
7. Finding 7. Tests for the four rules: hidden plan, called-off event, no time, no vote on an ended plan.
8. Finding 8. Somebody a plan does not take, while the plan goes on, reads "This plan isn't taking new
   people. Ask the organiser." A plan that is over still reads "has ended". (`templates/copy.ts`)

One older test changed: "a closed plan refuses joins" used a decided plan and expected "has ended". It now
expects the new words, checks that nobody was added, and checks "has ended" on a plan that did end.

## Tests run

All after the last change to the code. Nothing else was run: not the full repository suite, no CI.

```
services/whatsapp, all                    Test Files  30 passed (30)   Tests  910 passed (910)
apps/api WhatsApp, database, part 1 of 4  Test Files  3 passed (3)     Tests  38 passed (38)
apps/api WhatsApp, database, part 2 of 4  Test Files  3 passed (3)     Tests  22 passed (22)
apps/api WhatsApp, database, part 3 of 4  Test Files  3 passed (3)     Tests  31 passed (31)
apps/api WhatsApp, database, part 4 of 4  Test Files  3 passed (3)     Tests  30 passed (30)
apps/api WhatsApp, test-offline, with SQL Test Files  6 passed (6)     Tests  53 passed (53)
```

The four parts are 12 files and 121 tests (116 before, 5 new). Each had its own copy of a database built
from all 166 migrations. After that run one line was added to `join.test.ts` (the "Welcome back" words) and
that file was run again: `Test Files  1 passed (1)`, `Tests  5 passed (5)`.
Type checks and lint: `services/whatsapp` and `apps/api` WhatsApp folder clean.

Each repair taken out on its own, tests that went red:

| Taken out | Red |
| --- | --- |
| 1, invited or in line counted by JOIN and "I'm in" | 4 |
| 2, any failure counts as hidden | 1 |
| 2, look only for a decided plan | 1 |
| 3, the nine words | 9 |
| 4, the words / the event to the booking agent | 2 / 2 |
| 5, time over | 1 |
| 6, no made-up time | 1 |
| 7, hidden / called off / no time / ended | 1 / 2 / 1 / 3 |
| 8, new words | 1 |

## Done when

- WhatsApp service tests green on the join with main: done.
- API WhatsApp tests with a database green on the join with main: done.
- Type checks green: done.
- Count lines here: done.
- No test runs any more: done; the local database was stopped.

## Known limits

- Somebody waiting in line who sends JOIN on a decided plan whose time is over still reads their number in
  line, as before this work.
- If the first try stops after the answer was saved, the next try reads "already in" and the booking agent
  is not told of the change. Older than this work.

## Left

Nothing for this task. The rows the report wrote for docs/OPEN-ITEMS.md are not needed: all eight findings
are repaired here. Landing is for the orchestrator.
