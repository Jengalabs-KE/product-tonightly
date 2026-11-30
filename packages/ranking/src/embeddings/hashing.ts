import { norm } from "../query.js";
import { EMBEDDING_DIMS, type EmbeddingProvider } from "./provider.js";

/**
 * A free, local, deterministic embedder: words, word pairs and letter trigrams hashed into 1024
 * numbers (feature hashing), then scaled to length 1. It catches shared words, plurals and small
 * typos, not meaning ("cosy" will not find "intimate"). It is the default for local work, tests and
 * staging until the bake-off picks a model. It is not a fallback for a real model: its vectors live in
 * another space, so search ignores query vectors whose model is not the stored one.
 */
export class HashingEmbedder implements EmbeddingProvider {
  readonly model = "hash-v1";
  readonly dims = EMBEDDING_DIMS;

  async embed(texts: string[]): Promise<number[][]> {
    return texts.map((t) => hashEmbed(t));
  }
}

function fnv1a(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

function stem(w: string): string {
  if (w.length > 5 && w.endsWith("ies")) return w.slice(0, -3) + "y";
  if (w.length > 4 && w.endsWith("es")) return w.slice(0, -2);
  if (w.length > 3 && w.endsWith("s") && !w.endsWith("ss")) return w.slice(0, -1);
  if (w.length > 6 && w.endsWith("ing")) return w.slice(0, -3);
  return w;
}

export function hashEmbed(text: string, dims = EMBEDDING_DIMS): number[] {
  const v = new Array<number>(dims).fill(0);
  const add = (feature: string, weight: number) => {
    const h = fnv1a(feature);
    v[h % dims]! += (h & 0x80000000 ? -1 : 1) * weight;
  };
  const words = norm(text).split(" ").filter((w) => w.length > 1).map(stem);
  for (let i = 0; i < words.length; i++) {
    const w = words[i]!;
    add(`w:${w}`, 1);
    if (i + 1 < words.length) add(`b:${w}_${words[i + 1]}`, 0.5);
    const padded = `^${w}$`;
    for (let j = 0; j + 3 <= padded.length; j++) add(`c:${padded.slice(j, j + 3)}`, 0.25);
  }
  const len = Math.sqrt(v.reduce((s, x) => s + x * x, 0));
  if (len === 0) {
    v[0] = 1;
    return v;
  }
  return v.map((x) => x / len);
}
