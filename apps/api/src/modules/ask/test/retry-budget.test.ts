/**
 * A retry inside the model adapter never passes a budget. Stand-in hosts only: no network, no key.
 */
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { compatFromEnv } from "../../../../../../services/agents/src/model/config";
import { totalUsd } from "../agents";
import { paidStep } from "../paid";
import { askEnv, member, type AskEnv } from "./helpers";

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
});
