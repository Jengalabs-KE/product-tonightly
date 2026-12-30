# pxrows6: the small rows of the checks of pxrows4 and pxrows5

Status: finished
Model and effort: as the brief set them; named in the session's closing message, not here (this repository is public).
Started from `origin/main` `1428aeb38` (it holds the pxrows5 landing). Not merged, no pull request.

## What changed

**1. A WhatsApp message picked up after the quiet hours began** (`apps/api/src/modules/whatsapp/jobs.ts`, `services/whatsapp/src/flows/notify.ts`, `gateway.ts`)

- When the worker picks a message up in the city's or the person's own quiet hours, it asks services/notify's own rules. If they would not send it now, the message goes back in the queue and the notifier decides again: wait, drop it, or another way. No try is used up.
- What may go at any hour still goes: a message about a plan that starts within 3 hours.
- A message that already went out, or may have (a crash before the save), is not put back. It could go a second time by push. The gateway sends nothing for it, as before.
- The worker looks at the row a second time once it has its turn, so a second worker cannot send what the first put back.
- Outside quiet hours nothing changed.
- Sign-in codes and a called-off plan never go through this worker today: codes go by SMS from the API, a call-off by push only. By today's rules a call-off waits for quiet hours to end. That is not changed.

**2. The finder** (`services/agents/src/finder/router.ts`)

- The mark "theirs alone" is now also set when the month refuses the reading of the question, and in the three places before the deep search: today's share used up, the last one taken by their other question, the month refuses it.
- A miss is not counted while the answer is theirs alone. The next whole answer counts it, once.
- The deep search stays off.

**3. The tests.** No app code changed for these.

| Test | Cause, shown by a forced delay | Mend |
| --- | --- | --- |
| Three of `feedPages` | The screen came back before the feed had noted how far it was read | Let the waiting effects run first. The cards are watched the whole time, so a list that drops and comes back is red |
| `feedPages`, "starts at the first page" | Read after a fixed pause (from the review; it was not red in my runs) | Wait until the older card is gone |
| Night: maps and rides (3) | Tapped before the venue's place was read | Wait for the Call button, which needs the same answer |
| Night: saved card (2) | A fixed 50 ms for the save | Wait until the card is saved |
| Night: Square up (3), answers a touch (3) | A tap before the button takes it, or the label read too early | `wired()` before the tap; wait for the label |
| `pf27fix`, second Next | Tapped while the button was busy | Wait until it is free |
| `me/screens` (2) | The button reads the same before the setting is known; one of two lines read early | Wait for the line; wait for both |
| `notify-outbox`, "never answers for" | Its person was not on WhatsApp | Somebody who joined on WhatsApp |

No expectation is weaker, no time limit changed, nothing is skipped.

## Shown red without it

Point 1, one break at a time (`notify-outbox`, 17 tests):

    no hold at all                          8 failed
    the person's own hours not looked at    1 failed
    already sent not looked at              1 failed
    the second look at the row taken out    1 failed
    both looks at the row taken out         2 failed (the "never answers for" test among them)
    any-hour messages held too              1 failed
    only "wait" put back                    2 failed
    a try used up                           1 failed

Point 2 (`finder.test.ts`, 38 tests): the old router 6 failed. One mark at a time: the reading 2, the deep share 1, the deep month 1, the last deep one 1, the count 6.

Point 3, all of React's planned work held back, drawing too (temporary files, not committed), the four files:

    before, 30 ms     Tests  13 failed | 192 passed (205)
    before, 120 ms    Tests  17 failed | 188 passed (205)
    after, 30 ms      Tests  196 passed (196)   and feedPages  9 passed (9)
    after, 120 ms     Tests  196 passed (196)   and feedPages  9 passed (9)
    feedPages also at 60 and 200 ms   Tests  9 passed (9), before its last change (the first page is now held)

Breaks in the app, all red: older pages dropped on coming back (3), the list emptied while it is read (3), another tab keeps the older pages (1), no line after a failed read (1), the card not saved (2), never "Copied" (1), the place not read (3).

## Tests run at the end

    WhatsApp set, fresh database      Test Files  12 passed (12)     Tests  142 passed (142)
    services/notify, unit             Test Files  18 passed (18)     Tests  292 passed (292)
    services/notify, fresh database   Test Files  10 passed (10)     Tests  132 passed (132)
    services/agents, whole            Test Files  61 passed (61)     Tests  2913 passed (2913)
    services/whatsapp, whole          Test Files  30 passed (30)     Tests  917 passed (917)
    whole phone app, once             Test Files  194 passed (194)   Tests  3085 passed | 2 skipped (3087)
    types: API, phone, agents, notify, services/whatsapp    exit 0
    lint: agents, notify, services/whatsapp whole; API's WhatsApp folder; phone's takes, night, me, onboarding    exit 0

The 2 skipped were skipped before too. The database was the project's local stack, built from all 169 steps. A pretend WhatsApp host only. No GitHub workflow.

Not run: web, console, the rest of the API tests, contracts, the database's own tests.

## Done when

- pxrows5 round 1, #1: closed. 22:50 and 23:05, own quiet hours, a restart, two workers, a crash after the send, no longer fits, any hour: each has a test.
- pxrows4 round 1, #1, #2, #3: closed, each red without it.
- pxrows4 round 1, #6; pxrows5, fixed pause; pxrows5 round 1, #4: closed, cause shown (one from the review only, see the table).
- The seven rows are out of `docs/OPEN-ITEMS.md`. No new row.
- Counts are here, pushed, no test runs any more: yes.

## Known limits

- The breaks were not tried for every mended tap in the night and onboarding tests. Their expectations did not change.
- The Plan-wide WhatsApp commands ("It's on", reminders to all) do not look at the hour. No app code queues them today.
- `services/whatsapp`: its `build` script fails on this machine, on files this work did not touch (`evals` outside the source folder). Types and tests are green.
- `STATUS.md` is not changed: it was not in this work's own files.

## What is left

- Landing, with a line in `STATUS.md`.
