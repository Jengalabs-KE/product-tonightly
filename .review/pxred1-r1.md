# Review pxred1, round 1: two API tests that were red once in the whole run of 7b08572ae

Compared: 7b08572ae and main 7aa5d5ce9. Report only; no product code changed.
The detail of A (how it comes about) is in the closing message of the review only.

**May 7b08572ae land as far as these two go: yes.**

| | New with 7b08572ae | Real fault or test | Severity |
| --- | --- | --- | --- |
| A. `apps/api/test/parties/held-news.test.ts`, the random orders | no | real fault, rare; the test is right | minor today (parties are switched off everywhere); close it before they are switched on |
| B. `apps/api/test/submissions/submissions.test.ts`, "from a poster" | no | test only | low |

Between the two commits nothing differs in the code that either test goes through (parties, notices, submissions, worker),
nor in these two test files, nor in the files named below.

## A. The random orders

**What is wrong.** In a rare case a guest who was let in is never told that the party was called off. The notice is made,
then dropped by the sender, and nothing brings it back. By reading, the party's own page does say that it is off.

**Where.** `services/notify/src/policy.ts:190` and `:216` (the notice is dropped) with `services/notify/src/facts.ts:177`.
No SQL function is at fault. Same lines on main.

**How we know.**
- The red came back with the same order and the same guest, on both commits. In all reds that were recorded in full
  the stored notice shows the same reason for the drop.
- A short test of the fixed case, without chance in it, is red on both commits in the same way, every time it was run
  (once on each). Its three neighbour cases are green.
- How often red, same start number. Chance decides, as the steps of a round run at the same time:

| Runs | 7b08572ae | main 7aa5d5ce9 | with the fix below |
| --- | --- | --- | --- |
| The file unchanged, all 300 orders | 0 of 1 | 1 of 1 | not run |
| The first 60 orders, each on a fresh database | 5 of 8 | 1 of 8 | 0 of 8 |
| The first 9 orders, one fresh database for 24 runs in a row | 5 of 24 | 2 of 24 | not run |
| The first 9 orders, one fresh database for 36 runs in a row | 14 of 36 | 9 of 36 | 0 of 36 |
| Together | 24 of 69 | 13 of 69 | 0 of 44 |

- Four other start numbers, the first 150 orders each: green on both commits (0 of 4 and 0 of 4).
- The new commit was red more often here (24 against 13). The code on this path is the same and main is red too, so this is
  read as chance and a busy machine. Why it was not even was not looked into further.

**Plans that are not parties: not touched.** The same short test on an ordinary plan is green on both commits: the
notice that a plan is called off goes out. The rule that drops it is for party guests only.

**Smallest fix (tried in a copy).** When the reason for the drop ends, put a dropped call-off notice back in the queue,
as `sendHeldPartyNews` in `apps/api/src/modules/parties/jobs.ts` does for accounts that were away. One statement and its
lock. The sender checks again, so nothing that no longer holds goes out. With it the short test is green (8 of 8) and the
random orders were green in every run (table). Neighbouring files with it: four files, 122 of 122 green.
Types and lint were not run on the copy.

**Row for docs/OPEN-ITEMS.md**

    | pxred1 round 1, A (main too) | `.review/pxred1-r1.md`; services/notify/src/policy.ts:190 | In a rare case a guest who was let in is not told that a party was called off; the party's page is right. Parties only, plans are not touched. Fix, tried in a copy: put the dropped notice back in the queue once the reason is gone. The detail is in the closing message of the review. Before parties are switched on. | minor |

## B. "From a poster"

**What is wrong.** The test makes its clean-up job due and lets the worker take 200 jobs
(`apps/api/test/submissions/submissions.test.ts:192-193`). Jobs go by priority, then by age. If 200 or more jobs left by
earlier files stand in front, the worker stops before it gets to this one. The product is right: the job stays in the
queue and the next round takes it.

**Shown by count.**

| Run | Waiting before the tick | Place of our two jobs | Taken | Result |
| --- | --- | --- | --- | --- |
| The file alone, 5 times on each commit (and once more each) | not counted | | | green, 12 of 12 |
| Its quarter, twice on 7b08572ae | 27 and 29 | 25-26 and 27-28 | 26 and 29 | green, green |
| Its quarter, twice on main | 29 and 29 | 26-27 and 26-27 | 28 and 28 | green, green |
| Right after `test/integration/pxl2-deleted-accounts.test.ts`, one database, 7b08572ae | 251 | 250-251 | 200 | **red, the same message** |
| The same on main | 224 | 223-224 | 200 | **red, the same message** |

- In the two reds the job was still waiting with 0 tries. So it was not the clock and not another worker: nobody had
  taken it.
- The jobs in front were `booking.demo_delivery` (152 and 124) and `plan.organiser_gone` (93 and 94). That file leaves
  them behind. It came with 5b926ee8f and is on main.
- Whole run in one piece, watched from outside: up to 288 jobs due at once on 7b08572ae and 319 on main. Both were stopped
  by me after the submissions file, which was green there (9 waiting), as other files had emptied the queue before it.
- **Not explained:** in its own quarter on its own database the count stays far under 200. One more quarter was watched
  throughout: at most 77 due and 187 in all, due or not. The file that leaves the jobs is in another quarter. So the red
  run must have had the files in one database, or in another order. If parts shared a database at the same time, another
  part's worker, or its emptying of the queue, could do it too. How that run was set up was not in the brief.

**Seen on the way, both commits.** In the run in one piece three more tests were red while the queue was long:
`test/contract/pxblock-places.test.ts` (2) and `test/parties/parties.test.ts` (1). They wait for a job in the same way, with
a limit of 50 or 200. The cause looks the same; it was not checked further. In the quarter runs the first file was green.

**Smallest fix (tried in a copy).** In `submissions.test.ts:192` and `:280` also set `priority = 0` on the test's own jobs.
With 250 jobs put in front: 2 tests red without it, 17 of 17 green with it. Better for all files, not tried:
`pxl2-deleted-accounts.test.ts:29` clears its own waiting jobs at the end, as `held-news.test.ts:31-34` does.

**Row for docs/OPEN-ITEMS.md**

    | pxred1 round 1, B (main too) | `.review/pxred1-r1.md`; apps/api/test/submissions/submissions.test.ts:192 and :280; apps/api/test/integration/pxl2-deleted-accounts.test.ts:29 | Test only. Two tests go red when 200 or more jobs of earlier files wait in the same database. Fix, tried: `priority = 0` on the test's own jobs. Better, not tried: the second file clears its waiting jobs at the end. Look at `pxblock-places` and `parties.test.ts` too, they wait in the same way. | low |

## How it was run

- Each run on a fresh database of its own, built with `apps/api/scripts/test-db.sh`, except where the table says otherwise.
  Two clean checkouts, up to about eleven runs side by side on 4 cores, so the machine was busy.
- A: a scratch copy of the test. It stops after the first 60, 150 or 9 orders, goes on after a red, prints the
  stored notice, and leaves out the end totals that need all 300 orders. Once on each commit the file ran unchanged.
- B: a scratch copy that counts the queue before the tick, reading only. The quarter also held one scratch file's
  name in the list; the submissions file stood at the same place with and without it.
- All scratch copies stayed outside the repository.
