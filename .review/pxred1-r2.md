# Review pxred1, round 2: API tests that went red by chance

Reviewed commit: cabe097ef (branch `claude/product-tonightly-fix-s6b8vl`), against 780db35d6, with `.handover/pxred1.md`.
Tests only: no file under `src`, `services`, `packages` or `supabase` differs between the two commits. Report only; nothing was mended here.

Blockers: none
Majors: none
Minors: 5

Verdict: may it land: **yes**. No product fault is hidden from the suite as a whole. The five minors can follow in one small pass.

## Minors

1. **The start's coordinates are looked for in a form the product never stores.** `apps/api/test/guests/guest-pitch-ask.test.ts:349`.
   The database rounds a start to a grid of 0.005 degrees when it is saved (`private.round_start_point`). The test plants 36.70433 and -1.31877, and
   looks for those. What is stored is 36.705 and -1.32. A copy that gives on the stored coordinates stays **green**, in the answer and in the finder
   request. The area's name and id do go red. The claim is new, so nothing got weaker, but the hand-over says that both coordinates were shown red;
   that holds only for the typed numbers. Smallest fix, tried: look for `36\.705|1\.32`. Then all four cases are red, and green with nothing planted.
2. **`pxl2-deleted-accounts.test.ts` itself is red with 260 jobs in front: 4 of 29, on both commits.** The hand-over has no such run for this file.
   Its helper `venuesAnswer` (line 106) lets the worker take 50 jobs and then finds no timer left, so it stops too early. Not new.
   Smallest fix, tried: in that helper sweep the timers, set `priority = 0` on the waiting `booking.demo_delivery` jobs, then tick. 29 of 29 with 260 in front.
3. **The clean-up of that file is not limited to its own jobs when two files share a database at the same moment.** It takes every waiting job of two
   kinds made since the file began. Planted from outside: jobs from before the start stay, a job of another kind stays, jobs of the two kinds
   made by somebody else during the run are **taken away**. The config runs one file at a time, so this needs two runs on one database. `places-stay.test.ts`
   already cleans up in this way. A `plan.organiser_gone` job carries nothing that says whose it is, so there is no cheap exact fix. Fix: one line in the comment.
4. **The swept timer makes one step less strict.** `pxblock-places.test.ts:577`. If a tick no longer swept the timers, this test was red before and is green
   now. It is not what the test is about, and the fault is not hidden: with the same change `worker.test.ts` has 8 red, and
   `plans-timers.test.ts` with `plans-late-close.test.ts` 49 red. That is why this is not a major. To keep it strict: leave the sweep out and use `tick(500)` (not tried).
5. **`places-stay.test.ts`, the random orders: the test is wrong, not the product.** See point 4 below.

## Point 1: is a claim weaker?

A scratch copy reads the planted need from the database and gives it on, in the answer and in the finder request. Same claims as in the file, one test per form.

| Planted | In the answer | In the request | On 780db35d6 |
| --- | --- | --- | --- |
| Budget inside a longer number | red | red | red |
| Budget in a date (two forms) | red | red | red |
| Budget in a phone number (two forms) | red | red | red |
| Budget beside an id: before, after, `:`, `-`, `_` | red | red | red |
| Budget after or joined to a made-up name's tail; in a link; `.00` | red | red | red |
| Budget as `12,300` | red | red | green |
| Diet, allergy, "not tonight", name (also in capitals) | red | red | red |
| Start: area name, area id | red | red | green (not planted there) |
| Start: stored coordinates | **green** | **green** | green (not planted there) |
| Nothing planted | green | | green |

- Two forms were red before and are green now: the budget as the whole six-character tail of a made-up name, and inside something shaped like an
  id. These are the random parts that the change leaves out on purpose. Nothing in the product gives a budget on in such a shape. Accepted.
- `12 300`, `12.300` and `12.3k` are green on both commits. Not new.
- Submissions: with the phone clean-up switched off for the one text, each of the two changed lines is red (`:212` and `:396`).

## Point 2: jobs

- `priority = 0` only changes the order. The worker still takes a job only when it is waiting, due, and of a kind it knows. With the kind taken out of
  the worker, in a copy: `blocks.settle`, `submissions.orphan_poster`, `submissions.expire_draft` and `party.reminder` each turn their test red.
- With `plan.deadline` taken out, the pxblock test stays green on **both** commits: another job settles that plan. Not new.
- Timer: minor 4. Clean-up: minor 3. After the file about 240 due jobs were left on 780db35d6, and 5 with the change. 14 due timers stay, which is under the 50 of a tick.

## Point 3: 260 jobs in front, and ids that hold the digits

| Run | 780db35d6 | cabe097ef |
| --- | --- | --- |
| guest-pitch-ask, ids and name tails hold `123` | 2 failed, 21 passed (23) | 23 passed (23) |
| guest-pitch-ask, 260 | 23 passed (23) | 23 passed (23) |
| submissions, 260 | 1 failed, 16 passed (17) | 17 passed (17) |
| submissions, 260, only the draft test | 1 failed (1) | 1 passed (1) |
| submissions, ids hold `0712` and `0722` | 17 passed (17) | 17 passed (17) |
| pxblock-places, 260 | 2 failed, 66 passed (68) | 68 passed (68) |
| parties, 260 | 1 failed, 33 passed (34) | 34 passed (34) |
| pxl2-deleted-accounts, 260 | **4 failed**, 25 passed (29) | **4 failed**, 25 passed (29) |
| pxl2-deleted-accounts, nothing in front | 29 passed (29) | 29 passed (29) |
| then submissions on that same database | 1 failed, 16 passed (17) | 17 passed (17) |

