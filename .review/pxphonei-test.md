# pxphonei-test: phone app test runs

Commits: `752877e64` (with the change) and `a34668c06` (without it). No code and no test was changed.

## Result

Three test files run together, 40 times on each commit, taking turns, with all processors kept busy.

| Commit | Runs | Runs with a failure | Tests passed | Tests failed |
| --- | --- | --- | --- | --- |
| a34668c06 | 40 | 4 | 2796 | 4 |
| 752877e64 | 40 | 6 | 2794 | 6 |

## Failures per test

Each test ran 40 times on each commit.

| Test | File | a34668c06 failed | 752877e64 failed |
| --- | --- | --- | --- |
| L: a food need > whose save and whose removal both went unanswered is not called saved, and Done sends the full answer | lostAnswer.test.tsx | 3 of 40 | 1 of 40 |
| N: your name (v3 `signup-name`) > saves the first name and goes on to the taste pick | screens.test.tsx | 1 of 40 | 2 of 40 |
| F: three quick taps and the health-facts yes (v3 `taste-needs`, `health-consent`) > sign-up picked up again after a restart: adding a need keeps the allergy saved before, and shows it ticked | screens.test.tsx | 0 of 40 | 3 of 40 |
| M: place page > M3-13: ratings, Report and Claim answer a press | premium.test.tsx | 0 of 40 | 0 of 40 |

All other tests in the three files passed in all 80 runs.

`M3-13` passed in all 80 runs, so there is no failing button to name.

## Every failure

Files: `lostAnswer.test.tsx` and `screens.test.tsx` are in `apps/mobile/src/features/onboarding/__tests__`; `premium.test.tsx` is in `apps/mobile/src/features/place/__tests__`.

### 752877e64, run 4, test L

- File: `lostAnswer.test.tsx`, line 24
- Full test name: `` a food need > whose save and whose removal both went unanswered is not called saved, and Done sends the full answer ``
- Time taken: 1927 ms
- Expected: length 2 (calls to `/me/sensitive`)
- Received: length 1
- Message: `expected [ { method: 'PUT', …(4) } ] to have a length of 2 but got 1`

### a34668c06, run 8, test L

- File: `lostAnswer.test.tsx`, line 24
- Full test name: `` a food need > whose save and whose removal both went unanswered is not called saved, and Done sends the full answer ``
- Time taken: 1765 ms
- Expected: length 2 (calls to `/me/sensitive`)
- Received: length 1
- Message: `expected [ { method: 'PUT', …(4) } ] to have a length of 2 but got 1`

### 752877e64, run 14, test N

- File: `screens.test.tsx`, line 302
- Full test name: `` your name (v3 `signup-name`) > saves the first name and goes on to the taste pick ``
- Time taken: 1140 ms
- Expected: a call with `'/taste'`
- Received: no call (number of calls: 0)

### 752877e64, run 19, test F

- File: `screens.test.tsx`, line 445
- Full test name: `` three quick taps and the health-facts yes (v3 `taste-needs`, `health-consent`) > sign-up picked up again after a restart: adding a need keeps the allergy saved before, and shows it ticked ``
- Time taken: 176 ms
- Expected:

```
{
  "allergies": [
    "shellfish",
  ],
  "faithRules": [
    "halal",
  ],
}
```

- Received:

```
{
  "allergies": [],
  "faithRules": [
    "halal",
  ],
}
```

- Message: `expected { allergies: [], …(9) } to match object { faithRules: [ 'halal' ], …(1) } (8 matching properties omitted from actual)`

### a34668c06, run 25, test N

- File: `screens.test.tsx`, line 302
- Full test name: `` your name (v3 `signup-name`) > saves the first name and goes on to the taste pick ``
- Time taken: 1104 ms
- Expected: a call with `'/taste'`
- Received: no call (number of calls: 0)

### a34668c06, run 34, test L

- File: `lostAnswer.test.tsx`, line 24
- Full test name: `` a food need > whose save and whose removal both went unanswered is not called saved, and Done sends the full answer ``
- Time taken: 1834 ms
- Expected: length 2 (calls to `/me/sensitive`)
- Received: length 1
- Message: `expected [ { method: 'PUT', …(4) } ] to have a length of 2 but got 1`

