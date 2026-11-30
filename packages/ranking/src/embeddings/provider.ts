/**
 * Embeddings behind one interface, so the model can change after the bake-off without touching
 * search. The size is fixed at 1024 by the database columns (another size needs a migration).
 */
export const EMBEDDING_DIMS = 1024;

export type EmbedPurpose = "document" | "query";

export interface EmbeddingProvider {
  /** Stored with every vector; must match `search.embedding.model` in app_config. */
  readonly model: string;
  readonly dims: number;
  embed(texts: string[], purpose: EmbedPurpose): Promise<number[][]>;
}

export function assertVectors(vectors: number[][], count: number, dims = EMBEDDING_DIMS): void {
  if (vectors.length !== count) throw new Error(`embedding provider returned ${vectors.length} vectors for ${count} texts`);
  for (const v of vectors) {
    if (v.length !== dims) throw new Error(`embedding has ${v.length} numbers, expected ${dims}`);
    if (!v.every(Number.isFinite)) throw new Error("embedding has a number that is not finite");
  }
}
