/** Embed every document that needs it with the local hashing embedder (or the HTTP provider when configured). */
import { HashingEmbedder } from "../src/embeddings/hashing.js";
import { HttpEmbeddingProvider } from "../src/embeddings/http.js";
import { runEmbeddingJob } from "../src/embeddings/job.js";
import { connect } from "./db.js";

const db = await connect();
try {
  const provider = HttpEmbeddingProvider.fromEnv() ?? new HashingEmbedder();
  const t0 = Date.now();
  const res = await runEmbeddingJob(db, provider, { batch: 200 });
  console.log(JSON.stringify({ model: provider.model, ...res, seconds: (Date.now() - t0) / 1000 }));
} finally {
  await db.end();
}