### a34668c06, run 35, test L

- File: `lostAnswer.test.tsx`, line 24
- Full test name: `` a food need > whose save and whose removal both went unanswered is not called saved, and Done sends the full answer ``
- Time taken: 2056 ms
- Expected: length 2 (calls to `/me/sensitive`)
- Received: length 1
- Message: `expected [ { method: 'PUT', …(4) } ] to have a length of 2 but got 1`

### 752877e64, run 36, test F

- File: `screens.test.tsx`, line 445
- Full test name: `` three quick taps and the health-facts yes (v3 `taste-needs`, `health-consent`) > sign-up picked up again after a restart: adding a need keeps the allergy saved before, and shows it ticked ``
- Time taken: 387 ms
- Expected:

```
{
  "allergies": [
    "shellfish",
  ],
  "faithRules": [
    "halal",
  ],
}
```

- Received:

```
{
  "allergies": [],
  "faithRules": [
    "halal",
  ],
}
```

- Message: `expected { allergies: [], …(9) } to match object { faithRules: [ 'halal' ], …(1) } (8 matching properties omitted from actual)`

### 752877e64, run 37, test N

- File: `screens.test.tsx`, line 302
- Full test name: `` your name (v3 `signup-name`) > saves the first name and goes on to the taste pick ``
- Time taken: 1155 ms
- Expected: a call with `'/taste'`
- Received: no call (number of calls: 0)

### 752877e64, run 40, test F

- File: `screens.test.tsx`, line 445
- Full test name: `` three quick taps and the health-facts yes (v3 `taste-needs`, `health-consent`) > sign-up picked up again after a restart: adding a need keeps the allergy saved before, and shows it ticked ``
- Time taken: 278 ms
- Expected:

```
{
  "allergies": [
    "shellfish",
  ],
  "faithRules": [
    "halal",
  ],
}
```

- Received:

```
{
  "allergies": [],
  "faithRules": [
    "halal",
  ],
}
```

- Message: `expected { allergies: [], …(9) } to match object { faithRules: [ 'halal' ], …(1) } (8 matching properties omitted from actual)`

The runner shortens some received values: the one call in test L, and the 8 matching properties in test F, are not printed. The page dump that follows some messages is left out.

Line 24 in test L is inside the `sent` helper. The expected length of 2 matches the wait on line 57.

## What this does and does not show

- Tests L and N failed on both commits. Test F failed only on 752877e64 (3 of 40, against 0 of 40).
- The change edits `apps/mobile/src/features/onboarding/Layout.tsx`. The two failing test files do not import it or name it: they render the screens through their own harness. That was checked by searching the files, not by tracing every import.
- Totals are 4 failures on a34668c06 and 6 on 752877e64. A difference this small in 40 runs a side does not show that the change has an effect.
- The `M3-13` failure seen once in the earlier 10-run set did not occur here. That set ran four files; this one ran three, so the two are not the same conditions.
- The test files `lostAnswer.test.tsx` and `screens.test.tsx` are the same on both commits.

## How it was run

- One machine, 4 processors, Node 22.24.0, Vitest 5.1.2. Two separate checkouts.
- Shared packages were built first in each checkout: `pnpm --filter '@tonightly/mobile^...' run build`.
- In each checkout, from `apps/mobile`: `vitest run` with the three file paths.
- Load: one separate process with 4 busy threads, running for all 80 runs, then stopped by its process id. Its average processor share, read after each run, was 247% to 278% of 400%.
- The runs took turns: a34668c06 run 1, 752877e64 run 1, a34668c06 run 2, and so on.
- A result collector kept outside the repository recorded each failure.

## Every run

