import { defineConfig } from 'vitest/config';

/**
 * The weekly live evaluation (plan/03 section 6): every suite against the real model, under a hard
 * spend cap. Never part of `pnpm test`. Needs keys; see README "Weekly live run".
 */
export default defineConfig({
  test: {
    include: ['eval/live.run.ts'],
    environment: 'node',
    testTimeout: 60 * 60_000,
  },
});
