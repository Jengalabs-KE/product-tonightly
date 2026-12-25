Gate on A green: no; pairs: 2/60 against 3/60; no difference measured; whole runs in turn (three each): A 1 against B 2 failures; A is not failing more

# pfp5-lay-tst3

A = `7501a5ebf` (origin/oracle/pfp5-layout). B = `4db071e55` (main). Two clean copies, shared packages built in each. 4 processors. No code, test, snapshot or time limit was changed.

## Rule, written before the first pair

- "Slower or failing more" only if A has at least 5 failures more than B in the pairs, or its median time is more than 10% longer. Otherwise "no difference measured".
- A failure is one failed test in one run. A run that fails with no failed test counts as one.
- Median time is taken for each of the three tests by itself. Any one of them more than 10% longer on A counts. Whole run times are shown but do not decide.
- Pairs: whole files, `--maxWorkers=1`, `CI=true`, A and B started together, the first to start swapped every pair, one load process with 4 busy threads.

## Short answer

| Comparison | A | B | Result by the fixed rule |
|---|---|---|---|
| Gate, run once each, A first (not counted in any rule) | 2 failed tests | 0 | gate on A not green |
| Pairs: 30 of the explore file, 30 of the night file | 2 failures in 60 file runs | 3 in 60 | no difference measured |
| Median time of the three tests, A against B | pitch +0.8%, react -11.2%, stars -1.9% | | none is more than 10% longer |
| Whole runs in turn, three each | 1 failure | 2 | not failing more |
| Pairs of the two gate-failure files, 20 each (no rule) | 1 failure in 40 file runs | 1 in 40 | shown only |

What the runs also show:

- B (main) failed too, under load and without it. Apart from the settings test below, the tests that failed on A and on B in these runs were not the same ones.
- The settings test that failed in the gate on A (`Spending and travel ... saves a change`) failed once on B in the extra pairs, at the same line with the same message. It is not only A's.
- The search test that failed in the gate on A did not fail again (20 pairs, three whole runs of A).
- These numbers can show a large difference, not a small one. A test that fails once in fifty runs would not be settled by them.

## Changes to the task during the run (server orchestrator)

- The number of pairs was cut from 60 to 30 of each file on the server orchestrator's word, before all 60 had run. The rule is unchanged.
- Added: six whole phone runs in turn (B, A, B, A, B, A), because A had always gone first in the whole runs before and may have paid for cold caches.
- Added: 20 pairs each of the two files with gate failures, and a reading of whether those two tests draw a changed part.
- Rule for the whole runs, fixed before them: A is "failing more" only if its failures over its three runs are at least 3 more than B's over its three. The gate run is shown and not counted.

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

## Pairs: results (30 of each file)

| File | Pairs | A tests run | A failures | A failed runs | B tests run | B failures | B failed runs |
|---|---|---|---|---|---|---|---|
| explore | 30 | 1860 | 0 | 0 | 1860 | 1 | 1 |
| night | 30 | 3330 | 2 | 2 | 3330 | 2 | 2 |

## Times of the three tests in the pairs (ms)

| Test | A n | A median | A slowest | B n | B median | B slowest | A median against B |
|---|---|---|---|---|---|---|---|
| pitch | 30 | 400 | 632 | 30 | 397 | 675 | +0.8% |
| react | 30 | 569 | 923 | 30 | 641 | 1528 | -11.2% |
| stars | 30 | 464 | 541 | 30 | 473 | 1142 | -1.9% |

## Whole run times (seconds)

| File | A median | A slowest | B median | B slowest |
|---|---|---|---|---|
| explore | 48.0 | 55.0 | 48.0 | 54.8 |
| night | 47.7 | 53.0 | 48.8 | 53.7 |

## Every failure in the pairs

