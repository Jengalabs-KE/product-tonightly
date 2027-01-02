# pxred3: one API test that was red by the order of the files

Status: finished
Ran as: opus, effort medium.
Base: origin/main b3304e3ec41a849614e63e2b504827e9cf0322f9. It had not moved at the last look.

## The cause

- **The file that leaves the rows:** `apps/api/test/contract/plans-move.test.ts`.
- **Its rows:** nine bookings that people made themselves, under the name "Test table", at places called "Test Place ...".
- **What the test said about them:** "the two copies differ", nine times, one for each row, and nothing else.
- **Why:** a booking by the assistant keeps the name twice, in the row and in the assistant's own record. The test holds the two against each other. A booking that a person made has no such record, so there is no second copy. That is how the product makes it.
- **Alone it was green** because the test's own bookings are all by the assistant.

## Test or product

It is the test. The nine rows were made through the product's own route, and nobody in them was deleted. No fault of the product was found.

## What changed (tests only)

1. `pxl2-deleted-accounts.test.ts`, what it looks at. Before its first account it notes which accounts, plans, bookings, requests to the desk and approvals are there already. A row is left out only when all three hold: the row was there then, everybody and every plan it names was there then, and it holds no word of this file's people. Every other row is looked at. The search for the words of deleted people still goes through every table and every row, other files' too.
2. The same file, its clean-up. It took away its waiting jobs but not its waiting timers. These came due in later files and filled the 50 places of a worker's pass. It now takes away its timers too, and all its waiting jobs of plans and bookings. This made `plan-rules.test.ts` red with seed 1207.
3. `test/auth/sign-in.test.ts`. It looked for a six-digit code in the stored hashes of every number in the table. Another file's hash can hold those digits by chance. It now reads that number's own rows, and there must be at least one. It was not red here; found by reading.
4. `docs/OPEN-ITEMS.md`: one half of the row "pxred1 round 2, #3 and #4" is done (the comment on the clean-up) and taken out. No new row: no red was left without a mend.

## The table

Part 3 of 3 with the files in random order (`--shard=3/3 --sequence.shuffle.files --sequence.seed=...`), a fresh database each.

| Seed | Part | Before | After |
| --- | --- | --- | --- |
| 4101 | 3 of 3 | red: many accounts, in every order | green (ran with change 1; change 2 came while it ran) |
| 7733 | 3 of 3 | red: the same | green |
| 90210 | 3 of 3 | green: `plans-move` came later in this order | green |
| 1207 | 3 of 3 | with change 1 only, red: `plan-rules`, "a Plan opened again nudges half-way and at 85% of its new time" | green |

The whole API with three other orders:

| Seed | Part 1 | Part 2 | Part 3 |
| --- | --- | --- | --- |
| 1207 | green | green | red once, see above; then green |
| 5519 | green | green | green |
| 86028 | green | green | green |

Parts 1 and 2 of these three orders ran after change 1 only; they have no "before" on main.

## It still goes red when the deletion misses something

On a copy of a database in which `plans-move` had run, "many accounts" alone:

| The database was made to | Result | The sentence |
| --- | --- | --- |
| nothing, test as on main | red | "the two copies differ", for the other file's rows |
| nothing, test mended | green | |
| keep the name on one booking | red | "a booking of somebody who is gone", and the word found in the bookings |
| keep the note on one booking | red | the word found in the bookings |
| keep the words of one approval | red | "their own approval, over" |

The three were spoiled by a trigger in a throw-away database, with change 1 in. No file was changed for it.

## Tests run

| What | Count lines |
| --- | --- |
| Part 3, before: 4101, 7733, 90210 | `Tests  1 failed \| 888 passed (889)`; `Tests  1 failed \| 888 passed (889)`; `Tests  889 passed (889)` |
| Part 3, after: 4101, 7733, 90210 | `Tests  889 passed (889)`, each of the three |
| 1207, parts 1, 2, 3 | `Tests  980 passed (980)`; `Tests  937 passed \| 9 expected fail (946)`; `Tests  1 failed \| 888 passed (889)` |
| 1207, part 3 again after change 2 | `Tests  889 passed (889)` |
| 5519, parts 1, 2, 3 | `Tests  980 passed (980)`; `Tests  937 passed \| 9 expected fail (946)`; `Tests  889 passed (889)` |
| 86028, parts 1, 2, 3 | `Tests  980 passed (980)`; `Tests  937 passed \| 9 expected fail (946)`; `Tests  889 passed (889)` |
| "Many accounts" on the prepared database: main; mended; name; note; approval | `Tests  1 failed \| 28 skipped (29)`; `Tests  1 passed \| 28 skipped (29)`; then three times `Tests  1 failed \| 28 skipped (29)` |
| `sign-in.test.ts` alone, after its change | `Tests  29 passed (29)` |
| The modules' own sets, seeds 1207, 5519 and 86028, the same each time: ask | `Tests  212 passed (212)` |
| takes | `Tests  155 passed (155)` |
| advisory | `Tests  39 passed (39)` |
| consents | `Tests  31 passed (31)` |
| freshness | `Tests  20 passed (20)` |
| seen | `Tests  20 passed (20)` |
| editorial | `Tests  6 passed (6)` |
| Types of apps/api | no error |
| Lint of apps/api | no error |

Two first tries of part 3 are not counted: the shared packages were not built yet, so most files could not load.

## Done when

| Point | State |
| --- | --- |
| 1. Red first, on main; the file, its rows, the sentence | done |
| 2. Test or product | the test |
| 3. Mended, asks no less; red for one name, one note, one approval | done |
| 4. The whole API in three other orders; each red named | done: one red, mended |
| The cause, the table and the counts here; pushed; no test runs | done |

## Known limits

- The WhatsApp module's tests were not run or changed: another piece works there.
- Many tests still let the worker take 50 jobs or fewer. One can go red if an earlier file leaves more than that waiting. The row "pxred1, the rest of the look through the tests" stands.
- Two runs on one database at one time would take away each other's timers and jobs. The comment says so.
- Only six orders were tried. Others can show something else.

## What is left

Nothing of this piece.

## Founder said

(nothing)
