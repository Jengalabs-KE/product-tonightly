import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ExpoPush, isExpoToken } from "../src/channels/expo";
import { RetryableError, type PushMessage } from "../src/channels/types";

const fixture = (name: string) => JSON.parse(readFileSync(new URL(`../fixtures/expo/${name}`, import.meta.url), "utf8")) as unknown;

interface Call {
  url: string;
  headers: Record<string, string>;
  body: unknown;
}
function fakeFetch(answers: { status?: number; json?: unknown; headers?: Record<string, string> }[] | ((body: unknown) => { status?: number; json?: unknown })) {
  const calls: Call[] = [];
  const fetch = async (url: string, init: { headers: Record<string, string>; body: string }) => {
    const body = JSON.parse(init.body) as unknown;
    calls.push({ url, headers: init.headers, body });
    const a = typeof answers === "function" ? answers(body) : answers[calls.length - 1] ?? { status: 500 };
    const h = (a as { headers?: Record<string, string> }).headers ?? {};
    return { status: a.status ?? 200, headers: { get: (n: string) => h[n] ?? null }, json: async () => a.json };
  };
  return { fetch, calls };
}

const msg = (to: string, extra: Partial<PushMessage> = {}): PushMessage => ({
  to,
  title: "It's on",
  body: "It's on: Tonight, 8pm at Saffron Yard.",
  data: { notificationId: "n1", url: "tonightly://plan/p1", type: "plan_locked" },
  channelId: "plans",
  priority: "high",
  ttl: 3600,
  ...extra,
});
const tok = (n: number) => `ExponentPushToken[fixtureToken${String(n).padStart(5, "0")}]`;