| File | Pair | Side | Test | Error (first line) |
|---|---|---|---|---|
| night | 1 | B | M3-15: the night answers a touch action tiles, with no haptic; under Reduce Motion they dim and do not shrink | AssertionError: expected 1 to be close to 0.85, received difference is 0.15000000000000002, but expected 0.005 |
| night | 9 | B | M3-15: the night answers a touch the morning-after stars, with a selection tap | AssertionError: expected 1 to be close to 0.85, received difference is 0.15000000000000002, but expected 0.005 |
| night | 12 | A | M3-15: the night answers a touch a Square up row highlights and keeps its size | AssertionError: expected 'rgba(23, 24, 28, 0)' not to be 'rgba(23, 24, 28, 0)' // Object.is equality |
| explore | 18 | B | Place page: Popular here and quick reactions (T31) shows the dishes, each Take's dishes, and a tap reacts | Error: Unable to find an element with the text: Yummy · 2. This could be because the text is broken up by multiple elements. In this case, you can provide a function for your text matcher to make your matcher more flexible. |
| night | 27 | A | directions and ride links open the venue's own place in the map and ride apps as plain links, and call no paid service | AssertionError: expected 'https://www.google.com/maps/dir/?api=…' to be 'https://www.google.com/maps/dir/?api=…' // Object.is equality |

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
explore  23 A first=A exit=0 passed=62 failed=0 44.3s pitch=473ms react=482ms
explore  23 B first=A exit=0 passed=62 failed=0 42.5s pitch=526ms react=640ms
night    23 A first=A exit=0 passed=111 failed=0 47.5s stars=464ms
night    23 B first=A exit=0 passed=111 failed=0 46.2s stars=457ms
explore  24 A first=B exit=0 passed=62 failed=0 46.4s pitch=426ms react=502ms
explore  24 B first=B exit=0 passed=62 failed=0 46.3s pitch=446ms react=787ms
night    24 A first=B exit=0 passed=111 failed=0 46.4s stars=461ms
night    24 B first=B exit=0 passed=111 failed=0 45.9s stars=453ms
explore  25 A first=A exit=0 passed=62 failed=0 43.5s pitch=396ms react=451ms
explore  25 B first=A exit=0 passed=62 failed=0 47.0s pitch=404ms react=454ms
night    25 A first=A exit=0 passed=111 failed=0 44.2s stars=451ms
night    25 B first=A exit=0 passed=111 failed=0 43.5s stars=418ms
explore  26 A first=B exit=0 passed=62 failed=0 41.4s pitch=401ms react=639ms
explore  26 B first=B exit=0 passed=62 failed=0 39.7s pitch=282ms react=609ms
night    26 A first=B exit=0 passed=111 failed=0 42.7s stars=459ms
night    26 B first=B exit=0 passed=111 failed=0 40.4s stars=449ms
explore  27 A first=A exit=0 passed=62 failed=0 42.3s pitch=431ms react=614ms
explore  27 B first=A exit=0 passed=62 failed=0 42.7s pitch=413ms react=557ms
night    27 A first=A exit=1 passed=110 failed=1 42.4s stars=461ms
night    27 B first=A exit=0 passed=111 failed=0 43.9s stars=460ms
explore  28 A first=B exit=0 passed=62 failed=0 42.2s pitch=312ms react=436ms
explore  28 B first=B exit=0 passed=62 failed=0 42.1s pitch=555ms react=614ms
night    28 A first=B exit=0 passed=111 failed=0 43.5s stars=496ms
night    28 B first=B exit=0 passed=111 failed=0 43.7s stars=457ms
explore  29 A first=A exit=0 passed=62 failed=0 42.6s pitch=419ms react=506ms
explore  29 B first=A exit=0 passed=62 failed=0 44.3s pitch=315ms react=618ms
night    29 A first=A exit=0 passed=111 failed=0 44.6s stars=460ms
night    29 B first=A exit=0 passed=111 failed=0 44.9s stars=454ms
explore  30 A first=B exit=0 passed=62 failed=0 45.0s pitch=307ms react=544ms
explore  30 B first=B exit=0 passed=62 failed=0 46.2s pitch=383ms react=666ms
night    30 A first=B exit=0 passed=111 failed=0 46.7s stars=474ms
night    30 B first=B exit=0 passed=111 failed=0 47.2s stars=467ms
```

## Whole phone runs in turn: B, A, B, A, B, A (six shards, two at a time, nothing beside them)

| Run | Copy | Shard | Exit | Seconds | Tests passed | Failed | Skipped |
|---|---|---|---|---|---|---|---|
| 1 | B | 1/6 | 0 | 81 | 310 | 0 | 0 |
| 1 | B | 2/6 | 0 | 99 | 464 | 0 | 0 |
| 1 | B | 3/6 | 0 | 94 | 439 | 0 | 0 |
| 1 | B | 4/6 | 0 | 113 | 453 | 0 | 0 |
| 1 | B | 5/6 | 0 | 98 | 543 | 0 | 2 |
| 1 | B | 6/6 | 0 | 92 | 434 | 0 | 0 |
| 2 | A | 1/6 | 0 | 92 | 311 | 0 | 0 |
| 2 | A | 2/6 | 0 | 106 | 470 | 0 | 0 |
| 2 | A | 3/6 | 0 | 97 | 436 | 0 | 0 |
| 2 | A | 4/6 | 0 | 114 | 450 | 0 | 0 |
| 2 | A | 5/6 | 0 | 101 | 543 | 0 | 2 |
| 2 | A | 6/6 | 1 | 99 | 446 | 1 | 0 |
| 3 | B | 1/6 | 0 | 85 | 310 | 0 | 0 |
| 3 | B | 2/6 | 0 | 104 | 464 | 0 | 0 |
| 3 | B | 3/6 | 0 | 103 | 439 | 0 | 0 |
| 3 | B | 4/6 | 0 | 121 | 453 | 0 | 0 |
| 3 | B | 5/6 | 0 | 105 | 543 | 0 | 2 |
| 3 | B | 6/6 | 0 | 100 | 434 | 0 | 0 |
| 4 | A | 1/6 | 0 | 88 | 311 | 0 | 0 |
| 4 | A | 2/6 | 0 | 103 | 470 | 0 | 0 |
| 4 | A | 3/6 | 0 | 91 | 436 | 0 | 0 |
| 4 | A | 4/6 | 0 | 107 | 450 | 0 | 0 |
| 4 | A | 5/6 | 0 | 103 | 543 | 0 | 2 |
| 4 | A | 6/6 | 0 | 102 | 447 | 0 | 0 |
| 5 | B | 1/6 | 1 | 87 | 309 | 1 | 0 |
| 5 | B | 2/6 | 0 | 107 | 464 | 0 | 0 |
| 5 | B | 3/6 | 0 | 98 | 439 | 0 | 0 |
| 5 | B | 4/6 | 1 | 116 | 452 | 1 | 0 |
| 5 | B | 5/6 | 0 | 97 | 543 | 0 | 2 |
| 5 | B | 6/6 | 0 | 92 | 434 | 0 | 0 |
| 6 | A | 1/6 | 0 | 84 | 311 | 0 | 0 |
| 6 | A | 2/6 | 0 | 100 | 470 | 0 | 0 |
| 6 | A | 3/6 | 0 | 90 | 436 | 0 | 0 |
| 6 | A | 4/6 | 0 | 106 | 450 | 0 | 0 |
| 6 | A | 5/6 | 0 | 95 | 543 | 0 | 2 |
| 6 | A | 6/6 | 0 | 92 | 447 | 0 | 0 |

Failures over the three runs of each: A 1, B 2.

### Every failed test in these six runs

- Run 2 (A, shard 6/6): `src/features/me/__tests__/screens.test.tsx` > `Settings and privacy > off then on brings WhatsApp back too, for one type and for all`: AssertionError: expected { push: true, whatsapp: true, …(1) } to match object { push: false, whatsapp: false }
- Run 5 (B, shard 1/6): `src/shell/__tests__/notTold.test.tsx` > `the crew hasn't been told > the sign-out question goes away when the crew is told after all`: AssertionError: expected <div class="css-view-g5y9jx" …(2)>…(3)</div> to be null
- Run 5 (B, shard 4/6): `src/features/onboarding/__tests__/pf27fix.test.tsx` > `major 2: a kept plan does not become two > Plans says it could not tell, then asks before making another`: Error: Unable to find an element with the text: It may already be in your plans. This could be because the text is broken up by multiple elements. In this case, you can provide a function for your text matcher to make your matcher more flexible.

