// What `node scripts/build.mjs` ships. `start` runs dist/server.js, so that file is the API with the
// notify drain (src/server-main.ts), not the bare src/server.ts. src/worker.ts keeps every other job.
export const ENTRIES = {
  server: "src/server-main.ts",
  worker: "src/worker.ts",
};