```
a34668c06 run 1 secs=69 load=278% | Test Files 3 passed (3);Tests 70 passed (70);
752877e64 run 1 secs=73 load=277% | Test Files 3 passed (3);Tests 70 passed (70);
a34668c06 run 2 secs=30 load=270% | Test Files 3 passed (3);Tests 70 passed (70);
752877e64 run 2 secs=45 load=264% | Test Files 3 passed (3);Tests 70 passed (70);
a34668c06 run 3 secs=34 load=262% | Test Files 3 passed (3);Tests 70 passed (70);
752877e64 run 3 secs=32 load=259% | Test Files 3 passed (3);Tests 70 passed (70);
a34668c06 run 4 secs=29 load=258% | Test Files 3 passed (3);Tests 70 passed (70);
752877e64 run 4 secs=34 load=256% | Test Files 1 failed | 2 passed (3);Tests 1 failed | 69 passed (70);
a34668c06 run 5 secs=30 load=255% | Test Files 3 passed (3);Tests 70 passed (70);
752877e64 run 5 secs=32 load=254% | Test Files 3 passed (3);Tests 70 passed (70);
a34668c06 run 6 secs=30 load=254% | Test Files 3 passed (3);Tests 70 passed (70);
752877e64 run 6 secs=28 load=253% | Test Files 3 passed (3);Tests 70 passed (70);
a34668c06 run 7 secs=30 load=252% | Test Files 3 passed (3);Tests 70 passed (70);
752877e64 run 7 secs=30 load=252% | Test Files 3 passed (3);Tests 70 passed (70);
a34668c06 run 8 secs=28 load=251% | Test Files 1 failed | 2 passed (3);Tests 1 failed | 69 passed (70);
752877e64 run 8 secs=28 load=251% | Test Files 3 passed (3);Tests 70 passed (70);
a34668c06 run 9 secs=31 load=250% | Test Files 3 passed (3);Tests 70 passed (70);
752877e64 run 9 secs=38 load=250% | Test Files 3 passed (3);Tests 70 passed (70);
a34668c06 run 10 secs=31 load=250% | Test Files 3 passed (3);Tests 70 passed (70);
752877e64 run 10 secs=28 load=249% | Test Files 3 passed (3);Tests 70 passed (70);
a34668c06 run 11 secs=33 load=249% | Test Files 3 passed (3);Tests 70 passed (70);
752877e64 run 11 secs=30 load=249% | Test Files 3 passed (3);Tests 70 passed (70);
a34668c06 run 12 secs=34 load=249% | Test Files 3 passed (3);Tests 70 passed (70);
752877e64 run 12 secs=30 load=249% | Test Files 3 passed (3);Tests 70 passed (70);
a34668c06 run 13 secs=30 load=249% | Test Files 3 passed (3);Tests 70 passed (70);
752877e64 run 13 secs=31 load=248% | Test Files 3 passed (3);Tests 70 passed (70);
a34668c06 run 14 secs=29 load=248% | Test Files 3 passed (3);Tests 70 passed (70);
752877e64 run 14 secs=35 load=248% | Test Files 1 failed | 2 passed (3);Tests 1 failed | 69 passed (70);
a34668c06 run 15 secs=30 load=248% | Test Files 3 passed (3);Tests 70 passed (70);
752877e64 run 15 secs=31 load=248% | Test Files 3 passed (3);Tests 70 passed (70);
a34668c06 run 16 secs=29 load=248% | Test Files 3 passed (3);Tests 70 passed (70);
752877e64 run 16 secs=28 load=248% | Test Files 3 passed (3);Tests 70 passed (70);
a34668c06 run 17 secs=27 load=248% | Test Files 3 passed (3);Tests 70 passed (70);
752877e64 run 17 secs=29 load=248% | Test Files 3 passed (3);Tests 70 passed (70);
a34668c06 run 18 secs=29 load=248% | Test Files 3 passed (3);Tests 70 passed (70);
752877e64 run 18 secs=30 load=248% | Test Files 3 passed (3);Tests 70 passed (70);
a34668c06 run 19 secs=28 load=248% | Test Files 3 passed (3);Tests 70 passed (70);
752877e64 run 19 secs=27 load=248% | Test Files 1 failed | 2 passed (3);Tests 1 failed | 69 passed (70);
a34668c06 run 20 secs=34 load=248% | Test Files 3 passed (3);Tests 70 passed (70);
752877e64 run 20 secs=30 load=247% | Test Files 3 passed (3);Tests 70 passed (70);
a34668c06 run 21 secs=28 load=247% | Test Files 3 passed (3);Tests 70 passed (70);
752877e64 run 21 secs=28 load=247% | Test Files 3 passed (3);Tests 70 passed (70);
a34668c06 run 22 secs=29 load=247% | Test Files 3 passed (3);Tests 70 passed (70);
752877e64 run 22 secs=28 load=247% | Test Files 3 passed (3);Tests 70 passed (70);
a34668c06 run 23 secs=27 load=247% | Test Files 3 passed (3);Tests 70 passed (70);
752877e64 run 23 secs=29 load=247% | Test Files 3 passed (3);Tests 70 passed (70);
a34668c06 run 24 secs=27 load=247% | Test Files 3 passed (3);Tests 70 passed (70);
752877e64 run 24 secs=27 load=247% | Test Files 3 passed (3);Tests 70 passed (70);
a34668c06 run 25 secs=27 load=247% | Test Files 1 failed | 2 passed (3);Tests 1 failed | 69 passed (70);
752877e64 run 25 secs=29 load=247% | Test Files 3 passed (3);Tests 70 passed (70);
a34668c06 run 26 secs=33 load=247% | Test Files 3 passed (3);Tests 70 passed (70);
752877e64 run 26 secs=31 load=247% | Test Files 3 passed (3);Tests 70 passed (70);
a34668c06 run 27 secs=28 load=247% | Test Files 3 passed (3);Tests 70 passed (70);
752877e64 run 27 secs=28 load=247% | Test Files 3 passed (3);Tests 70 passed (70);
a34668c06 run 28 secs=26 load=247% | Test Files 3 passed (3);Tests 70 passed (70);
752877e64 run 28 secs=24 load=247% | Test Files 3 passed (3);Tests 70 passed (70);
a34668c06 run 29 secs=27 load=247% | Test Files 3 passed (3);Tests 70 passed (70);
752877e64 run 29 secs=30 load=247% | Test Files 3 passed (3);Tests 70 passed (70);
a34668c06 run 30 secs=25 load=247% | Test Files 3 passed (3);Tests 70 passed (70);
752877e64 run 30 secs=28 load=247% | Test Files 3 passed (3);Tests 70 passed (70);
a34668c06 run 31 secs=27 load=247% | Test Files 3 passed (3);Tests 70 passed (70);
752877e64 run 31 secs=27 load=247% | Test Files 3 passed (3);Tests 70 passed (70);
a34668c06 run 32 secs=29 load=247% | Test Files 3 passed (3);Tests 70 passed (70);
752877e64 run 32 secs=32 load=247% | Test Files 3 passed (3);Tests 70 passed (70);
a34668c06 run 33 secs=26 load=247% | Test Files 3 passed (3);Tests 70 passed (70);
752877e64 run 33 secs=29 load=247% | Test Files 3 passed (3);Tests 70 passed (70);
a34668c06 run 34 secs=30 load=247% | Test Files 1 failed | 2 passed (3);Tests 1 failed | 69 passed (70);
752877e64 run 34 secs=26 load=247% | Test Files 3 passed (3);Tests 70 passed (70);
a34668c06 run 35 secs=28 load=247% | Test Files 1 failed | 2 passed (3);Tests 1 failed | 69 passed (70);
752877e64 run 35 secs=26 load=247% | Test Files 3 passed (3);Tests 70 passed (70);
a34668c06 run 36 secs=25 load=247% | Test Files 3 passed (3);Tests 70 passed (70);
752877e64 run 36 secs=27 load=247% | Test Files 1 failed | 2 passed (3);Tests 1 failed | 69 passed (70);
a34668c06 run 37 secs=30 load=247% | Test Files 3 passed (3);Tests 70 passed (70);
752877e64 run 37 secs=31 load=247% | Test Files 1 failed | 2 passed (3);Tests 1 failed | 69 passed (70);
a34668c06 run 38 secs=28 load=247% | Test Files 3 passed (3);Tests 70 passed (70);
752877e64 run 38 secs=29 load=247% | Test Files 3 passed (3);Tests 70 passed (70);
a34668c06 run 39 secs=26 load=247% | Test Files 3 passed (3);Tests 70 passed (70);
752877e64 run 39 secs=24 load=247% | Test Files 3 passed (3);Tests 70 passed (70);
a34668c06 run 40 secs=26 load=247% | Test Files 3 passed (3);Tests 70 passed (70);
752877e64 run 40 secs=26 load=247% | Test Files 1 failed | 2 passed (3);Tests 1 failed | 69 passed (70);
```