## Pairs of the two files with gate failures (20 each, same load, start swapped)

| File | Pairs | A tests run | A failures | A median run s | A slowest | B tests run | B failures | B median run s | B slowest |
|---|---|---|---|---|---|---|---|---|---|
| `search/__tests__/premium.test.tsx` | 20 | 140 | 0 | 20.3 | 22.0 | 140 | 0 | 20.4 | 22.2 |
| `me/__tests__/screens.test.tsx` | 20 | 1280 | 1 | 27.9 | 32.2 | 1280 | 1 | 27.7 | 32.8 |

### Every failure in these pairs

- me/__tests__/screens.test.tsx, pair 16, A: `Take composer > a photo that was cleared before posting is the one marked, also with a failed one before it (pxbill)`: AssertionError: expected [ { method: 'POST', …(2) } ] to have a length of 2 but got 1
- me/__tests__/screens.test.tsx, pair 5, B: `Settings and privacy > Spending and travel shows what the account holds, and saves a change with no question about food`: AssertionError: expected { allergies: [], …(9) } to match object { maxSpendMinor: null, …(1) }

### Count lines

```
premium   1 A first=A passed=7 failed=0 17.8s
premium   1 B first=A passed=7 failed=0 19.0s
me        1 A first=A passed=64 failed=0 27.9s
me        1 B first=A passed=64 failed=0 26.0s
premium   2 A first=B passed=7 failed=0 20.3s
premium   2 B first=B passed=7 failed=0 21.1s
me        2 A first=B passed=64 failed=0 29.0s
me        2 B first=B passed=64 failed=0 29.4s
premium   3 A first=A passed=7 failed=0 20.8s
premium   3 B first=A passed=7 failed=0 20.1s
me        3 A first=A passed=64 failed=0 27.3s
me        3 B first=A passed=64 failed=0 26.6s
premium   4 A first=B passed=7 failed=0 19.2s
premium   4 B first=B passed=7 failed=0 19.4s
me        4 A first=B passed=64 failed=0 28.0s
me        4 B first=B passed=64 failed=0 27.6s
premium   5 A first=A passed=7 failed=0 20.5s
premium   5 B first=A passed=7 failed=0 20.2s
me        5 A first=A passed=64 failed=0 29.3s
me        5 B first=A passed=63 failed=1 32.5s
premium   6 A first=B passed=7 failed=0 21.9s
premium   6 B first=B passed=7 failed=0 22.1s
me        6 A first=B passed=64 failed=0 29.5s
me        6 B first=B passed=64 failed=0 28.9s
premium   7 A first=A passed=7 failed=0 20.9s
premium   7 B first=A passed=7 failed=0 22.2s
me        7 A first=A passed=64 failed=0 28.8s
me        7 B first=A passed=64 failed=0 28.1s
premium   8 A first=B passed=7 failed=0 21.7s
premium   8 B first=B passed=7 failed=0 20.6s
me        8 A first=B passed=64 failed=0 30.5s
me        8 B first=B passed=64 failed=0 32.3s
premium   9 A first=A passed=7 failed=0 21.1s
premium   9 B first=A passed=7 failed=0 22.2s
me        9 A first=A passed=64 failed=0 31.2s
me        9 B first=A passed=64 failed=0 32.8s
premium  10 A first=B passed=7 failed=0 19.7s
premium  10 B first=B passed=7 failed=0 20.8s
me       10 A first=B passed=64 failed=0 32.2s
me       10 B first=B passed=64 failed=0 28.2s
premium  11 A first=A passed=7 failed=0 19.4s
premium  11 B first=A passed=7 failed=0 20.7s
me       11 A first=A passed=64 failed=0 27.9s
me       11 B first=A passed=64 failed=0 26.5s
premium  12 A first=B passed=7 failed=0 18.8s
premium  12 B first=B passed=7 failed=0 18.5s
me       12 A first=B passed=64 failed=0 26.8s
me       12 B first=B passed=64 failed=0 26.1s
premium  13 A first=A passed=7 failed=0 19.0s
premium  13 B first=A passed=7 failed=0 18.9s
me       13 A first=A passed=64 failed=0 25.9s
me       13 B first=A passed=64 failed=0 25.6s
premium  14 A first=B passed=7 failed=0 22.0s
premium  14 B first=B passed=7 failed=0 22.2s
me       14 A first=B passed=64 failed=0 26.1s
me       14 B first=B passed=64 failed=0 26.3s
premium  15 A first=A passed=7 failed=0 19.2s
premium  15 B first=A passed=7 failed=0 19.2s
me       15 A first=A passed=64 failed=0 26.4s
me       15 B first=A passed=64 failed=0 26.0s
premium  16 A first=B passed=7 failed=0 20.7s
premium  16 B first=B passed=7 failed=0 20.0s
me       16 A first=B passed=63 failed=1 30.1s
me       16 B first=B passed=64 failed=0 26.7s
premium  17 A first=A passed=7 failed=0 19.7s
premium  17 B first=A passed=7 failed=0 18.7s
me       17 A first=A passed=64 failed=0 27.7s
me       17 B first=A passed=64 failed=0 26.7s
premium  18 A first=B passed=7 failed=0 19.6s
premium  18 B first=B passed=7 failed=0 20.6s
me       18 A first=B passed=64 failed=0 26.0s
me       18 B first=B passed=64 failed=0 28.6s
premium  19 A first=A passed=7 failed=0 21.3s
premium  19 B first=A passed=7 failed=0 20.5s
me       19 A first=A passed=64 failed=0 26.5s
me       19 B first=A passed=64 failed=0 27.8s
premium  20 A first=B passed=7 failed=0 20.3s
premium  20 B first=B passed=7 failed=0 20.3s
me       20 A first=B passed=64 failed=0 29.0s
me       20 B first=B passed=64 failed=0 30.1s
```

