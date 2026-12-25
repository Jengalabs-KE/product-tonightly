Caused by the commit: no

This rests on reading the code (part 4). The runs did not bring the failure back on either copy, so they neither show it nor rule it out by themselves. They also do not show that this one test is weak under load.

# pfp5-lay-tst2

A = `7501a5ebf` (origin/oracle/pfp5-layout). B = `4db071e55` (main). Two clean detached worktrees, shared packages built in each. 4 processors. No code, test, snapshot or time limit was changed. Run date (UTC): 25 Dec 2026.

## Runs and failures (measured)

| Run | A runs | A failed runs | B runs | B failed runs |
|---|---|---|---|---|
| explore `screens.test.tsx`, A and B side by side, plus 4 busy threads | 15 | 1 | 15 | 0 |
| phone `--shard=2/3`, one copy at a time, no added load | 1 | 1 | 1 | 0 |

| Failed test, by name | A | B |
|---|---|---|
| `Place page > keeps the pitch warning private to the pitcher` (the one asked about) | 0 | 0 |
| `Place page: Popular here and quick reactions (T31) > shows the dishes, each Take's dishes, and a tap reacts` (side by side, run 15) | 1 | 0 |
| `M3-15: the night answers a touch > the morning-after stars, with a selection tap` (shard 2/3) | 1 | 0 |

The load was one process with 4 busy threads, alive after each of the 15 pairs and stopped by its process id at the end. A did fail, so the run with twice the load was not done (the task asks for it only if neither fails).

The two shard 2/3 runs do not hold the same files. The commit adds test files, so the split moves: A has `shell/__tests__/sheetRoom.test.tsx` and B has `explore/v3/__tests__/exploreV3Back.test.tsx` instead (`vitest list --filesOnly`). Both hold the explore and night `screens.test.tsx` files. That is why A counts 886 and B 892.

## Count lines

Side by side, `vitest run src/features/explore/__tests__/screens.test.tsx --maxWorkers=1`, `CI=true`:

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

Shard 2/3 on A:

```
 Test Files  1 failed | 57 passed (58)
      Tests  1 failed | 885 passed (886)
```

Shard 2/3 on B:

```
 Test Files  58 passed (58)
      Tests  892 passed (892)
```

## Full errors

The printed page is left out of each; it is not a compared value.

### 1. A, side by side, run 15

```
 FAIL  src/features/explore/__tests__/screens.test.tsx > Place page: Popular here and quick reactions (T31) > shows the dishes, each Take's dishes, and a tap reacts
TestingLibraryElementError: Unable to find an element with the text: Yummy · 2. This could be because the text is broken up by multiple elements. In this case, you can provide a function for your text matcher to make your matcher more flexible.
[page print left out: made-up fixture page]
 ❯ waitForWrapper ../../node_modules/.pnpm/@testing-library+dom@10.4.2/node_modules/@testing-library/dom/dist/@testing-library/dom.esm.js:1127:27
    1125|   // create the error here so its stack trace is as close to the
    1126|   // calling code as possible
    1127|   const stackTraceError = new Error('STACK_TRACE_MESSAGE');
       |                           ^
    1128|   return getConfig().asyncWrapper(() => waitFor(callback, {
    1129|     stackTraceError,
 ❯ ../../node_modules/.pnpm/@testing-library+dom@10.4.2/node_modules/@testing-library/dom/dist/@testing-library/dom.esm.js:1207:12
 ❯ src/features/explore/__tests__/screens.test.tsx:772:18
```

### 2. A, shard 2/3

