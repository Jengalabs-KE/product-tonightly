/**
 * A retry inside the model adapter never passes a budget. Stand-in hosts only: no network, no key.
 */
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { compatFromEnv } from "../../../../../../services/agents/src/model/config";
import { totalUsd } from "../agents";
import { paidStep } from "../paid";
import { setAskRuntime } from "../runtime";
import { askEnv, call, yesMember as member, seedTagged, type AskEnv } from "./helpers";

let env: AskEnv;

beforeAll(async () => {
  env = await askEnv();
});
afterAll(async () => {
  await env?.close();
});
afterEach(() => vi.unstubAllGlobals());

describe("a retry never passes a budget", () => {
  it("a stand-in host that fails twice then answers is charged for every request, and the cap holds", async () => {
    const m = await member(env);
    await env.rebuild();
    let requests = 0;
    vi.stubGlobal("fetch", (async () => {
      requests++;
      if (requests <= 2) return new Response(`busy, request ${requests}`, { status: 503 });
      return new Response(JSON.stringify({ choices: [{ message: { content: "{}" } }], usage: { prompt_tokens: 400, completion_tokens: 100 } }), { status: 200 });
    }) as typeof fetch);
    const model = compatFromEnv({ TILLY_MODEL_BASE_URL: "http://model.invalid/v1", TILLY_MODEL_SMALL: "made-up" });
    const estimate = env.rt.est.classify;
    const one = totalUsd(estimate);
    env.rt.limits = { ...env.rt.limits, monthlySpendUsd: one * 3.01 };
    let answered = 0;
    const step = () =>
      paidStep(env.rt, m.userId, "asks", estimate, async () => {
        const res = await model.complete({ task: "finder.classify", tier: "small", system: "s", prompt: "p", json: true, recordKey: "k" });
        answered = res.costUsd;
        return { value: res.text, actual: [{ service: "tier_s" as const, usd: res.costUsd }] };
      });

    await expect(step()).rejects.toThrow("request 1");
    expect(requests).toBe(1);
    await expect(step()).rejects.toThrow("request 2");
    expect((await step()).ok).toBe(true);
    expect(requests).toBe(3);
    expect(await env.rt.usage.monthSpentUsd(m.userId)).toBeCloseTo(2 * one + answered, 5);

    expect(await step()).toEqual({ ok: false, why: "month" });
    expect(requests).toBe(3);
    expect(await env.rt.usage.monthSpentUsd(m.userId)).toBeLessThanOrEqual(one * 3.01);
  });

  it("a person who tries a failed Take draft again is charged each time, and the cap stops them", async () => {
    const m = await member(env);
    const [place] = await seedTagged(env, { area: "Kilimani", tag: "cocktail-bar", category: "drinks", n: 1 });
    let requests = 0;
    vi.stubGlobal("fetch", (async () => {
      requests++;
      throw new Error("connection dropped");
    }) as typeof fetch);
    // The real model adapter this time, so the whole path is tested.
    const rt = await setAskRuntime(env.deps, { env: { TILLY_MODEL_PROVIDER: "http", TILLY_MODEL_BASE_URL: "http://model.invalid/v1", TILLY_MODEL_API_KEY: "made-up", TILLY_MODEL_SMALL: "made-up" } });
    const one = totalUsd(rt.est.takeDraft);
    rt.limits = { ...rt.limits, monthlySpendUsd: one * 2.5 };
    const breaker = async () => Number((await env.admin.sql<{ usd: string | null }[]>`select sum(spend_micro_usd) as usd from public.budget_days where service = 'tier_s'`)[0]!.usd ?? 0) / 1e6;
    const before = await breaker();
    const checks: string[] = [];
    for (let i = 0; i < 5; i++) {
      const r = await call(env, { token: m.token }, "POST", "/ask/take-drafts", { placeId: place, text: "um the the cocktails were great" });
      expect(r.status).toBe(200);
      expect(r.json.text).toBe("The cocktails were great");
      checks.push((r.json.checks as string[])[0]!);
    }
    expect(requests).toBe(2);
    expect(checks.map((c) => /unavailable/.test(c))).toEqual([true, true, false, false, false]);
    expect(await rt.usage.monthSpentUsd(m.userId)).toBeCloseTo(2 * one, 5);
    expect((await breaker()) - before).toBeCloseTo(2 * one, 5);
    const runs = await env.admin.sql<{ cost: number }[]>`select cost_micro_usd::float8 as cost from public.agent_runs where user_id = ${m.userId} and agent = 'take_helper' order by cost desc`;
    expect(runs.map((r) => r.cost)).toEqual([one, one, 0, 0, 0].map((usd) => Math.round(usd * 1e6)));
  });
});