## Where each failure in the pairs and whole runs stopped

| Where | Test file and line |
|---|---|
| Pairs, night 1 (B) and 9 (B) | `night/__tests__/screens.test.tsx:1508` |
| Pairs, night 12 (A) | `night/__tests__/screens.test.tsx:1556` |
| Pairs, night 27 (A) | `night/__tests__/screens.test.tsx:790` |
| Pairs, explore 18 (B) | `explore/__tests__/screens.test.tsx:772` |
| Extra pairs, me 5 (B) | `me/__tests__/screens.test.tsx:633` |
| Extra pairs, me 16 (A): `a photo that was cleared before posting ...` (pxbill) | `me/__tests__/screens.test.tsx:273` |
| Whole run 2 (A) | `me/__tests__/screens.test.tsx:697` |
| Whole run 5 (B), shard 1 | `shell/__tests__/notTold.test.tsx:121` |
| Whole run 5 (B), shard 4 | `onboarding/__tests__/pf27fix.test.tsx:86` |

## Do the two gate-failure tests draw a changed part? (read, not run)

No. Neither test draws `Segmented`, `NavBar`, the sheet or `PhoneBottomProvider`. Paths are under `apps/mobile/src` unless they start with `packages/`; line numbers are those of A.

| Changed part | Search test (`features/search/__tests__/premium.test.tsx:106`) | Settings test (`features/me/__tests__/screens.test.tsx`, limits page, assertion at line 633) |
|---|---|---|
| `Segmented` (`ui/index.tsx:141`) | Not drawn. `features/search/SearchScreen.tsx:213` draws `SegmentedControl` from `packages/ui-native/src/components/Tabs.tsx:46`, another component that the change does not touch. | Not drawn. `features/me/kit.tsx:159-160` wraps it, but `features/settings/Limits.tsx` does not import that wrapper (line 14). |
| `NavBar` (`packages/ui-native/src/v2/kit3.tsx:279`) | Not drawn: not used in `SearchScreen.tsx`. | Not drawn. The limits page uses `PageHeader` (`features/me/ui.tsx:13`), its own row. |
| Sheet (`packages/ui-native/src/v2/sheetFrame.tsx:96-99`, `:269`) | Not drawn. The only sheet is `FiltersSheet` (`SearchScreen.tsx:269`, `:338`), shown after a press on `open-filters` (line 208). The test does not press it. | Not drawn. `Limits.tsx` draws no sheet. |
| `PhoneBottomProvider` (`shell/RootLayout.tsx:132`) | Not drawn: the test does not render `RootLayout`. The context stays 0. | Same. |

The changed files are still loaded as modules by both tests (`@/src/ui`, the kit's index). Loading is not drawing.