describe("Expo push adapter (no network: a fake fetch and hand-written answers)", () => {
  it("knows an Expo token", () => {
    expect(isExpoToken(tok(1))).toBe(true);
    expect(isExpoToken("ExpoPushToken[abcdefgh123]")).toBe(true);
    expect(isExpoToken("fcm:abc")).toBe(false);
    expect(isExpoToken("ExponentPushToken[]")).toBe(false);
  });

  it("sends in Expo's shape and maps each ticket in order", async () => {
    const { fetch, calls } = fakeFetch([{ json: fixture("send-mixed.json") }]);
    const expo = new ExpoPush({ fetch });
    const t = await expo.send([msg(tok(1)), msg(tok(2)), msg(tok(3))]);
    expect(t).toEqual([
      { status: "ok", id: "XXXXXXXX-XXXX-XXXX-XXXX-XXXXXXXXXXX1" },
      { status: "error", error: "DeviceNotRegistered", message: expect.stringContaining("not a registered") },
      { status: "error", error: "MessageRateExceeded", message: "Too many messages" },
    ]);
    expect(calls[0]!.url).toBe("https://exp.host/--/api/v2/push/send");
    expect(calls[0]!.headers["content-type"]).toBe("application/json");
    expect(calls[0]!.headers.authorization).toBeUndefined();
    expect((calls[0]!.body as unknown[])[0]).toEqual({
      to: tok(1), title: "It's on", body: "It's on: Tonight, 8pm at Saffron Yard.",
      data: { notificationId: "n1", url: "tonightly://plan/p1", type: "plan_locked" },
      sound: "default", priority: "high", channelId: "plans", ttl: 3600,
    });
  });

  it("sends the access token only when one is set", async () => {
    const { fetch, calls } = fakeFetch([{ json: { data: [{ status: "ok", id: "a" }] } }]);
    await new ExpoPush({ fetch, accessToken: "test-only-not-a-key" }).send([msg(tok(1))]);
    expect(calls[0]!.headers.authorization).toBe("Bearer test-only-not-a-key");
  });

  it("at most 100 messages a request", async () => {
    const { fetch, calls } = fakeFetch((body) => ({ json: { data: (body as unknown[]).map((_, i) => ({ status: "ok", id: `t${i}` })) } }));
    const t = await new ExpoPush({ fetch }).send(Array.from({ length: 250 }, (_, i) => msg(tok(i + 1))));
    expect(calls.map((c) => (c.body as unknown[]).length)).toEqual([100, 100, 50]);
    expect(t.every((x) => x.status === "ok")).toBe(true);
  });

  it("refuses a token that is not Expo's, and a message over 4 KB, without calling Expo", async () => {
    const { fetch, calls } = fakeFetch([]);
    const t = await new ExpoPush({ fetch }).send([msg("not-a-token"), msg(tok(1), { body: "x".repeat(5000) })]);
    expect(t).toEqual([
      { status: "error", error: "InvalidToken", message: "not an Expo push token" },
      { status: "error", error: "MessageTooBig", message: "over 4 KB" },
    ]);
    expect(calls).toHaveLength(0);
  });

  it("429 and 5xx are worth retrying, with Retry-After", async () => {
    const busy = new ExpoPush({ fetch: fakeFetch([{ status: 429, headers: { "retry-after": "30" } }]).fetch });
    await expect(busy.send([msg(tok(1))])).rejects.toMatchObject({ name: "RetryableError", retryAfterSeconds: 30 });
    const down = new ExpoPush({ fetch: fakeFetch([{ status: 503 }]).fetch });
    await expect(down.send([msg(tok(1))])).rejects.toBeInstanceOf(RetryableError);
  });

  it("an unreachable service is worth retrying", async () => {
    const expo = new ExpoPush({ fetch: async () => { throw new TypeError("fetch failed"); } });
    await expect(expo.send([msg(tok(1))])).rejects.toBeInstanceOf(RetryableError);
  });

  it("a refused request is not retried", async () => {
    const expo = new ExpoPush({ fetch: fakeFetch([{ status: 400, json: fixture("request-error.json") }]).fetch });
    const e = await expo.send([msg(tok(1))]).catch((x: unknown) => x);
    expect(e).toBeInstanceOf(Error);
    expect(e).not.toBeInstanceOf(RetryableError);
    expect(String(e)).toContain("PUSH_TOO_MANY_EXPERIENCE_IDS");
  });

  it("a ticket missing from the answer counts as an error", async () => {
    const { fetch } = fakeFetch([{ json: { data: [{ status: "ok", id: "a" }] } }]);
    const t = await new ExpoPush({ fetch }).send([msg(tok(1)), msg(tok(2))]);
    expect(t[1]).toMatchObject({ status: "error", error: "Unknown" });
  });

  it("receipts: ok, DeviceNotRegistered, MessageTooBig", async () => {
    const { fetch, calls } = fakeFetch([{ json: fixture("receipts-mixed.json") }]);
    const r = await new ExpoPush({ fetch }).receipts(["XXXXXXXX-XXXX-XXXX-XXXX-XXXXXXXXXXX1", "XXXXXXXX-XXXX-XXXX-XXXX-XXXXXXXXXXX2", "XXXXXXXX-XXXX-XXXX-XXXX-XXXXXXXXXXX3"]);
    expect(calls[0]!.url).toBe("https://exp.host/--/api/v2/push/getReceipts");
    expect(r["XXXXXXXX-XXXX-XXXX-XXXX-XXXXXXXXXXX1"]).toEqual({ status: "ok" });
    expect(r["XXXXXXXX-XXXX-XXXX-XXXX-XXXXXXXXXXX2"]).toMatchObject({ status: "error", error: "DeviceNotRegistered" });
    expect(r["XXXXXXXX-XXXX-XXXX-XXXX-XXXXXXXXXXX3"]).toMatchObject({ status: "error", error: "MessageTooBig" });
  });

  it("receipts in chunks of 300", async () => {
    const { fetch, calls } = fakeFetch(() => ({ json: { data: {} } }));
    await new ExpoPush({ fetch }).receipts(Array.from({ length: 700 }, (_, i) => `t${i}`));
    expect(calls.map((c) => (c.body as { ids: string[] }).ids.length)).toEqual([300, 300, 100]);
  });
});
