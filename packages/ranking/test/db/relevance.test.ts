import type pg from "pg";
import { afterAll, beforeAll, expect, it } from "vitest";
import { runRelevance } from "../../bench/relevance.js";
import { CASES } from "../../bench/queries.js";
import { inTx, openDb } from "./setup.js";
import { HashingEmbedder } from "../../src/embeddings/hashing.js";
import { runEmbeddingJob } from "../../src/embeddings/job.js";

let db: pg.Client;
beforeAll(async () => {
  db = await openDb();
});
afterAll(async () => {
  await db.end();
});

it("has 50 queries across six groups", () => {
  expect(CASES).toHaveLength(50);
  expect(new Set(CASES.map((c) => c.group)).size).toBe(6);
});

it("every relevance query passes on text search", async () => {
  const rows = await runRelevance(db);
  const failed = rows.filter((r) => !r.pass).map((r) => `${r.q}: want ${r.want}, got ${r.got.join(" | ")}`);
  expect(failed).toEqual([]);
});

it("every relevance query still passes with the local embedder switched on", async () => {
  await inTx(db, async () => {
    await runEmbeddingJob(db, new HashingEmbedder(), { batch: 200 });
    const rows = await runRelevance(db, true);
    const failed = rows.filter((r) => !r.pass).map((r) => `${r.q}: want ${r.want}, got ${r.got.join(" | ")}`);
    expect(failed).toEqual([]);
  });
});
