# pxsize-run

Status: finished

Model and effort: sonnet, effort low.

Commit run on: 1b59547b02cf9fbaa6721623bb36c335af281fa5 (detached checkout of exactly that commit; working tree clean after the runs).

## What changed
No code. Only this file.

## Tests run

Set-up: `pnpm install --frozen-lockfile` (Node 22.24.0, pnpm 12.23.0), then
`pnpm --filter './packages/*' --filter '@tonightly/web^...' --filter '@tonightly/agents^...' run build`: exit 0.

1. Whole web app, once, nothing beside it (`vitest run` in apps/web), exit 0:
```
 Test Files  248 passed (248)
      Tests  3292 passed (3292)
   Duration  72.67s
```
2. Build with the size check (`node scripts/first-screen-check.mjs --all`), exit 0, 67 rows marked ok:
```
ok   /plans/00000000-0000-4000-8000-000000000000: 258.4 KB of 300.0 KB
ok   /p/abcdefgh12: 289.0 KB of 300.0 KB
ok   /p/abcdefgh12/u/1: 287.1 KB of 300.0 KB
ok   /plans: 297.6 KB of 300.0 KB
Budget kept.
```
   - Plan page (/plans/<id>) first screen: **258.4 KB of 300 KB**. The shared-link page (/p/<code>) is 289.0 KB.
3. apps/web types (`tsc --noEmit`): exit 0, no messages.
4. apps/web lint (`eslint .`): exit 0, no messages.
5. services/agents, the two cost-map files (`vitest run test/cost-map.test.ts test/cost-map-check-script.test.ts`), exit 0:
```
 Test Files  2 passed (2)
      Tests  61 passed (61)
```

Red tests: none. Nothing was run a second time. No test is still running.

## Done when
- Every count line is in this file: yes.
- Pushed: yes, on this session's branch.
- No test runs any more: yes (no vitest or server process left).

## Known limits
- The repository's build tool (`turbo run build`) did not start the package manager in this container ("Exec format error": the downloaded pnpm 12.23.0 entry file has no interpreter line). The same package builds were run with `pnpm --filter ... run build` instead. No file was changed for this.
- The test run printed "Not implemented: navigation to another Document" notices; all tests passed.
- The size check uses a stand-in API with made-up replies, not real data.
- The assigned branch name does not follow the repository's branch naming rule; it was used because the brief allows pushing only to the assigned branch.

## What is left
Nothing for this run. Landing is the orchestrator's work.
