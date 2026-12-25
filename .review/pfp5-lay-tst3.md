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

## Pairs so far

| File | Pairs | A tests run | A failures | A failed runs | B tests run | B failures | B failed runs |
|---|---|---|---|---|---|---|---|
| explore | 11 | 682 | 0 | 0 | 682 | 0 | 0 |
| night | 11 | 1221 | 0 | 0 | 1221 | 2 | 2 |

## Times of the three tests in the pairs (ms)

| Test | A n | A median | A slowest | B n | B median | B slowest | A median against B |
|---|---|---|---|---|---|---|---|
| pitch | 11 | 381 | 632 | 11 | 323 | 675 | +17.9% |
| react | 11 | 644 | 923 | 11 | 667 | 884 | -3.4% |
| stars | 11 | 503 | 541 | 11 | 492 | 1142 | +2.2% |

## Whole run times (seconds)

| File | A median | A slowest | B median | B slowest |
|---|---|---|---|---|
| explore | 49.4 | 53.0 | 49.0 | 54.8 |
| night | 50.3 | 53.0 | 50.8 | 53.7 |

## Every failure in the pairs

| File | Pair | Side | Test | Error (first line) |
|---|---|---|---|---|
| night | 1 | B | M3-15: the night answers a touch action tiles, with no haptic; under Reduce Motion they dim and do not shrink | AssertionError: expected 1 to be close to 0.85, received difference is 0.15000000000000002, but expected 0.005 |
| night | 9 | B | M3-15: the night answers a touch the morning-after stars, with a selection tap | AssertionError: expected 1 to be close to 0.85, received difference is 0.15000000000000002, but expected 0.005 |

## Count lines, every run

```
explore   1 A first=A exit=0 passed=62 failed=0 52.5s pitch=331ms react=680ms
explore   1 B first=A exit=0 passed=62 failed=0 50.8s pitch=437ms react=439ms
night     1 A first=A exit=0 passed=111 failed=0 46.8s stars=483ms
night     1 B first=A exit=1 passed=110 failed=1 51.5s stars=476ms
explore   2 A first=B exit=0 passed=62 failed=0 50.5s pitch=406ms react=398ms
explore   2 B first=B exit=0 passed=62 failed=0 47.8s pitch=300ms react=592ms
night     2 A first=B exit=0 passed=111 failed=0 51.3s stars=541ms
night     2 B first=B exit=0 passed=111 failed=0 53.7s stars=492ms
explore   3 A first=A exit=0 passed=62 failed=0 48.2s pitch=381ms react=586ms
explore   3 B first=A exit=0 passed=62 failed=0 49.4s pitch=277ms react=703ms
night     3 A first=A exit=0 passed=111 failed=0 47.6s stars=516ms
night     3 B first=A exit=0 passed=111 failed=0 49.8s stars=453ms
explore   4 A first=B exit=0 passed=62 failed=0 53.0s pitch=391ms react=644ms
explore   4 B first=B exit=0 passed=62 failed=0 54.8s pitch=675ms react=884ms
night     4 A first=B exit=0 passed=111 failed=0 47.7s stars=461ms
night     4 B first=B exit=0 passed=111 failed=0 51.5s stars=534ms
explore   5 A first=A exit=0 passed=62 failed=0 48.9s pitch=292ms react=538ms
explore   5 B first=A exit=0 passed=62 failed=0 49.0s pitch=296ms react=667ms
night     5 A first=A exit=0 passed=111 failed=0 50.9s stars=503ms
night     5 B first=A exit=0 passed=111 failed=0 49.4s stars=537ms
explore   6 A first=B exit=0 passed=62 failed=0 49.4s pitch=553ms react=923ms
explore   6 B first=B exit=0 passed=62 failed=0 47.9s pitch=323ms react=643ms
night     6 A first=B exit=0 passed=111 failed=0 51.0s stars=524ms
night     6 B first=B exit=0 passed=111 failed=0 50.8s stars=503ms
explore   7 A first=A exit=0 passed=62 failed=0 51.6s pitch=632ms react=530ms
explore   7 B first=A exit=0 passed=62 failed=0 50.3s pitch=297ms react=697ms
night     7 A first=A exit=0 passed=111 failed=0 50.1s stars=468ms
night     7 B first=A exit=0 passed=111 failed=0 49.6s stars=539ms
explore   8 A first=B exit=0 passed=62 failed=0 47.6s pitch=306ms react=693ms
explore   8 B first=B exit=0 passed=62 failed=0 48.9s pitch=390ms react=746ms
night     8 A first=B exit=0 passed=111 failed=0 50.3s stars=531ms
night     8 B first=B exit=0 passed=111 failed=0 50.3s stars=489ms
explore   9 A first=A exit=0 passed=62 failed=0 47.7s pitch=299ms react=833ms
explore   9 B first=A exit=0 passed=62 failed=0 45.3s pitch=264ms react=648ms
night     9 A first=A exit=0 passed=111 failed=0 50.7s stars=514ms
night     9 B first=A exit=1 passed=110 failed=1 48.2s stars=1142ms
explore  10 A first=B exit=0 passed=62 failed=0 52.5s pitch=490ms react=659ms
explore  10 B first=B exit=0 passed=62 failed=0 48.8s pitch=356ms react=511ms
night    10 A first=B exit=0 passed=111 failed=0 50.2s stars=472ms
night    10 B first=B exit=0 passed=111 failed=0 51.3s stars=472ms
explore  11 A first=A exit=0 passed=62 failed=0 49.1s pitch=361ms react=642ms
explore  11 B first=A exit=0 passed=62 failed=0 50.0s pitch=477ms react=731ms
night    11 A first=A exit=0 passed=111 failed=0 53.0s stars=448ms
night    11 B first=A exit=0 passed=111 failed=0 51.2s stars=492ms
```
