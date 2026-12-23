import type { Queryable } from "../db.js";
import { assertVectors, type EmbeddingProvider } from "./provider.js";

export interface EmbeddingJobResult {
  embedded: Record<"place" | "event" | "taste", number>;
  skipped: number;
  batches: number;
  /** Rows written to ranking.taste_neighbours (For You's meaning lift). */
  tasteNeighbours?: number;
}

/**
 * One person at a time, holding the lock of their personalisation answer (the API's `latestConsent`
 * takes the same one). So a "no" waits for one person at most, and a list is never written back after
 * it. The lock is taken before the refresh reads the profile: a target list runs left to right.
 */
async function refreshTasteNeighbours(db: Queryable): Promise<number> {
  let total = 0;
  for (const p of (await db.query<{ id: string }>("select user_id as id from public.taste_profiles order by user_id")).rows) {
    const { rows } = await db.query<{ n: number }>(
      `select pg_advisory_xact_lock_shared(hashtext('personalisation:' || $1::text)) as locked,
              ranking.refresh_taste_neighbours($1::uuid, 100) as n`, [p.id]);
    total += Number(rows[0]?.n ?? 0);
  }
  return total;
}

/**
 * Embeds documents whose text changed (and taste profiles without a vector) in batches. The worker
 * runs it after `ranking.refresh_dirty()`; heavy first runs go at night (plan/05). A vector is only
 * stored if the text it was made from is still the document's text.
 */
export async function runEmbeddingJob(
  db: Queryable,
  provider: EmbeddingProvider,
  opts: { batch?: number; maxBatches?: number; kinds?: ("place" | "event" | "taste")[] } = {},
): Promise<EmbeddingJobResult> {
  const batch = Math.min(Math.max(opts.batch ?? 100, 1), 500);
  const maxBatches = opts.maxBatches ?? 1000;
  const result: EmbeddingJobResult = { embedded: { place: 0, event: 0, taste: 0 }, skipped: 0, batches: 0 };
  const settings = (await db.query<{ v: { model?: string } }>("select ranking.settings() -> 'embedding' as v")).rows[0]?.v;
  if (settings?.model !== provider.model) {
    throw new Error(`provider model ${provider.model} is not the model in use (${settings?.model ?? "none"}); change search.embedding first`);
  }
  for (const kind of opts.kinds ?? (["place", "event", "taste"] as const)) {
    for (let i = 0; i < maxBatches; i++) {
      const rows = (await db.query<{ id: string; text: string; text_hash: string }>(
        "select id, text, text_hash from ranking.embedding_backlog($1, $2)", [kind, batch])).rows;
      if (rows.length === 0) break;
      const vectors = await provider.embed(rows.map((r) => r.text), kind === "taste" ? "query" : "document");
      assertVectors(vectors, rows.length, provider.dims);
      const items = rows.map((r, k) => ({ id: r.id, text_hash: r.text_hash, embedding: vectors[k] }));
      const stored = Number((await db.query<{ n: number }>("select ranking.store_embeddings($1, $2, $3::jsonb) as n",
        [kind, provider.model, JSON.stringify(items)])).rows[0]?.n ?? 0);
      result.embedded[kind] += stored;
      result.skipped += rows.length - stored;
      result.batches++;
      if (stored === 0) break; // texts changed under us; the next run takes them
    }
  }
  // Each person's nearest places by taste vector, for For You (only when vectors changed).
  if (result.embedded.place + result.embedded.event + result.embedded.taste > 0) {
    result.tasteNeighbours = await refreshTasteNeighbours(db);
  }
  return result;
}
