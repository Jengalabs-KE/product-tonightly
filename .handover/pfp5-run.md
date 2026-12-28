# pfp5-run: both whole test runs before the landing, and one test that was red once

Status: finished

Checked: `28321f669` (tip of `oracle/pfp5-land`). No code changed.

## Short answer

- Both whole runs are green. Phone app types and lint are clean.
- One test was red later, in a part that ran beside the repeated runs (point 2). It is counted as red.
- The test from point 3 passed 20 times of 20. Its failure message was reproduced on purpose by holding the test worker. The cause is the test's one-second clock. The app behaves.

## How it ran

- Model: the one set in the task brief (not named in this public file). Effort: medium.
- 4 cores, at most 4 workers. During the two whole runs only one part ran at a time and nothing else of mine.
- Shared packages built first: analytics, fixtures, geo, huddle-engine (`tsc`, all done). The other two the phone app uses have no build step.

## 1. Whole runs, each once, in parts (`vitest run --shard=i/N --maxWorkers=4`)

Phone app (`apps/mobile`):

```
part 1/4   Test Files  46 passed (46)    Tests  623 passed (623)
part 2/4   Test Files  46 passed (46)    Tests  695 passed (695)
part 3/4   Test Files  45 passed (45)    Tests  737 passed (737)
part 4/4   Test Files  45 passed (45)    Tests  745 passed | 2 skipped (747)
total      182 files; 2802 tests: 2800 passed, 2 skipped, 0 failed
```

`packages/ui-native`:

```
part 1/2   Test Files  16 passed (16)    Tests  780 passed (780)
part 2/2   Test Files  16 passed (16)    Tests  633 passed (633)
total      32 files; 1413 tests passed, 0 failed
```

The 2 skipped make pictures only (`plan/__tests__/sheet.test.tsx`, "shots"; off unless `SHOTS_HTML` is set).

Phone app types (`tsc --noEmit && tsc -p tsconfig.node.json`): exit 0, no output. Lint (`eslint .`): exit 0, no output.

## 2. Red tests

In the whole runs: none.

In a part run beside point 3, as load (part 3/4: `Test Files 1 failed | 44 passed (45)`, `Tests 1 failed | 736 passed (737)`):

- `apps/mobile/src/features/night/__tests__/screens.test.tsx` > "M3-15: the night answers a touch" > "a Square up row highlights and keeps its size" (1079 ms)
  `AssertionError: expected 'rgba(23, 24, 28, 0)' not to be 'rgba(23, 24, 28, 0)' // Object.is equality`

I did not run that file again. It passed in the whole run. It presses a row and waits for the highlight colour with the same one-second wait as point 3, and fails with the same message, so the same cause is very likely. I did not probe it on its own.

## 3. "a person to add is a row that answers and ticks"

Repeated runs of `premiumFeel.test.tsx` alone, unchanged:

```
alone, 10 runs                                Tests  30 passed (30), every run   (load 1.1 to 1.9)
beside another phone app part, 10 runs        Tests  30 passed (30), every run   (load 2.7 to 7.3)
parts run beside them    1/4: 623 passed;  2/4: 695 passed;  3/4: 1 failed, 736 passed (point 2)
```

**What it waits for.** It presses the row (mouse down), then `waitFor` gives the row's background colour one second of clock time to differ from what it was. The colour comes after the web press delay (50 ms) and then a frame of the fade.

**Measured with a throwaway test (deleted, not committed):**

```
press to first colour change, 30 goes, idle      min 56 ms, median 58 ms, max 62 ms; never changed: 0
worker held 1100 ms right after the press        FAILED: expected 'rgba(23, 24, 28, 0)' not to be 'rgba(23, 24, 28, 0)'
                                                 half a second later the colour was rgba(23, 24, 28, 0.07)
worker held 1100 ms after the press had landed   passed
worker held 600 ms right after the press         passed
```

**What makes it red.** If the worker gets no time for about a second just after the press (a busy machine), the one-second limit and the 50 ms press timer fall due together. The wait gives up before the fade has had a frame. The colour changes right after.

**Is the app at fault?** No. The press is taken and the highlight shows. The tick and the checked state happen on the click and do not depend on the colour (checked in the probe).

**Limits of this finding.** The test did not go red by itself here. The earlier hand-over (`pfp5-fix3.md`) does not paste its message, so I cannot prove that red was this one. It does say the colour wait, with two runs sharing the machine, which fits.

**Smallest change (not made):** give that one wait more time:

```ts
await waitFor(() => expect(row.style.backgroundColor).not.toBe(before), { timeout: 5000 });
```

It still waits for the right thing, the colour, and stops limiting it to one second. In the probe this passed with no hold, a 1100 ms hold and a 3000 ms hold. A hold near 5 s would still fail it. The test's own limit is 20 s.

The same shape is used by other press tests (in this file under M3-14, and in the night tests). Setting the wait once for the phone app (`configure({ asyncUtilTimeout: 5000 })` in `src/shell/__tests__/setup.ts`) would cover them all. That is a wider change and was not tried.

## Done when

- Counts of both whole runs are here: yes (point 1).
- Cause of point 3 shown, or "not found" with what was tried: shown by reproducing the message; not seen to happen by itself (limits above).
- No test runs any more: yes. Checked by process list; one dead `vitest-watchdog` entry, nothing running.

## Changed

This file only.

## Tests run

The two whole runs; `premiumFeel.test.tsx` 20 times; phone app parts 1/4 to 3/4 once more as load; the throwaway probe (two goes: `Tests 4 passed (4)`, `Tests 3 passed (3)`; its reds are caught and printed, as above); types and lint of the phone app.

## Known limits

- Not run: the two database tests of the phone app (`*.integration.test.ts`), other packages' tests, GitHub Actions.
- `packages/ui-native/src/ratings/ratings.test.tsx` and `src/buzz/buzz.test.tsx` are not picked up by the package's run (it takes `test/` only). They were not run, so the counts above do not cover them.
- All of this is the web rendering in jsdom, not a phone.
- `turbo` could not start `pnpm` on this machine ("Exec format error"), so the build used `pnpm --filter ... run build`.
- The branch this session was assigned does not follow the repository's branch naming rule (decision 146). I pushed only to it, as told.

## Left

- The test change above, if wanted.
- A row for the two test files that no run picks up.
