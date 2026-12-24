import { describe, expect, it, vi } from "vitest";
import { createAnalytics } from "../src/client.js";
import { httpTransport, memoryTransport, type Transport } from "../src/transport.js";
import { TRACK_PATH } from "../src/contract.js";

const now = () => new Date("2027-02-05T12:00:00Z");
let n = 0;
const newId = () => `00000000-0000-4000-8000-${(++n).toString(16).padStart(12, "0")}`;

describe("createAnalytics", () => {
  it("sends typed events with the context and refs", async () => {
    const t = memoryTransport(now);
    const a = createAnalytics({ platform: "android", appVersion: "1.0.0", transport: t, now, newId, flushIntervalMs: 0 });
    a.setContext({ cityId: "11111111-1111-4111-8111-111111111111", screen: "plan/vote" });
    expect(a.track("swipe", { value: "in" }, { planId: "22222222-2222-4222-8222-222222222222" })).toBe(true);
    const res = await a.flush();
    expect(res).toMatchObject({ accepted: 1, rejected: 0 });
    expect(t.sent[0]).toMatchObject({ name: "swipe", platform: "android", screen: "plan/vote",
      plan_id: "22222222-2222-4222-8222-222222222222", properties: { value: "in" } });
    expect(t.sent[0]).not.toHaveProperty("user_id");
  });

  it("throws on a bad event in strict mode and drops it otherwise", () => {
    const t = memoryTransport(now);
    const strict = createAnalytics({ platform: "web", transport: t, now, newId, strict: true, flushIntervalMs: 0 });
    // @ts-expect-error: not a word in the plan
    expect(() => strict.track("swipe", { value: "hate" })).toThrow(/bad_property/);
    const onDrop = vi.fn();
    const lax = createAnalytics({ platform: "web", transport: t, now, newId, strict: false, onDrop, flushIntervalMs: 0 });
    // @ts-expect-error: not a property in the plan
    expect(lax.track("map_opened", { lat: -1.29 })).toBe(false);
    expect(onDrop).toHaveBeenCalledWith("unknown_property", expect.anything());
    expect(lax.pending()).toBe(0);
  });

  it("keeps events when a send fails and sends them later", async () => {
    let fail = true;
    const inner = memoryTransport(now);
    const t: Transport = { send: (b) => (fail ? Promise.reject(new Error("offline")) : inner.send(b)) };
    const a = createAnalytics({ platform: "ios", transport: t, now, newId, flushIntervalMs: 0 });
    a.track("app_opened", { cold_start: true });
    a.track("map_opened", {});
    expect(await a.flush()).toBeNull();
    expect(a.pending()).toBe(2);
    fail = false;
    expect(await a.flush()).toMatchObject({ accepted: 2 });
    expect(a.pending()).toBe(0);
  });

  it("caps the queue, dropping the oldest", () => {
    const t: Transport = { send: () => Promise.reject(new Error("offline")) };
    const onDrop = vi.fn();
    const a = createAnalytics({ platform: "ios", transport: t, now, newId, maxQueue: 3, batchSize: 50, onDrop, flushIntervalMs: 0 });
    for (let i = 0; i < 5; i++) a.track("map_opened", {});
    expect(a.pending()).toBe(3);
    expect(onDrop).toHaveBeenCalledTimes(2);
  });

  it("sends in batches of at most batchSize", async () => {
    const sizes: number[] = [];
    const inner = memoryTransport(now);
    const t: Transport = { send: (b) => (sizes.push(b.events.length), inner.send(b)) };
    const a = createAnalytics({ platform: "ios", transport: t, now, newId, batchSize: 4, maxQueue: 100, flushIntervalMs: 0 });
    for (let i = 0; i < 10; i++) a.track("map_opened", {});
    await a.flush();
    await a.flush();
    expect(inner.sent).toHaveLength(10);
    expect(Math.max(...sizes)).toBeLessThanOrEqual(4);
  });

  it("does nothing when disabled", () => {
    const t = memoryTransport(now);
    const a = createAnalytics({ platform: "ios", transport: t, now, newId, enabled: false });
    expect(a.track("map_opened", {})).toBe(false);
    expect(a.pending()).toBe(0);
  });

  it("restores saved events and drops ones that aged out", async () => {
    const t = memoryTransport(now);
    const fresh = { id: newId(), name: "map_opened" as const, occurred_at: "2027-02-05T10:00:00Z", platform: "ios" as const, properties: {} };
    const stale = { ...fresh, id: newId(), occurred_at: "2027-01-01T00:00:00Z" };
    const saved: unknown[] = [];
    const a = createAnalytics({ platform: "ios", transport: t, now, newId, flushIntervalMs: 0,
      storage: { load: () => [fresh, stale], save: (q) => void saved.push(q.length) } });
    expect(await a.flush()).toMatchObject({ accepted: 1 });
    expect(t.sent.map((e) => e.id)).toEqual([fresh.id]);
  });
});

describe("httpTransport", () => {
  it("posts to the events route with the session token", async () => {
    const f = vi.fn(async () => new Response(JSON.stringify({ accepted: 1, duplicates: 0, rejected: 0, reasons: {} }), { status: 200 }));
    const t = httpTransport({ baseUrl: "http://127.0.0.1:5185/", getAuthToken: () => "tok", fetch: f as unknown as typeof fetch });
    await t.send({ events: [] });
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(`http://127.0.0.1:5185${TRACK_PATH}`);
    expect((init.headers as Record<string, string>).authorization).toBe("Bearer tok");
  });

  it("treats a refused batch as final and a server error as retry", async () => {
    const e = { id: newId(), name: "map_opened" as const, occurred_at: now().toISOString(), platform: "ios" as const, properties: {} };
    const t400 = httpTransport({ baseUrl: "http://x", fetch: (async () => new Response("", { status: 400 })) as unknown as typeof fetch });
    expect(await t400.send({ events: [e] })).toMatchObject({ rejected: 1 });
    const t500 = httpTransport({ baseUrl: "http://x", fetch: (async () => new Response("", { status: 503 })) as unknown as typeof fetch });
    await expect(t500.send({ events: [e] })).rejects.toThrow(/503/);
  });
});

describe("discard", () => {
  it("drops what is waiting, and a batch already on its way does not take newer events with it", async () => {
    let answer!: () => void;
    const sent: string[] = [];
    const a = createAnalytics({ platform: "ios", flushIntervalMs: 0, transport: { send: async ({ events }) => {
      sent.push(...events.map((e) => e.name));
      if (sent.length === 1) await new Promise<void>((r) => (answer = r));
      return { accepted: events.length, duplicates: 0, rejected: 0, reasons: {} };
    } } });
    a.track("consent_given", { type: "sensitive_profile" });
    const flushing = a.flush();
    await new Promise((r) => setTimeout(r, 0));
    a.discard();
    a.track("consent_declined", { type: "personalisation" });
    answer();
    await flushing;
    await a.flush();
    expect(sent).toEqual(["consent_given", "consent_declined"]);
    expect(a.pending()).toBe(0);
  });
});
