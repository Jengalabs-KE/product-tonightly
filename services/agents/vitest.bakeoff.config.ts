import { defineConfig } from 'vitest/config';

/**
 * Live bake-offs against real providers. Never part of `pnpm test`.
 * - `pnpm bakeoff` (repo root): the three free hosts, one by one (live.hosts.bakeoff.ts).
 * - `pnpm --filter @tonightly/agents bakeoff`: one provider from the environment (live.bakeoff.ts).
 * Each script names its own file, so one does not start the other.
 */
export default defineConfig({
  test: {
    include: ['eval/bakeoff/live.bakeoff.ts', 'eval/bakeoff/live.hosts.bakeoff.ts'],
    environment: 'node',
    testTimeout: 60 * 60 * 1000,
  },
});
