# pxshaky: phone app tests that go red on a busy machine

Status: finished. One test can still go red now and then, for a second cause (see "The red in the whole run").

- Model: the one set in the task brief (not named in this public file). Effort: medium.
- Start: `origin/oracle/pfp5-land2` (`0aa3865ff`). `origin/main` did not hold it yet.
- Code checked: `ad614b969`.

## What changed

- `apps/mobile/src/shell/__tests__/setup.ts`: `asyncUtilTimeout` is 5000 for the phone app (was the default 1000). Skipped where there is no window (the API test run uses the same file).
- `packages/ui-native/vitest.config.ts`: the package's run also takes `src/**/*.test.{ts,tsx}`.
- `docs/OPEN-ITEMS.md`: the two "pfp5 whole run" rows are out; one "pxshaky" row is in.

No app code, no assertion, no skip and no retry changed.

## Proof of the 5 seconds (throw-away copies, deleted)

One plan test ("a person to add is a row that answers and ticks") and one night test ("a Square up row highlights and keeps its size"). The test worker was held 1.1 s just after the press, while the wait was already running.

```
before the change        Tests  2 failed | 139 skipped (141)    expected 'rgba(23, 24, 28, 0)' not to be 'rgba(23, 24, 28, 0)'
after the change         Tests  2 passed | 139 skipped (141)
colour never changes     Tests  2 failed | 139 skipped (141)    same message, after about 5.3 s
(never pressed)
```

A hold placed before the wait starts stays green either way, as the one-second clock has not begun.

## Whole runs, in parts, nothing beside them

`packages/ui-native`:

```
part 1/2   Test Files  17 passed (17)    Tests  779 passed (779)
part 2/2   Test Files  17 passed (17)    Tests  654 passed (654)
total      34 files; 1433 passed, 0 failed (was 32 files and 1413: the two files add 20, all green)
```

Phone app (`apps/mobile`):

```
part 1/4   Test Files  46 passed (46)             Tests  623 passed (623)
part 2/4   Test Files  46 passed (46)             Tests  695 passed (695)
part 3/4   Test Files  1 failed | 44 passed (45)  Tests  1 failed | 736 passed (737)     first run
part 3/4   Test Files  45 passed (45)             Tests  737 passed (737)                run again
part 4/4   Test Files  45 passed (45)             Tests  745 passed | 2 skipped (747)
green parts, total: 182 files; 2802 tests: 2800 passed, 2 skipped
```

The 2 skipped make pictures only, as before.

## The red in the whole run

Night, "a Square up row highlights and keeps its size". It waited the full 5 seconds, so the time limit was not the cause.

Looked at with throw-away copies (deleted) and a temporary log in the kit's press code (put back):

- The row on screen is the same button the test picked up. The press handler is never called for the first press. A second press shows at once.
- The likely reason: the test can press a row that is on screen but not yet listening for presses.
- The same test repeated on a busy machine: 2 of 150 red, then 4 of 150 red. With `await act(async () => {})` before the press: 300 of 300 green.

Not fixed: the file is under `apps/mobile/src/features`, which this task must not touch. It is the row in `docs/OPEN-ITEMS.md`.

## Done when

- Whole phone app run green once each, in parts: yes, with part 3 green on its second run; the first run had the red above.
- Whole ui-native run green once, in parts: yes, first time.
- Count lines here: yes.
- Types and lint clean: yes, phone app (`tsc --noEmit`, `tsc -p tsconfig.node.json`, `eslint .`) and ui-native (`tsc --noEmit`, `eslint .`), all exit 0.
- No test runs any more: yes. Checked by process list; one dead `vitest-watchdog` entry, nothing running.

## Tests run

The runs above; the proof runs; `screens.test.tsx` 6 times alone (`Tests  111 passed (111)` each); phone app part 3/4 four more times with a probe in that one test (`Tests  737 passed (737)` each); the repeats of the one test named above; types and lint.

## Known limits

- Not run: the phone app's database tests (`*.integration.test.ts`), other packages' tests, GitHub Actions.
- A few test files set their own wait and keep it: `features/me/__tests__/harness.tsx` (4000, so its tests wait 4 s and not 5), and two shell tests (8000).
- All of this is the web rendering in jsdom, not a phone.
- The assigned branch does not follow the repository's branch naming rule (decision 146). Pushed only to it, as told.

## Left

- The one-line test change in the open items row, if wanted.
