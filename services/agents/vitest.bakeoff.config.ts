import { defineConfig } from 'vitest/config';

/** Live bake-off against a real provider (`pnpm bakeoff`). Never part of `pnpm test`. */
export default defineConfig({
  test: {
    include: ['eval/bakeoff/live.bakeoff.ts'],
    environment: 'node',
    testTimeout: 60 * 60 * 1000,
  },
});
