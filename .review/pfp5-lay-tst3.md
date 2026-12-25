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
| explore | 22 | 1364 | 0 | 0 | 1364 | 1 | 1 |
| night | 22 | 2442 | 1 | 1 | 2442 | 2 | 2 |

## Times of the three tests in the pairs (ms)

| Test | A n | A median | A slowest | B n | B median | B slowest | A median against B |
|---|---|---|---|---|---|---|---|
| pitch | 22 | 395 | 632 | 22 | 373 | 675 | +5.8% |
| react | 22 | 622 | 923 | 22 | 646 | 1528 | -3.6% |
| stars | 22 | 470 | 541 | 22 | 492 | 1142 | -4.5% |

## Whole run times (seconds)

| File | A median | A slowest | B median | B slowest |
|---|---|---|---|---|
| explore | 49.2 | 55.0 | 49.0 | 54.8 |
| night | 50.2 | 53.0 | 50.3 | 53.7 |

## Every failure in the pairs

| File | Pair | Side | Test | Error (first line) |
|---|---|---|---|---|
| night | 1 | B | M3-15: the night answers a touch action tiles, with no haptic; under Reduce Motion they dim and do not shrink | AssertionError: expected 1 to be close to 0.85, received difference is 0.15000000000000002, but expected 0.005 |
| night | 9 | B | M3-15: the night answers a touch the morning-after stars, with a selection tap | AssertionError: expected 1 to be close to 0.85, received difference is 0.15000000000000002, but expected 0.005 |
| night | 12 | A | M3-15: the night answers a touch a Square up row highlights and keeps its size | AssertionError: expected 'rgba(23, 24, 28, 0)' not to be 'rgba(23, 24, 28, 0)' // Object.is equality |
| explore | 18 | B | Place page: Popular here and quick reactions (T31) shows the dishes, each Take's dishes, and a tap reacts | Error: Unable to find an element with the text: Yummy · 2. This could be because the text is broken up by multiple elements. In this case, you can provide a function for your text matcher to make your matcher more flexible. |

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
explore  12 A first=B exit=0 passed=62 failed=0 49.5s pitch=240ms react=553ms
explore  12 B first=B exit=0 passed=62 failed=0 50.7s pitch=609ms react=939ms
night    12 A first=B exit=1 passed=110 failed=1 51.5s stars=464ms
night    12 B first=B exit=0 passed=111 failed=0 52.3s stars=523ms
explore  13 A first=A exit=0 passed=62 failed=0 47.7s pitch=399ms react=442ms
explore  13 B first=A exit=0 passed=62 failed=0 49.1s pitch=420ms react=567ms
night    13 A first=A exit=0 passed=111 failed=0 43.8s stars=462ms
night    13 B first=A exit=0 passed=111 failed=0 42.6s stars=412ms
explore  14 A first=B exit=0 passed=62 failed=0 44.0s pitch=237ms react=496ms
explore  14 B first=B exit=0 passed=62 failed=0 44.2s pitch=349ms react=530ms
night    14 A first=B exit=0 passed=111 failed=0 49.0s stars=457ms
night    14 B first=B exit=0 passed=111 failed=0 47.4s stars=527ms
explore  15 A first=A exit=0 passed=62 failed=0 46.1s pitch=417ms react=538ms
explore  15 B first=A exit=0 passed=62 failed=0 47.7s pitch=435ms react=481ms
night    15 A first=A exit=0 passed=111 failed=0 51.5s stars=510ms
night    15 B first=A exit=0 passed=111 failed=0 50.3s stars=474ms
explore  16 A first=B exit=0 passed=62 failed=0 48.2s pitch=285ms react=475ms
explore  16 B first=B exit=0 passed=62 failed=0 50.8s pitch=306ms react=544ms
night    16 A first=B exit=0 passed=111 failed=0 52.4s stars=501ms
night    16 B first=B exit=0 passed=111 failed=0 50.7s stars=424ms
explore  17 A first=A exit=0 passed=62 failed=0 47.6s pitch=259ms react=817ms
explore  17 B first=A exit=0 passed=62 failed=0 48.0s pitch=260ms react=922ms
night    17 A first=A exit=0 passed=111 failed=0 46.6s stars=446ms
night    17 B first=A exit=0 passed=111 failed=0 46.5s stars=531ms
explore  18 A first=B exit=0 passed=62 failed=0 44.5s pitch=451ms react=610ms
explore  18 B first=B exit=1 passed=61 failed=1 45.1s pitch=431ms react=1528ms
night    18 A first=B exit=0 passed=111 failed=0 43.6s stars=464ms
night    18 B first=B exit=0 passed=111 failed=0 45.8s stars=468ms
explore  19 A first=A exit=0 passed=62 failed=0 50.8s pitch=446ms react=465ms
explore  19 B first=A exit=0 passed=62 failed=0 47.3s pitch=354ms react=502ms
night    19 A first=A exit=0 passed=111 failed=0 47.2s stars=456ms
night    19 B first=A exit=0 passed=111 failed=0 46.1s stars=496ms
explore  20 A first=B exit=0 passed=62 failed=0 50.9s pitch=456ms react=721ms
explore  20 B first=B exit=0 passed=62 failed=0 53.2s pitch=431ms react=642ms
night    20 A first=B exit=0 passed=111 failed=0 52.9s stars=525ms
night    20 B first=B exit=0 passed=111 failed=0 50.9s stars=460ms
explore  21 A first=A exit=0 passed=62 failed=0 55.0s pitch=512ms react=779ms
explore  21 B first=A exit=0 passed=62 failed=0 50.6s pitch=420ms react=780ms
night    21 A first=A exit=0 passed=111 failed=0 50.1s stars=457ms
night    21 B first=A exit=0 passed=111 failed=0 50.3s stars=498ms
explore  22 A first=B exit=0 passed=62 failed=0 50.8s pitch=421ms react=635ms
explore  22 B first=B exit=0 passed=62 failed=0 52.2s pitch=586ms react=525ms
night    22 A first=B exit=0 passed=111 failed=0 45.4s stars=453ms
night    22 B first=B exit=0 passed=111 failed=0 46.7s stars=451ms
```