```
 FAIL  src/features/night/__tests__/screens.test.tsx > M3-15: the night answers a touch > the morning-after stars, with a selection tap
AssertionError: expected 1 to be close to 0.85, received difference is 0.15000000000000002, but expected 0.005
[page print left out: made-up fixture page]
 ❯ src/features/night/__tests__/screens.test.tsx:1508:39
    1506| async function answersTouch(el: HTMLElement, scales = true) {
    1507|   press(el);
    1508|   await waitFor(() => expect(dim(el)).toBeCloseTo(MOTION.pressOpacity,…
       |                                       ^
    1509|   expect(shrink(el)).toBeCloseTo(scales ? MOTION.pressScale : 1, 2);
    1510|   release(el);
 ❯ runWithExpensiveErrorDiagnosticsDisabled ../../node_modules/.pnpm/@testing-library+dom@10.4.2/node_modules/@testing-library/dom/dist/@testing-library/dom.esm.js:348:12
 ❯ checkCallback ../../node_modules/.pnpm/@testing-library+dom@10.4.2/node_modules/@testing-library/dom/dist/@testing-library/dom.esm.js:1088:24
 ❯ Timeout.checkRealTimersCallback ../../node_modules/.pnpm/@testing-library+dom@10.4.2/node_modules/@testing-library/dom/dist/@testing-library/dom.esm.js:1082:16
```

### The failure asked about

Not seen here. As recorded in `.review/pfp5-lay-test.md` (the whole-run review branch named in the task): line 643, `TestingLibraryElementError: Unable to find an element by: [data-testid="start-new-plan"]`.

## The wait and the changed code (read, not run)

**Which wait.** `explore/__tests__/screens.test.tsx:643`, `await screen.findByTestId("start-new-plan")`. It gives no time limit, so the library's 1,000 ms applies (neither setup file changes it). The wait before it, line 642 (`findByTestId("pitch")`), covers loading the place and the person's plans, and it had passed.

**What the click does.** `place/PlaceScreen.tsx:366` sets `sheet` to `"pitch"`. Line 375 opens `PitchSheet` (`place/sheets.tsx:93`). That draws the kit `Sheet` (`ui-native/src/v2/structure.tsx:191`), then `SheetFrame` and `Moving` (`ui-native/src/v2/sheetFrame.tsx:59` and `:92`). `start-new-plan` is at `sheets.tsx:146` and needs no data or timer of its own: it is drawn whenever nothing has been pitched yet. The one gate on the way is `SheetFrame` waiting one tick while an earlier sheet is still leaving (`sheetFrame.tsx:67`, `80-88`). The commit does not touch it.

**Changed code on this path.**

1. `sheetFrame.tsx:96-99` and `:269`: reads a context value and sets `paddingBottom`. The test renders without `RootLayout`, so the value is 0 and the padding stays the sheet's own 24. No state, effect or timer. It cannot hold the content back.
2. `apps/mobile/src/ui/index.tsx`, `Segmented` (on the page at `PlaceScreen.tsx:317`, so drawn again on the click): it now reads the window size, holds one width value and calls `tabColumns` (line 147). At font scale 1, which jsdom reports, `tabColumns` returns at once. `onLayout` (line 151) needs `ResizeObserver`, which the web library checks for and jsdom does not provide, so the width value is not set. The added work is a few simple operations per draw.

`NavBar`, the other changed part, is not used by the place page. `RootLayout` is not drawn by this test.

**Answer.** The changed code cannot stop the element from coming. It adds no wait, and the only added time is that small amount of drawing work, which is not a plausible cause of a 1,000 ms miss.

## The two other failures (read, not proven)

- **Popular here.** `place/ReviewsTab.tsx:219-223` hands rows the newest `react` through a ref that is updated in an effect. A second tap made as soon as "Yummy · 3" appears may still reach the old one, which asks to add the reaction again, so "Yummy · 2" never returns. That would be a race in code the commit does not change. The page does draw the changed `Segmented`. One failure in 15 runs against none in 15 cannot separate the two copies.
- **Morning-after stars.** A 1,000 ms wait for the pressed look (`night/__tests__/screens.test.tsx:1508`). `.handover/pxnight.md` already records this test as a timing flake on main's own code. The stars (`night/ui/parts.tsx:131-134`) use `Pressable`, which the commit does not change.

## Known limits

- The pitch test ran 16 times on A and 16 times on B here (15 paired, 1 in the shard) with no failure. A rare failure can easily miss that many runs.
- The first failure came with four suite parts running at once. The load here was two test runs and 4 busy threads.
