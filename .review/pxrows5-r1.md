# pxrows5, review round 1: tests red at some hours or on a busy machine

Reviewed commit: `1d8fb4f01`, the difference from `41bb42746`, joined with `origin/main` `759958350` (looked up again at the end: main has not moved).
Blockers: 0
Majors: 0
Minors: 4 (2 that main has too, 1 a leftover in a test this work touched, 1 paper)
Tests: pass
Verdict: may it land: **yes**

I did not write this work. Report only: nothing was fixed. "Tried" means a throwaway test or a trial change with made-up people; none is committed. The repository is public, so triggers are in general words.

The named causes are true. No app fault was called a test fault. No test got weaker. No app code changed.

**Joining main.** Main holds only papers that this branch does not have, so the joined code is the same as the reviewed code. Three papers clash: `STATUS.md`, `docs/OPEN-ITEMS.md` and `.handover/pxrows4.md`. Take main's side for the first and the third. In `docs/OPEN-ITEMS.md` keep the rows of both sides, with finding 3.

## Findings

1. **[minor, before WhatsApp is on] A message handed over just before 23:00 can go out just after it.** `apps/api/src/modules/whatsapp/jobs.ts:384`. Main too.
   - Trigger, in general words: "It's on" is handed to the WhatsApp worker shortly before the quiet hours, and that worker is down or behind until they have begun.
   - What happens: the worker sends it without looking at the hour again. It can be up to 30 minutes late, then the row is given up. Tried: handed over at 22:50, worker back at 23:05, sent at 23:05. Once, not twice.
   - This is not why the tests were red, and the tests do not hide it: they never covered it. WhatsApp is off, so nobody can get it today.
   - Smallest fix, not tried: when the worker picks the row up in the person's quiet hours, put it back in the queue, so the notifier decides again.

2. **[minor, test] A fourth feed test is still red with a 120 ms delay, and no row says so.** `apps/mobile/src/features/takes/__tests__/feedPages.test.tsx`, "starts at the first page after another tab". Main too.
   - This work added a wait before its first tap. That is not what fails at 120 ms: the test reads the list after a fixed pause of 100 ms, while the older card is still drawn.
   - It is green at 30 and 60 ms, and without a delay.
   - Smallest fix, tried: `await waitFor(() => expect(card(2)).toBeNull())` in the last line. Green at 120 ms, and still red when the app keeps the older pages. A `wired()` before the second tap does not help (tried).

3. **[minor, paper] The rows overlap, and `STATUS.md` says nothing of this work.** `docs/OPEN-ITEMS.md`, `STATUS.md`.
   - "pxrows5, phone tests, first tap" names the same two `me/screens` tests as "pxrows4 round 1, #6" on main. One row is enough.
   - The hand-over's first known limit no longer holds: with the clock moved in another way, all 130 are green at the three hours, the two deadlock tests too (below).

4. **[minor, test] One older test does not guard what its last lines say.** `apps/api/src/modules/whatsapp/test/notify-outbox.test.ts`, "a row the WhatsApp worker never answers for ...". Main too; this work did not touch it.
   - With the worker's look at the row's state taken out, it stays green (tried). Its person is not on WhatsApp, so nothing could be sent anyway.
   - Smallest fix, not tried: use somebody who joined on WhatsApp.

Not worth a row: in the two new quiet-hour tests the line that moves the row's time is not needed. "It's on" ends when the plan starts, not after 12 hours, so it is still fresh at 09:00.

## 1. The hours

**The cause is true.** Only the city's time zone moved, on a fresh database, the two files:

| City's clock | Main | Here |
| --- | --- | --- |
| about 17:15 | 2 failed, 2 passed | 7 passed |
| about 23:15 | 1 failed, 3 passed | 7 passed |

The red ones are the two that were named, at the lines that were named: the message waits, and the plan has no winner. With the whole clock moved to 17:00, 23:00 and 00:30, main's two files are green (4 passed each time). So the hour of the run never mattered. This agrees with finding 4 of `.review/pxrows4-r1.md`.

**Does the app do something wrong at that hour?** My own trigger: a plan locked at a given hour, then followed for 14 hours with the notifier and the WhatsApp worker.

| Locked at | Sent |
| --- | --- |
| 09:00, 12:00, 17:00, 20:59, 22:59 | once, at once |
| 23:00, 00:00, 00:30, 03:00, 08:59 | once, at 09:00 |
| 23:59 | once, at my first look after 09:00 |

| Other cases | What happened |
| --- | --- |
| The notifier as the app builds it, on the moved clock: 17:06 | sent once |
| The same at 23:06 and at 00:36 | waits for 09:00, nothing sent |
| WhatsApp busy at 22:59 | tried again at 23:01: waits for 09:00, then sent once |
| Locked at 20:30, first looked at 23:10 | waits for 09:00, then sent once |
| The person's own quiet hours from 20:00, locked at 20:30 | the same |
| Handed over at 22:50, worker back at 23:05 | sent at 23:05 (finding 1) |

Nothing was lost and nothing went twice.

**No winner when the places are shut** is how the app is meant to work. By reading: tests on main already expect that a plan where no place can win locks with no winner, says what to do next, and can be opened again (`limits-pt38`, `plan-rules`).

## 2. Does each mended test still guard?

**No expectation changed.** By reading: every one of the old expectations is still there, one of them moved into a shared helper. No wait is longer, nothing is skipped, no time limit changed. The lines before the reads only run work that is already waiting.

One break in the app at a time:

