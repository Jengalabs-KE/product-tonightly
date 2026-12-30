/**
 * The speech-to-text booking and a host's minimum billed seconds. Stand-in hosts only: no network, no key.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { CompatSpeechToText } from "../../../../../../services/agents/src/live/stt";
import { setAskRuntime, type AskRuntime } from "../runtime";
import { transcribe } from "../stream";
import { MemoryVoiceStore } from "../voice";
import { askEnv, m4a, yesMember as member, type AskEnv } from "./helpers";

let env: AskEnv;

beforeAll(async () => {
  env = await askEnv();
});
afterAll(async () => {
  await env?.close();
});

describe("a host's minimum billed seconds is in the speech-to-text booking", () => {
  // Made up: US$ 0.006 a minute, billed as at least 10 seconds: one short note costs US$ 0.001.
  async function setup(monthlySpendUsd: number) {
    const m = await member(env);
    const voice = new MemoryVoiceStore();
    const bookedDuringCall: number[] = [];
    const held: { rt?: AskRuntime } = {};
    const stt = new CompatSpeechToText({
      baseUrl: "http://stt.invalid/v1",
      model: "made-up",
      pricePerMinute: 0.006,
      minBilledSeconds: 10,
      fetchImpl: (async () => {
        bookedDuringCall.push(await held.rt!.usage.monthSpentUsd(m.userId));
        return new Response(JSON.stringify({ text: "a rooftop bar", duration: 4 }), { status: 200 });
      }) as typeof fetch,
    });
    const rt = await setAskRuntime(env.deps, { env: { TILLY_STT_PRICE_PER_MIN: "0.006", TILLY_STT_MIN_SECONDS: "10" }, stt, voice });
    held.rt = rt;
    rt.limits = { ...rt.limits, monthlySpendUsd };
    const path = `${m.userId}/note.m4a`;
    voice.files.set(path, { contentType: "audio/mp4", data: m4a(4) });
    const heard = () => transcribe(rt, { user: { userId: m.userId } } as Parameters<typeof transcribe>[1], path, env.deps);
    return { m, rt, heard, bookedDuringCall };
  }

  it("books at least the minimum before the host is called, and reports it as the cost", async () => {
    const s = await setup(1);
    const r = await s.heard();
    expect(s.bookedDuringCall).toHaveLength(1);
    expect(s.bookedDuringCall[0]).toBeCloseTo(0.001, 6);
    expect(r.ok && r.costUsd).toBeCloseTo(0.001, 6);
  });

  it("does not call the host when the minimum would pass the month cap", async () => {
    const s = await setup(0.0007);
    const r = await s.heard();
    expect(r.ok).toBe(false);
    expect(s.bookedDuringCall).toHaveLength(0);
    expect(await s.rt.usage.monthSpentUsd(s.m.userId)).toBe(0);
  });
});
