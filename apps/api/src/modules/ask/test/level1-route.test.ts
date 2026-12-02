/**
 * POST /ask with no model key (round 2 finding 1). Needs the Ask test database, so it runs on the
 * server with the other Ask database tests. No model recording is given: the rules path answers.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { fakeIp } from "../../../../test/helpers";
import { ask, askEnv, call, seedTagged, type AskEnv } from "./helpers";

let env: AskEnv;
const ROOFTOP = "rooftop bar in Westlands";

beforeAll(async () => {
  env = await askEnv({ liveWeb: false });
  await seedTagged(env, { area: "Westlands", tag: "rooftop", category: "drinks", n: 3 });
  await env.admin.sql`delete from public.budget_days`;
});
afterAll(async () => {
  await env?.close();
});

describe("POST /ask goes through askLevel1 (no model key)", () => {
  it("cards are hub records with a place link and a checked date; the model is never called and nothing is booked", async () => {
    const r = await ask(env, { ip: fakeIp(), deviceId: `dev-${crypto.randomUUID()}` }, { text: ROOFTOP });
    expect(r.status).toBe(200);
    const answer = (r.lines.at(-1) as { answer: { kind: string; options: { refId: string; title: string; sources: { url: string }[]; freshness: { checkedAt: string } }[] } }).answer;
    expect(answer.kind).toBe("options");
    expect(answer.options.length).toBeGreaterThan(0);
    for (const o of answer.options) {
      expect(o.refId).toMatch(/^[0-9a-f-]{36}$/);
      expect(o.sources[0]!.url).toMatch(/^\/places\/|^\/events\//);
      expect(Number.isNaN(Date.parse(o.freshness.checkedAt))).toBe(false);
    }
    expect(env.model.calls).toHaveLength(0);
    const rows = await env.admin.sql`select * from public.budget_days`;
    expect(rows).toHaveLength(0);
  });

  it("a visitor's 11th Ask gets the 10-a-day line, not 20", async () => {
    const ip = fakeIp();
    const deviceId = `dev-${crypto.randomUUID()}`;
    expect((await call(env, { ip }, "GET", "/ask/quota")).json).toMatchObject({ asksPerDay: 10 });
    for (let i = 0; i < 10; i++) await ask(env, { ip, deviceId }, { text: ROOFTOP });
    const last = await ask(env, { ip, deviceId }, { text: ROOFTOP });
    const a = (last.lines.at(-1) as { answer: { kind: string; message: string } }).answer;
    expect(a.kind).toBe("rate_limited");
    expect(a.message).toMatch(/10/);
    expect(a.message).not.toMatch(/20/);
  });
});
