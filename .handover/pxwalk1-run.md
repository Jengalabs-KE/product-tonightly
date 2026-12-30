# pxwalk1-run

Status: finished

Run as: model sonnet, effort low.
Commit run on: 58fc73450effed8c13f040a568e637150389eed3 (origin/oracle/pxwalk1-land), in a separate checkout of exactly that commit. `git status` there was clean after the runs.

## What changed
Only this file. No code changed.

## Tests run (30 Dec 2026, 4 CPUs, one after the other, nothing beside them)

Set-up: `pnpm install --frozen-lockfile --config.strict-dep-builds=false`, then `pnpm turbo run build --filter='@tonightly/web^...'`
    Tasks:    4 successful, 4 total

Whole web app, `vitest run` in apps/web (exit 0)
     Test Files  252 passed (252)
          Tests  3339 passed (3339)
       Duration  81.48s
The log also printed "Not implemented: navigation to another Document" six times. No test failed on it.

Build with size check, `node scripts/first-screen-check.mjs` in apps/web (exit 0)
    First screens: 67 measured, 0 over 300.0 KB; biggest /activity at 297.6 KB.

Types, `tsc --noEmit` in apps/web: exit 0, no output.
Lint, `eslint .` in apps/web: exit 0, no output.

Cost-map, `vitest run test/cost-map.test.ts test/cost-map-check-script.test.ts` in services/agents (exit 0)
     Test Files  2 passed (2)
          Tests  61 passed (61)

Red tests: none. No file was run twice.

## Set-up fault seen (machine, not the code)
The first shared-package build ran no tasks: "unable to spawn child process: Exec format error (os error 8)" (0 successful, 4 total). The pinned package manager (12.23.0) had been fetched without its install step, so the file on the path was a placeholder. A link outside the repository to the same version's Linux binary was put first on PATH, and the build was run again: 4 of 4.

## Done when
- Every count line is in this file: yes.
- Pushed: yes, with this commit.
- No test still running: yes, the process list showed none.

## Known limits
- The size check uses a stand-in API and made-up data, as the script does by design.
- /activity is 2.4 KB under the 300 KB limit.
- Database tests and browser tests were not asked for and were not run.
- The assigned branch name does not follow the repository's branch naming rule; it was used because it is the one assigned.

## What is left
Nothing for this task.