- The guest file does not wait on jobs, so it is green on both with 260. Its red on 780db35d6 is the one with the ids.
- The draft test was not shown red on its own by the author; it is now.
- In the two submissions tests the evidence holds no record id, so leaving ids out there does no harm but was not needed.

## Point 4: `places-stay.test.ts`

**The test, not a real fault. Not new: the file and the product code are the same on both commits.**

- Test: "220 random orders, each with answers at the same moment". Message of the red: a number of people let in is more than the number the test allows.
- Why: a round runs up to three steps at the same moment. When the host's limit goes up, a guest is let in, and the limit goes down again, all in one
  round, the guest rightly stays in. The test knows the limit before and after the round, not the higher one in between, so it allows too few.
- Shown without chance: limit 2, up to 5, a guest with three more says yes, down to 2. The server says 4 everywhere, which is its own rule ("who is in stays
  in"). The test's sum allows 2.
- Shown in the random orders: with more limit steps in the mix, the test's sum was wrong 3 times in 2 runs, each time with the limit changed twice around an
  answer in one round. The server never went past the highest limit that held in the round: 0 times in 6 runs (11,880 rounds).
- How often: about 1 run in 30, worked out roughly from those counts. So the greens below do not speak against it.
- The author's own red was not kept with its message. It is the only random-order test in that file and this is the only cause found, but that it was the same red is not proven.

| Run | 780db35d6 | cabe097ef |
| --- | --- | --- |
| Quarter 3 of 4, twice | places-stay green, 2 of 2 | places-stay green, 2 of 2 |
| The file, 10 side by side, each on a fresh database | 10 of 10 green | 10 of 10 green |

Smallest fix, tried in a copy (the sum was right in 6 of 6 runs): keep the highest limit asked for in the round. In `places-stay.test.ts`: `let high = 0;` per order,
`high = before` at the start of a round, `high = Math.max(high, to)` in the step "limit", and compare with `Math.max(high, was)`.
This is no weaker: outside such a round it is the same number.

## Tests: pass

Nothing is red because of the change. Each run on a fresh database, unless it says otherwise.

    quarter 3/4, 780db35d6, run 1 and 2:  Tests  1 failed | 799 passed | 4 expected fail (804)   (both)
    quarter 3/4, cabe097ef, run 1 and 2:  Tests  1 failed | 799 passed | 4 expected fail (804)   (both)
    places-stay, 780db35d6, 10 times:     Tests  20 passed (20)   (all ten)
    places-stay, cabe097ef, 10 times:     Tests  20 passed (20)   (all ten)
    wiring2 alone, cabe097ef:             Tests  26 passed (26)
    planted forms, cabe097ef:             Tests  50 failed | 21 passed | 22 skipped (93)   (red is wanted; table in point 1)
    planted forms, 780db35d6:             Tests  48 failed | 23 passed | 22 skipped (93)

- The one red in all four quarters is `test/contract/wiring2.test.ts`, "the notify drain runs in its own worker": over its 30 s limit. The machine was
  overloaded by this check (up to 16 runs on 4 cores). Same on both commits, and green alone.
- The first two runs of `pxl2-deleted-accounts` went over their 420 s limit for the same reason. They were run again on a quieter machine; those counts are in point 3.

Not checked: quarters 1, 2 and 4, types and lint (the author ran them), other packages, the rest of the tests that let the worker take 50 jobs, two whole files
run at the same moment on one database (shown with planted jobs instead), the open fault A of round 1.

## Ready rows for docs/OPEN-ITEMS.md

The first row takes the place of "pxred1, seen in the quarter runs".

    | pxred1 round 2, #5 (main too) | `.review/pxred1-r2.md`; apps/api/test/parties/places-stay.test.ts, the random orders | Test only. Red in about 1 run in 30: the test does not know the highest limit inside one round. The product is right. Fix, tried: keep the highest limit of the round and compare with that. | low |
    | pxred1 round 2, #1 | `.review/pxred1-r2.md`; apps/api/test/guests/guest-pitch-ask.test.ts:349 | Test only. The planted start is rounded when it is saved, so the look for its coordinates can not go red. Fix, tried: look for 36.705 and 1.32. | minor |
    | pxred1 round 2, #2 (main too) | `.review/pxred1-r2.md`; apps/api/test/integration/pxl2-deleted-accounts.test.ts:106 | Test only. Four tests go red when 260 jobs wait in front. Fix, tried: sweep the timers and set `priority = 0` on the waiting `booking.demo_delivery` jobs before the tick. | low |
    | pxred1 round 2, #3 and #4 | `.review/pxred1-r2.md`; apps/api/test/integration/pxl2-deleted-accounts.test.ts:33; apps/api/test/contract/pxblock-places.test.ts:577 | Test only. The clean-up also takes another run's jobs of two kinds if both use one database at once: say so in the comment. The timer is swept by hand: `tick(500)` without the sweep keeps the step strict. | low |
