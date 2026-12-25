Gate on A green: no; pairs: not finished; not decided

# pfp5-lay-tst3

A = `7501a5ebf` (origin/oracle/pfp5-layout). B = `4db071e55` (main). Two clean copies, shared packages built in each. 4 processors. No code, test, snapshot or time limit was changed.

## Rule, written before the first pair

- "Slower or failing more" only if A has at least 5 failures more than B in the pairs, or its median time is more than 10% longer. Otherwise "no difference measured".
- A failure is one failed test in one run. A run that fails with no failed test counts as one.
- Median time is taken for each of the three tests by itself. Any one of them more than 10% longer on A counts. Whole run times are shown but do not decide.
- Pairs: whole files, `--maxWorkers=1`, `CI=true`, A and B started together, the first to start swapped every pair, one load process with 4 busy threads.

## Gate: all phone tests, six shards, two at a time, nothing beside them

| Copy | Shard | Exit | Seconds | Test files | Tests |
|---|---|---|---|---|---|
| A | 1/6 | 0 | 100 | 30 passed (30) | 311 passed (311) |
| A | 2/6 | 1 | 117 | 1 failed / 28 passed (29) | 1 failed / 469 passed (470) |
| A | 3/6 | 0 | 116 | 29 passed (29) | 436 passed (436) |
| A | 4/6 | 0 | 150 | 29 passed (29) | 450 passed (450) |
| A | 5/6 | 0 | 115 | 29 passed (29) | 543 passed / 2 skipped (545) |
| A | 6/6 | 1 | 110 | 1 failed / 28 passed (29) | 1 failed / 446 passed (447) |
| B | 1/6 | 0 | 111 | 29 passed (29) | 310 passed (310) |
| B | 2/6 | 0 | 129 | 29 passed (29) | 464 passed (464) |
| B | 3/6 | 0 | 113 | 29 passed (29) | 439 passed (439) |
| B | 4/6 | 0 | 146 | 29 passed (29) | 453 passed (453) |
| B | 5/6 | 0 | 114 | 29 passed (29) | 543 passed / 2 skipped (545) |
| B | 6/6 | 0 | 108 | 28 passed (28) | 434 passed (434) |

Totals: A 2659 tests, 2 failed, 2 skipped. B 2645 tests, 0 failed, 2 skipped. The two copies do not split the files the same way, because A adds test files.

### Gate failures (A)

1. `src/features/search/__tests__/premium.test.tsx` > `M9-03: the next search does not clear the results > a search that fails drops the old results and says so` (line 115): `TestingLibraryElementError: Unable to find role="button" and name `/Try again/``
2. `src/features/me/__tests__/screens.test.tsx` > `Settings and privacy > Spending and travel shows what the account holds, and saves a change with no question about food` (line 633): `AssertionError: expected { allergies: [], …(9) } to match object { maxSpendMinor: null, …(1) }`

Neither is one of the three tests timed below, and neither is in the two files run in pairs. The pairs do not measure them.
