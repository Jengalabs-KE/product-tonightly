Whole run green: no

# pfp5-lay-test

Tested commit: `7501a5ebf77cdd4a78b134606c4c3d87d67f1805` (origin/oracle/pfp5-layout), in a clean detached worktree.
Run date (UTC): 25 Dec 2026. Node v22.24.0, pnpm 12.23.0, 4 cores.

One test of 4060 failed, once, in a loaded run. Its file passed when run alone, on this commit and on the base.

## Still one commit on main

Yes. origin/main = `4db071e5586ac1cc5b19ad1801045ceae7fdb141`; `git merge-base` gives the same; 1 commit ahead. Checked again after the run.

## Build

`pnpm --filter '@tonightly/mobile^...' --filter '@tonightly/ui-native^...' run build`: huddle-engine, fixtures, geo, analytics all Done.
(The turbo build could not start pnpm here: `Exec format error (os error 8)`. 0 of 4 tasks ran.)

## Tests (four parts at the same time, `CI=true`, `--maxWorkers=1` each)

packages/ui-native:

     Test Files  30 passed (30)
          Tests  1401 passed (1401)

Phone, `--shard=1/3`:

     Test Files  59 passed (59)
          Tests  781 passed (781)

Phone, `--shard=2/3`:

     Test Files  1 failed | 57 passed (58)
          Tests  1 failed | 885 passed (886)

Phone, `--shard=3/3`:

     Test Files  58 passed (58)
          Tests  990 passed | 2 skipped (992)

Phone total: 175 files (174 passed, 1 failed); 2659 tests (2656 passed, 1 failed, 2 skipped).

## The failure

File: `apps/mobile/src/features/explore/__tests__/screens.test.tsx`
Test: `Place page > keeps the pitch warning private to the pitcher`
Line 643: `expect(await screen.findByTestId("start-new-plan")).toBeTruthy();`

- Expected: an element with `data-testid="start-new-plan"`, truthy.
- Received: no element. The lookup threw before the assertion:

      TestingLibraryElementError: Unable to find an element by: [data-testid="start-new-plan"]

The printed page dump that follows the error is left out; it is not a compared value.

The same file alone:

On `7501a5ebf`:

     Test Files  1 passed (1)
          Tests  62 passed (62)

On `4db071e55`:

     Test Files  1 passed (1)
          Tests  62 passed (62)

Reading (not proven): it looks like timing under load, since `findByTestId` waits 1 second by default. The commit changes no file under `features/explore`, but it does change shared sheet and UI code the page may use. It was not run again under load.

## Types (all at the same time)

- App, `tsc --noEmit`: exit 0, no output.
- App node config, `tsc -p tsconfig.node.json`: exit 0, no output.
- Kit, `tsc --noEmit`: exit 0, no output.

## Lint (changed files)

- App: `src/shell/RootLayout.tsx`, `src/shell/__tests__/sheetRoom.test.tsx`, `src/ui/__tests__/segmented.test.tsx`, `src/ui/index.tsx`: exit 0, no output.
- Kit: `src/v2/index.ts`, `src/v2/kit3.tsx`, `src/v2/sheetFrame.tsx`, `test/pfp5fix1.test.tsx`: exit 0, no output.
- The ninth changed file is a test snapshot; it is not linted.

The worktree had no changed or new files after the run.