| Broken in the app | Red |
| --- | --- |
| Quiet hours not looked at | both new quiet-hour tests |
| A waiting message dropped | both |
| Waiting until 10:00, not 09:00 | both |
| Quiet hours by a fixed time zone, city moved | both, and "sends It's on once" |
| The send key different each time | "sends It's on once" (2 sent) |
| A busy WhatsApp not tried again | "sends It's on once" |
| Opening hours not looked at | the new 08:30 test |
| "It's on" sent with no winner | the new 08:30 test |
| The look at the row's state | none (finding 4) |
| Edit opens nothing | "Yours: the … menu" |
| The deleted Take stays on the page | "Yours: the … menu" |
| Delete asks the server nothing | "Yours: the … menu", "a failed delete" in `pb7takes` |
| The menu without the place's name | the same two |
| A failed delete says nothing | "a failed delete" in `pb7takes`, both in `feedPages` |
| A failed delete takes the card away | "a failed delete" in `pb7takes` |
| The old line stays when asked again | "says so in the sheet" |
| The question stays for the next person | "does not leave its question open" |
| Another tab keeps the older pages | "starts at the first page" |
| The place question stays after a yes | "Visited" |
| The card stays after a yes | "Yes keeps the answer" |

## 3. The phone tests with a forced delay

All of React's planned work held back, drawing too. The four changed files, 120 tests:

| Delay | Main | Here |
| --- | --- | --- |
| 30 ms | 6 failed, 114 passed | 2 failed, 118 passed |
| 60 ms | 8 failed, 112 passed | 2 failed, 118 passed |
| 120 ms | 12 failed, 108 passed | 6 failed, 114 passed |

- **All that it calls mended are red before and green now, at all three delays:** "Yours: the … menu" and "a failed delete" in `pb7takes`, the two deletes in `feedPages`, "Visited", and "Yes keeps the answer". The last two are red from 60 ms on main, the others from 30.
- What is left here: the two in `me/screens` (its row), the three in `feedPages` (its row), and at 120 ms one more (finding 2).
- With only the after-drawing work held back, main had 0, 2 and 1 red at 30, 60 and 120 ms, all of them deletes in `feedPages`. Here 155 of 155 passed at each. The run on main at 30 ms also ended with an error outside the tests, which comes from my delay.

## 4. App code

None changed. The difference holds seven test files and two papers. WhatsApp is still off: nothing of its settings is touched. No app words, no database step, no packages, no workflow. The commits carry the right name and no other line.

## Tests

On the joined code, unless it says main. The database was a throwaway local one, built from all 169 steps with small stand-ins for the hosted parts. The wall clock was moved for the database and the tests together, and the steady clock left alone. A plain deadlock is noticed on it, so the two deadlock tests count too.

    WhatsApp set, whole clock at 00:30      Test Files  12 passed (12)   Tests  130 passed (130)
    WhatsApp set, whole clock at 17:00      Test Files  12 passed (12)   Tests  130 passed (130)
    WhatsApp set, whole clock at 23:00      Test Files  12 passed (12)   Tests  130 passed (130)
    WhatsApp set, clock not moved           Test Files  12 passed (12)   Tests  130 passed (130)
    two files, city at 17:15, then 23:15    Tests  7 passed (7) each time
    main, two files, city at 17:15          Tests  2 failed | 2 passed (4)
    main, two files, city at 23:15          Tests  1 failed | 3 passed (4)
    main, two files, whole clock moved      Tests  4 passed (4) at each of the three hours
    phone, no delay: pb7takes               Tests  23 passed (23)
    phone, no delay: feedPages              Tests  9 passed (9)
    phone, no delay: didYouGo               Tests  17 passed (17)
    phone, no delay: "Visited"              Tests  1 passed | 70 skipped (71), picked by name
    types: API, phone                       exit 0
    lint: the seven changed test files      exit 0

Not checked:
- The whole phone app and the rest of the API tests. The hand-over has 3085 passed for the phone.
- Web, agents, contracts and the database's own tests. Nothing of theirs changed.
- The real database stack. Run the WhatsApp set again on it when landing.
- A real phone, or a real WhatsApp.

## Rows for docs/OPEN-ITEMS.md

Take out: "pxrows4, WhatsApp tests by the hour" (main has done so). Take out "pxrows5, phone tests, first tap": "pxrows4 round 1, #6" holds the same two tests. Put this in place of "pxrows5, phone tests after a fixed pause", and add the other two:

```
| pxrows5, phone tests after a fixed pause; round 1, #2 | `.review/pxrows5-r1.md`; apps/mobile/src/features/takes/__tests__/feedPages.test.tsx ("stay when the screen comes back into view", "keeps a reaction given while it reads", "keeps the list, and says so, when a page fails", "starts at the first page after another tab") | Red when React's planned work runs 120 ms late: they read the list after a 100 ms pause. Green at 30 and 60. For the first three, waiting for the card would also pass a list that dropped and came back. For the last one, tried: wait until the older card is gone. | test repair |
| pxrows5 round 1, #1 | `.review/pxrows5-r1.md`; apps/api/src/modules/whatsapp/jobs.ts (`notify`) | Before WhatsApp is on: a message handed to the WhatsApp worker just before the quiet hours is sent after they began, up to 30 minutes, if that worker was down or behind. Fix, not tried: put it back in the queue, so the notifier decides again. | before WhatsApp is on |
| pxrows5 round 1, #4 | `.review/pxrows5-r1.md`; apps/api/src/modules/whatsapp/test/notify-outbox.test.ts ("a row the WhatsApp worker never answers for") | Stays green without the worker's look at the row's state: its person is not on WhatsApp. Fix, not tried: use somebody who joined on WhatsApp. | test repair |
```
