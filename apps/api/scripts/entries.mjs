// What `node scripts/build.mjs` ships. `start` runs dist/server.js, so that file is the API with the
// notify drain (src/server-main.ts), not the bare src/server.ts. src/worker.ts keeps every other job.
export const ENTRIES = {
  server: "src/server-main.ts",
  worker: "src/worker.ts",
  // The command that makes, lists and cancels tester invite codes (docs/ops/TESTER-CODES.md).
  "tester-codes": "src/tester-codes.ts",
  // The one-time clean-up of older consent withdrawals (docs/ops/CONSENT-CLEANUP.md). Run by hand only.
  "consent-cleanup": "src/consent-cleanup.ts",
  // Loads or takes away the 12 made-up venues (docs/ops/MADE-UP-VENUES.md). Run by hand only.
  "made-up-venues": "src/made-up-venues.ts",
};
