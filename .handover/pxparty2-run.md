# pxparty2-run

Status: finished
Model and effort: sonnet, low
Commit run: 62f5eddc16ff6251449d09b8e3657961890de81f (detached checkout of exactly that commit; `git status` clean after the runs)

## What changed
No code. Only this file.

## Tests run (count lines as printed)

1. Web app, `vitest run` in apps/web, once, with nothing beside it (exit 0):
```
 Test Files  241 passed (241)
      Tests  3245 passed (3245)
```

2. apps/web after it:
- `typecheck` (`tsc --noEmit`): exit 0
- `lint` (`eslint .`): exit 0
- `first-screen` (build with the size check): exit 0
```
First screens: 67 measured, 0 over 300.0 KB; biggest /plans/00000000-0000-4000-8000-000000000000 at 299.8 KB.
```

3. At the same time as 2:
- services/agents, `test/cost-map.test.ts` and `test/cost-map-check-script.test.ts` (exit 0):
```
 Test Files  2 passed (2)
      Tests  61 passed (61)
```
- apps/api, `test/parties`, on a newly built database (`Built tonightly_api_test from 170 migrations.`). It started while step 2 was running or just after; exit 0:
```
 Test Files  4 passed (4)
      Tests  56 passed (56)
```

No test is red in the counted runs.

## A run that does not count, kept for the record
The first web run was started before the shared packages were built (the package build had failed, see below). It ended red:
```
 Test Files  165 failed | 76 passed (241)
      Tests  22 failed | 1055 passed (1077)
exit 1
```
The errors read were package resolution errors, for example:
```
Error: Failed to resolve entry for package "@tonightly/ui-web". The package may have incorrect main/module/exports specified in its package.json.
```
The names of the 22 failed tests are not listed here. After the packages were built, the whole suite was run again (result 1 above).

## Set-up notes (nothing repaired, no file changed)
- `pnpm turbo run build` could not start its tasks here: `unable to spawn child process: Exec format error (os error 8)`. The shared packages were built with `pnpm --filter '@tonightly/web^...' --filter ... run build` instead (same build scripts).
- `pnpm db:start` failed once on the missing local Docker network. The network was made by hand with the same localhost-only option the script uses, then `pnpm db:start` succeeded.

## Done when
- Every count line is in this file: yes.
- Pushed: yes, with the commit that holds this file.
- No test runs any more: yes; the local database stack and Docker service started for this run are stopped.

## Known limits
- One run of each. Only the points asked for were run.
- Steps 2 and 3 overlapped only in part: the parties tests waited for the database stack to start.

## What is left
Nothing for this task.
