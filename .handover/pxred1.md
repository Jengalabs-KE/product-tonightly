Status: finished

# pxred1: API tests that went red by chance (tests only, no product code)

Start: `origin/oracle/pxunit1-land` (780db35d6). Branch: `claude/product-tonightly-fix-s6b8vl`, the one this session was assigned.

Model and effort: the ones the brief set (effort: medium). The model's name is left out of the repository and given in the closing message. No helpers or sub-sessions.

## What changed

- `test/guests/guest-pitch-ask.test.ts`: the digits of the planted budget are looked for in what was given on, without record ids and the random tail of a made-up place name. A start is now planted too. A spy is put back after every test.
- `test/submissions/submissions.test.ts`: the test's own jobs get `priority = 0`; the two looks for phone digits in the evidence leave record ids out.
- `test/integration/pxl2-deleted-accounts.test.ts`: takes away its own waiting jobs of two kinds at the end.
- `test/contract/pxblock-places.test.ts`, `test/parties/parties.test.ts`: the test's own jobs get `priority = 0`.
- `docs/OPEN-ITEMS.md`: row A, and two rows for the rest. Row B was mended, so it is not listed.
- `.review/pxred1-r1.md`: copied from the review branch. `STATUS.md`: a short entry.

## No claim is weaker, line by line

- Guest file, budget: before, `123` anywhere in the answer and in the finder request. Now, `123` or `12,300` anywhere once ids and name tails are out. Only digits inside an id or a name tail are no longer counted, and `12,300` is new.
- Guest file, names and diet: the same words as before; the request is now also looked at for "your needs".
- Guest file, start: new claims (area name, area id, both coordinates). The model-call claim is unchanged.
- Guest file, spy: `afterEach(vi.restoreAllMocks)`; no claim changed.
- Submissions, two tick lines: set-up only. Two evidence lines: the same digits, ids left out.
- pxl2: clean-up only. pxblock and parties: set-up only. In pxblock the timer is now swept before the tick, which the tick does anyway. One parties claim says that no reminder was sent: with the job taken first it now holds for a job that did run.

## Tests run

Local database stack from all 175 migrations; each run on a database of its own. Types (`tsc --noEmit` in apps/api): rc=0. Lint of the five touched files: rc=0.

Proof, one file per database, side by side. "260" = 260 jobs waiting in front; "ids" = every new place and plan id holds the digits.

| Run | on 780db35d6 | with the change |
| --- | --- | --- |
| guest-pitch-ask, ids | 2 failed, 21 passed (23) | 23 passed (23) |
| guest-pitch-ask, 260 | 23 passed (23) | 23 passed (23) |
| submissions, 260 | 1 failed, 16 passed (17) | 17 passed (17) |
| pxblock-places, 260 | 2 failed, 66 passed (68) | 68 passed (68) |
| parties, 260 | 1 failed, 33 passed (34) | 34 passed (34) |
| pxl2, then submissions on the same database | 29 passed (29); then 1 failed, 16 passed (17) | 29 passed (29); then 17 passed (17) |

- The guest file does not wait on jobs in this way, so 260 jobs leave it green on both. Its second red on 780db35d6 is the spy left behind by the first.
- `submissions.test.ts` has one red for its two job lines: they are in two tests, and only the first went red on 780db35d6 in these runs.

Changes on purpose in a throw-away copy (product code made to give the planted thing on), each red on the claim meant for it:
- In the answer: `123`, `KES123`, `12300`, `12,300`, diet, allergy, start (area name, area id, both coordinates), name.
- In the finder request: `123`, `12,300`, diet, allergy, start (area name, one coordinate), name.
- The whole file with one such change: `Tests  1 failed | 22 passed (23)`, so one red does not make a second one.

Quarters of apps/api that hold the touched files, side by side (`vitest run --shard=n/4`):
- 2/4: `Test Files  48 passed (48)`, `Tests  655 passed | 5 expected fail (660)`
- 3/4: `Test Files  1 failed | 46 passed (47)`, `Tests  1 failed | 799 passed | 4 expected fail (804)`. The red one is in `test/parties/places-stay.test.ts`, not touched here.
- 4/4: `Test Files  47 passed (47)`, `Tests  664 passed (664)`
- `places-stay.test.ts` alone: `Tests  20 passed (20)` on 780db35d6 and `Tests  20 passed (20)` with the change.

Not run: quarter 1/4 (holds no touched file), other packages, CI.

## Done when

1. Guest file: done. Red for budget, diet, allergy, start and name shown; the spy is put back.
2. Waiting jobs in the four other files: done.
3. One look through apps/api/test: done. Mended: the two evidence lines. The rest is one row.
4. The report's rows: A is in `docs/OPEN-ITEMS.md`; B was mended and so is not listed. A is not built.
- Proof: done, above. Counts: above. Pushed: yes. No test is running; the local stack is stopped.

## Known limits

- Many other tests let the worker take 50 jobs or fewer. The main source of left-over jobs is gone, the pattern is not.
- The guest file's look still counts on the made-up names having their present form.
- `places-stay.test.ts` was red once and was not looked into.

## What is left

- For the orchestrator: land the branch. The rows in `docs/OPEN-ITEMS.md` are open.
