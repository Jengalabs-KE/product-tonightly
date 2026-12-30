# pxtrue1-run

Status: running
Model and effort: sonnet, low
Commit under test: ac16815624227259c0d5d14afd71c6df66fca42a (detached checkout; `git rev-parse HEAD` confirmed)
Machine: cloud container, 4 cores, 15 GB, Node 22.24.0, pnpm 12.23.0

## Set-up
- `pnpm install --frozen-lockfile --config.strict-dep-builds=false`: exit 0.
- Shared packages: `turbo run build --filter='@tonightly/web^...' --filter='@tonightly/mobile^...' --filter='@tonightly/agents^...'`: `Tasks:    6 successful, 6 total`, exit 0.
  A first try through `pnpm turbo` ran 0 tasks (`Exec format error`: the machine's own pnpm setup); the second try called `node_modules/.bin/turbo` directly. No code or config changed.

## Part 1: whole phone app (apps/mobile, `vitest run`, alone), exit 0
```
 Test Files  204 passed (204)
      Tests  3404 passed | 2 skipped (3406)
   Duration  556.37s
```

## Part 2: whole web app (apps/web)
`vitest run`, exit 0:
```
 Test Files  244 passed (244)
      Tests  3259 passed (3259)
   Duration  71.16s
```
Build with size check (`node scripts/first-screen-check.mjs`, which builds and serves the app itself), exit 0:
```
First screens: 67 measured, 0 over 300.0 KB; biggest /plans/00000000-0000-4000-8000-000000000000 at 299.7 KB.
```
