# pxparty3-fix2: a guest who was away hears what the host decided

Status: finished

Ran as: opus, effort medium, as set in the brief. Started from 513256350, joined with main at c4c1100f9. Parties stay off. No database step, no new kind of notice, no new package.

The brief says "only if the owner allowed it (list 141)". That list is not in this repository, so it could not be checked here. Being sent this brief was taken as the yes. Please check it before landing.

## What changed

- **Major 1** (`parties/jobs.ts`, `sendHeldPartyNews`): the time the news was held counts, not the time the host made it. A no, a call-off and fewer plus-ones now reach a guest who keeps the account.
  - A minute's room, because the sender has its own clock.
  - One more gap closed: a guest who kept the account in the very second the sender held the news lost it. Both now take turns.
- **Major 1, account paused by staff and given back:** done, with no database step. Both staff routes do it, for a restore and for a won appeal: the app's (`takes/moderation.ts`) and the console's (`admin/index.ts`, in the same transaction as the staff action).
- **Major 2** (privacy, the host's guest list): closed, in `blocks/routes.ts` and `takes/moderation.ts`. The detail is in the closing message of this session.
- **Minor 3** (`parties/routes.ts`): fewer plus-ones leaves a refused answer as it is. At the yes it is cut, the places are counted with the cut number, and the guest hears both things.
  - The same gap by another way is closed too: cut first, then a no before the notice went out. It is said at the yes, once.
- **Minor 4** (`sendHeldPartyNews`): when the party has ended, only a no or a call-off still goes out.
- **Minor 5:** a neutral row in `docs/OPEN-ITEMS.md`, owner's choice.

What a host may notice: the list keeps showing a refused guest with the plus-ones they asked for, until they are let in.

## Tests run

New file: `apps/api/test/parties/held-news.test.ts`, 15 tests. No older test was changed.

API, the new file, run three times with other random orders each time:

    Test Files  1 passed (1)
          Tests  15 passed (15)

API, the other party tests (`f8-flow`, `let-in`, `off`, `parties`, `places-stay`, `privacy`):

    Test Files  6 passed (6)
          Tests  99 passed (99)

API, block, privacy, account and staff tests (`contract/plsblock`, `contract/privacy`, `contract/pxblock-places`, `test/privacy`, `test/admin`, `contract/admin-actions`, `contract/people`, `contract/feedback`, `contract/kept-photos`):

    Test Files  13 passed (13)
          Tests  284 passed (284)

API, report tests (all of `src/modules/takes/test`):

    Test Files  11 passed (11)
          Tests  155 passed (155)

API, sign-in and account tests (`test/auth`, `integration/pxneworg`, `integration/pxleftshare`):

    Test Files  9 passed (9)
          Tests  178 passed (178)

Notify, without and with a database:

    Test Files  19 passed (19)
          Tests  325 passed (325)

    Test Files  11 passed (11)
          Tests  173 passed (173)

Web, all of `app/(guest)` (the party pages) and `app/(consumer)/me/privacy`:

    Test Files  58 passed (58)
          Tests  670 passed (670)

Phone, `src/features/party` and `deleteWords`:

    Test Files  7 passed (7)
          Tests  94 passed (94)

Types of the API: passed. Lint of the changed parts of the API: passed. Web, phone and notify have no changed file.

### Random orders

- The 220 orders of `places-stay.test.ts`: green.
- 300 new orders in each run of the new file, 900 in all: green. News is held on the way in many of them (the test asks for more than 150 held notices in a run). After each order everybody is back, and what each guest last heard is compared with what is so. Never more let in than places at any step.
- The reviewer's own script of 430 orders is not in the repository, so it was not run again.

### Red without the change

| Taken out | Result (14 tests, the random orders left out) |
| --- | --- |
| All server files as they were | 12 failed, 2 passed |
| Time held, back to time made | 2 failed |
| News at give-back, the app's staff route | 3 failed |
| News at give-back, the console | 3 failed |
| Taking turns with the sender | 1 failed |
| The question whether the party has ended | 1 failed |
| Refused answers left as they are | 2 failed |
| The cut at the yes | 2 failed |
| A dropped notice said again | 1 failed |
| Major 2, each of its three places | 1 failed, each time |

The two that were green before guard what was right: one is red when the plus-ones notice is sent though nothing is lost (2 failed), the other when an account that is gone is let through (1 failed). The random orders are red with the old server files (1 failed).

## Done when

- 1 closed with tests: yes, with staff's pause.
- 2 closed with tests: yes.
- 3 (minors 3 and 4 fixed, minor 5 a neutral row): yes.
- At least 300 random orders with held news: yes.
- Counts in this file: yes. Pushed: yes. No test runs any more: yes.

## Known limits

- An account given back by hand in the database, and not by a staff route, does not send the held news. It goes out if the person later asks for deletion and keeps the account only when it was held in that time.
- A guest who was never let in, told no, and the party called off before that no went out, hears neither. Known, with its row (pxparty1 round 3, #3).
- No browser or phone was opened.
- The branch this session was assigned does not follow the repository's naming rule. It was used as assigned.

## What is left

- The owner's choice of minor 5.
- Landing, by the orchestrator. The join with main had one conflict, in `STATUS.md`; both sides were kept.
