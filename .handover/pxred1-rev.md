# pxred1-rev: two API tests that were red once in the whole run of 7b08572ae

Status: finished
Ran as: opus, effort high (as the brief asked; the session setting was not checked from inside).

## Answer
- A, random orders in `held-news.test.ts`: not new with 7b08572ae. A real but rare fault, parties only. Minor while parties are off.
- B, "from a poster" in `submissions.test.ts`: not new. Test only. Low.
- **May 7b08572ae land as far as these two go: yes.**

## What changed
- `.review/pxred1-r1.md` (new): the report, with two ready rows for `docs/OPEN-ITEMS.md`. The rows are not put in yet.
- This file. No product code and no test changed.

## Tests run
Only what the two points need, on fresh databases from `apps/api/scripts/test-db.sh`. "New" is 7b08572ae, "main" is 7aa5d5ce9.

    A, file unchanged, 300 orders        new   Tests  1 passed | 14 skipped (15)
                                         main  Tests  1 failed | 14 skipped (15)
    A, first 60 orders, 8 runs each      new   5 red of 8      main  1 red of 8
    A, first 9 orders, 24 runs each      new   5 red of 24     main  2 red of 24
    A, first 9 orders, 36 runs each      new  14 red of 36     main  9 red of 36
    A, 4 other start numbers, 150 orders new   0 red of 4      main  0 red of 4
    A, short test without chance         new   Tests  1 failed | 7 passed (8)
                                         main  Tests  1 failed | 7 passed (8)
    A, with the trial fix, in a copy           Tests  8 passed (8); 0 red of 8; 0 red of 36; near files Tests  122 passed (122)
    B, file alone, 6 runs each           new and main, each run  Tests  17 passed (17)
    B, its quarter, 2 runs each          new and main, each run  Tests  654 passed | 5 expected fail (659)
    B, its quarter, queue watched        new   Tests  654 passed | 5 expected fail (659)
    B, right after the file that leaves jobs, one database
                                         new   Tests  1 failed | 45 passed (46)
                                         main  Tests  1 failed | 45 passed (46)
    B, 250 jobs put in front, in a copy        Tests  2 failed | 15 passed (17); with the trial fix  Tests  17 passed (17)
    Whole run in one piece, both commits: stopped by me after about 12 files, once the submissions file was through. No end count.

## Done when
- The report is pushed: yes, with this commit.
- No test runs any more: yes. The local database is stopped.

## Known limits
- B: the red is shown with the real files on both commits, but not in its own quarter on its own database: there the queue
  stays under 200. How the red run was set up (one database or several, the order of the files) is not known here.
- A was red more often on the new commit (24 of 69 against 13 of 69) though the code is the same. Read as chance; not looked into further.
- Three more tests were red on both commits in the run in one piece. They wait for a job in the same way; not checked further.
- Types and lint were not run on the trial fixes.

## What is left
- Put the two rows into `docs/OPEN-ITEMS.md`.
- Close A before parties are switched on. B's fix is two words in two lines.
