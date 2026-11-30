import { describe, expect, it } from "vitest";
import { HashingEmbedder, hashEmbed } from "../src/embeddings/hashing.js";
import { HttpEmbeddingProvider } from "../src/embeddings/http.js";

const cos = (a: number[], b: number[]) => a.reduce((s, x, i) => s + x * b[i]!, 0);

describe("HashingEmbedder", () => {
  it("gives 1024 numbers of length 1, the same every time", async () => {
    const [a, b] = await new HashingEmbedder().embed(["Rooftop bar in Westlands", "Rooftop bar in Westlands"]);
    expect(a).toHaveLength(1024);
    expect(Math.abs(cos(a!, a!) - 1)).toBeLessThan(1e-9);
    expect(a).toEqual(b);
  });
  it("puts shared words and small typos closer than unrelated text", () => {
    const q = hashEmbed("sushi restaurant");
    expect(cos(q, hashEmbed("Sushi bar, Japanese restaurant"))).toBeGreaterThan(cos(q, hashEmbed("Karaoke night with DJs")));
    expect(cos(hashEmbed("sushy"), hashEmbed("sushi"))).toBeGreaterThan(cos(hashEmbed("sushy"), hashEmbed("pizza")) + 0.1);
  });
  it("handles empty text", () => {
    expect(hashEmbed("")).toHaveLength(1024);
  });
});

describe("HttpEmbeddingProvider", () => {
  it("sends texts and reads vectors back", async () => {
    let sent: unknown;
    const fetchImpl = (async (_url: string, init: RequestInit) => {
      sent = JSON.parse(init.body as string);
      return new Response(JSON.stringify({ data: [{ embedding: new Array(1024).fill(0.01) }] }), { status: 200 });
    }) as unknown as typeof fetch;
    const p = new HttpEmbeddingProvider({ url: "https://embeddings.example.test", apiKey: "k", model: "m1", fetchImpl });
    const v = await p.embed(["hello"], "query");
    expect(v[0]).toHaveLength(1024);
    expect(sent).toMatchObject({ model: "m1", input: ["hello"], input_type: "query", dimensions: 1024 });
  });
  it("refuses a wrong size", async () => {
    const fetchImpl = (async () => new Response(JSON.stringify({ embeddings: [[1, 2, 3]] }), { status: 200 })) as unknown as typeof fetch;
    const p = new HttpEmbeddingProvider({ url: "https://embeddings.example.test", apiKey: "k", model: "m1", fetchImpl });
    await expect(p.embed(["x"], "document")).rejects.toThrow(/1024/);
  });
  it("is off unless all three settings are there", () => {
    expect(HttpEmbeddingProvider.fromEnv({ EMBEDDINGS_URL: "u" })).toBeNull();
  });
});
