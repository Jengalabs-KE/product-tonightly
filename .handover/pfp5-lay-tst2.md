# pfp5-lay-tst2

Status: finished
Ran as: model claude-sonnet-5-6, effort medium (as set by the brief).

## What changed
Only `.review/pfp5-lay-tst2.md` (new) and this file. No code, test, snapshot or time limit.

Answer: caused by the commit: no. Based on reading the path; the failure did not come back in any run.

## Tests run (pasted count lines)
Explore `screens.test.tsx`, A and B side by side with 4 busy threads:

```
A  1 | Test Files  1 passed (1) | Tests  62 passed (62)
B  1 | Test Files  1 passed (1) | Tests  62 passed (62)
A  2 | Test Files  1 passed (1) | Tests  62 passed (62)
B  2 | Test Files  1 passed (1) | Tests  62 passed (62)
A  3 | Test Files  1 passed (1) | Tests  62 passed (62)
B  3 | Test Files  1 passed (1) | Tests  62 passed (62)
A  4 | Test Files  1 passed (1) | Tests  62 passed (62)
B  4 | Test Files  1 passed (1) | Tests  62 passed (62)
A  5 | Test Files  1 passed (1) | Tests  62 passed (62)
B  5 | Test Files  1 passed (1) | Tests  62 passed (62)
A  6 | Test Files  1 passed (1) | Tests  62 passed (62)
B  6 | Test Files  1 passed (1) | Tests  62 passed (62)
A  7 | Test Files  1 passed (1) | Tests  62 passed (62)
B  7 | Test Files  1 passed (1) | Tests  62 passed (62)
A  8 | Test Files  1 passed (1) | Tests  62 passed (62)
B  8 | Test Files  1 passed (1) | Tests  62 passed (62)
A  9 | Test Files  1 passed (1) | Tests  62 passed (62)
B  9 | Test Files  1 passed (1) | Tests  62 passed (62)
A 10 | Test Files  1 passed (1) | Tests  62 passed (62)
B 10 | Test Files  1 passed (1) | Tests  62 passed (62)
A 11 | Test Files  1 passed (1) | Tests  62 passed (62)
B 11 | Test Files  1 passed (1) | Tests  62 passed (62)
A 12 | Test Files  1 passed (1) | Tests  62 passed (62)
B 12 | Test Files  1 passed (1) | Tests  62 passed (62)
A 13 | Test Files  1 passed (1) | Tests  62 passed (62)
B 13 | Test Files  1 passed (1) | Tests  62 passed (62)
A 14 | Test Files  1 passed (1) | Tests  62 passed (62)
B 14 | Test Files  1 passed (1) | Tests  62 passed (62)
A 15 | Test Files  1 failed (1) | Tests  1 failed | 61 passed (62)
B 15 | Test Files  1 passed (1) | Tests  62 passed (62)
```

Phone `--shard=2/3`, A alone:

```
 Test Files  1 failed | 57 passed (58)
      Tests  1 failed | 885 passed (886)
```

Phone `--shard=2/3`, B alone:

```
 Test Files  58 passed (58)
      Tests  892 passed (892)
```

## Done when
- First line of the review file says yes, no or not settled: yes ("no").
- Table with runs and failures of A and B: yes.
- Count lines: yes.
- Full error of each failure: yes, message and stack; the printed page is left out.
- Measured and read kept apart: yes.

## Known limits
- The pitch failure was not reproduced.
- Twice-load run not done: A had a failure, so the condition for it was not met.
- A and B shard 2/3 differ by one file each.

## What is left
Nothing in this task. Two unsteady tests are noted in the review file and not fixed.
