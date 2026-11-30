import { assertVectors, EMBEDDING_DIMS, type EmbedPurpose, type EmbeddingProvider } from "./provider.js";

/**
 * The model provider's embeddings endpoint, called over HTTP. Nothing is bought or signed up for
 * here: the founder sets EMBEDDINGS_URL, EMBEDDINGS_API_KEY and EMBEDDINGS_MODEL once a provider is
 * chosen (plan/07). The request is `{ model, input: string[], input_type, dimensions }` and the
 * answer `{ data: [{ embedding: number[] }] }` or `{ embeddings: number[][] }`; an adapter for any
 * other shape belongs here.
 */
export interface HttpEmbeddingOptions {
  url: string;
  apiKey: string;
  model: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

export class HttpEmbeddingProvider implements EmbeddingProvider {
  readonly model: string;
  readonly dims = EMBEDDING_DIMS;
  private readonly opts: HttpEmbeddingOptions;

  constructor(opts: HttpEmbeddingOptions) {
    if (!opts.url || !opts.apiKey || !opts.model) throw new Error("embeddings provider needs url, apiKey and model");
    this.opts = opts;
    this.model = opts.model;
  }

  static fromEnv(env: Record<string, string | undefined> = process.env): HttpEmbeddingProvider | null {
    const { EMBEDDINGS_URL: url, EMBEDDINGS_API_KEY: apiKey, EMBEDDINGS_MODEL: model } = env;
    return url && apiKey && model ? new HttpEmbeddingProvider({ url, apiKey, model }) : null;
  }

  async embed(texts: string[], purpose: EmbedPurpose): Promise<number[][]> {
    if (texts.length === 0) return [];
    const f = this.opts.fetchImpl ?? fetch;
    const res = await f(this.opts.url, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${this.opts.apiKey}` },
      body: JSON.stringify({ model: this.model, input: texts, input_type: purpose, dimensions: this.dims }),
      signal: AbortSignal.timeout(this.opts.timeoutMs ?? 10_000),
    });
    if (!res.ok) throw new Error(`embeddings provider answered ${res.status}`);
    const body = (await res.json()) as { data?: { embedding: number[] }[]; embeddings?: number[][] };
    const vectors = body.embeddings ?? body.data?.map((d) => d.embedding) ?? [];
    assertVectors(vectors, texts.length, this.dims);
    return vectors;
  }
}
