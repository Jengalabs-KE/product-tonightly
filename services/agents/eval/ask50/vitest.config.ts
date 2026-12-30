import { defineConfig } from 'vitest/config';

/** `pnpm --filter @tonightly/agents ask50`: the 50 questions and the safety questions to Tilly. Never part of `pnpm test`. */
export default defineConfig({
  test: {
    include: ['eval/ask50/command.ask50.ts'],
    environment: 'node',
    testTimeout: 60 * 60 * 1000,
    disableConsoleIntercept: true,
  },
});
