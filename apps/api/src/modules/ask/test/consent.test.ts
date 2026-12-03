/**
 * C-AI: the server refuses to use a model without a yes on record (docs/legal/07; Apple 5.1.2(i)).
 * Needs the Ask test database, so it runs on the server with the other Ask database tests.
 *
 * The model is a spy (`env.model.calls`, the fixture provider) and so is speech-to-text
 * (`env.stt.calls`). With no yes, a no or a withdrawal, neither is called, and the person still
 * gets an answer from our own listings (never an error screen).
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { classifyKey } from "../../../../../../services/agents/src/finder/classify";
import { fakeIp, tomorrowEvening } from "../../../../test/helpers";
import type { RecordingSet } from "../agents";
import { AI_OFF_NOTE, AI_OFF_PICKS, AI_OFF_SIGNED_OUT, AI_OFF_VOICE } from "../consent";
import { answerAi, ask, askEnv, call, m4a, member, parse, seedTagged, type AskEnv } from "./helpers";

let env: AskEnv;
const ROOFTOP = "rooftop bar in Westlands";
const SUSHI = "sushi in Westlands";
const RECORDED: RecordingSet = {
  [classifyKey(ROOFTOP)]: parse({ intent: "venue", categories: ["drinks"], tags: ["rooftop"], area: "Westlands" }),
  [classifyKey(SUSHI)]: parse({ intent: "food", categories: ["food"], tags: ["sushi"], area: "Westlands" }),
};

beforeAll(async () => {
  env = await askEnv({ liveWeb: false });
  await seedTagged(env, { area: "Westlands", tag: "rooftop", category: "drinks", n: 3 });
});
afterAll(async () => {
  await env?.close();
});
beforeEach(async () => {
  await env.rebuild({ recordings: RECORDED, liveWeb: false });
  await env.admin.sql`delete from public.budget_days`;
});

type Answer = { kind: string; notes?: string[]; options?: unknown[] };
const answerOf = (r: Awaited<ReturnType<typeof ask>>) => (r.lines.at(-1) as { type: string; answer: Answer }).answer;

describe("no yes on record: an Ask makes no model call", () => {
  it("a member who was never asked: answered from our listings, no model, nothing booked", async () => {
    const m = await member(env, { aiConsent: false });
    const r = await ask(env, { token: m.token }, { text: ROOFTOP });
    expect(r.status).toBe(200);
    expect(r.lines.at(-1)!.type).toBe("answer");
    const a = answerOf(r);
    expect(a.kind).toBe("options");
    expect(a.notes).toContain(AI_OFF_NOTE);
    expect(env.model.calls).toHaveLength(0);
    expect(await env.admin.sql`select * from public.budget_days`).toHaveLength(0);
  });

  it("a signed-out visitor (nowhere to record a yes): no model call either", async () => {
    const r = await ask(env, { ip: fakeIp(), deviceId: `dev-${crypto.randomUUID()}` }, { text: ROOFTOP });
    expect(r.status).toBe(200);
    expect(r.lines.at(-1)!.type).toBe("answer");
    expect(answerOf(r).notes).toContain(AI_OFF_SIGNED_OUT);
    expect(env.model.calls).toHaveLength(0);
  });

  it("a member who said no: no model call, a clear answer, no error", async () => {
    const m = await member(env, { aiConsent: false });
    await answerAi(env, m.userId, false);
    const r = await ask(env, { token: m.token }, { text: ROOFTOP });
    expect(r.lines.some((l) => l.type === "error")).toBe(false);
    expect(answerOf(r).notes).toContain(AI_OFF_NOTE);
    expect(env.model.calls).toHaveLength(0);
  });
});

describe("a yes switches the model on, and withdrawing switches it off again", () => {
  it("records the yes through the API; the next Ask uses the model once; after a withdrawal it does not", async () => {
    const m = await member(env, { aiConsent: false });
    const give = await call(env, { token: m.token }, "POST", "/me/consents", { type: "ai_chat", granted: true, wordingVersion: "c-ai-1", surface: "ios.ask" });
    expect(give.status).toBe(201);

    const yes = await ask(env, { token: m.token }, { text: ROOFTOP });
    expect(env.model.calls).toHaveLength(1);
    expect(answerOf(yes).notes ?? []).not.toContain(AI_OFF_NOTE);

    const withdraw = await call(env, { token: m.token }, "POST", "/me/consents", { type: "ai_chat", granted: false, wordingVersion: "c-ai-1", surface: "ios.settings" });
    expect(withdraw.status).toBe(201);
    const after = await ask(env, { token: m.token }, { text: SUSHI });
    expect(env.model.calls).toHaveLength(1); // still the one from before the withdrawal
    expect(after.lines.some((l) => l.type === "error")).toBe(false);
    expect(answerOf(after).notes).toContain(AI_OFF_NOTE);

    // Proof is append-only: the yes and the withdrawal are two rows, the newest wins.
    const rows = await env.admin.sql<{ granted: boolean }[]>`select granted from public.consents where user_id = ${m.userId} and type = 'ai_chat' order by at, created_at`;
    expect(rows.map((r) => r.granted)).toEqual([true, false]);
  });
});

describe("the other ways text or voice would reach a provider", () => {
  it("a voice Ask with no yes: the note is deleted unheard, the speech host is not called, the line is plain", async () => {
    const m = await member(env, { aiConsent: false });
    const up = await call(env, { token: m.token }, "POST", "/ask/voice-uploads", { contentType: "audio/mp4", bytes: 3, seconds: 4 });
    const path = up.json.voicePath as string;
    env.voice.files.set(path, { contentType: "audio/mp4", data: m4a(4) });
    const r = await ask(env, { token: m.token }, { mode: "voice", voicePath: path });
    expect(r.lines.at(-1)).toEqual({ type: "error", message: AI_OFF_VOICE });
    expect(env.stt.calls).toHaveLength(0);
    expect(env.model.calls).toHaveLength(0);
    expect(env.voice.files.has(path)).toBe(false);
  });

  it("the Take helper: text is cleaned with no model; a voice note is refused with consent_needed and deleted", async () => {
    const m = await member(env, { aiConsent: false });
    const [place] = await seedTagged(env, { area: "Kilimani", tag: "cocktail-bar", category: "drinks", n: 1 });
    const text = await call(env, { token: m.token }, "POST", "/ask/take-drafts", { placeId: place, text: "um the the cocktails were great" });
    expect(text.status).toBe(200);
    expect(text.json).toMatchObject({ text: "The cocktails were great", scores: [], checks: [expect.stringMatching(/AI is off/)] });
    expect(env.model.calls).toHaveLength(0);

    const up = await call(env, { token: m.token }, "POST", "/ask/voice-uploads", { contentType: "audio/mp4", bytes: 3, seconds: 4 });
    const path = up.json.voicePath as string;
    env.voice.files.set(path, { contentType: "audio/mp4", data: m4a(4) });
    const voice = await call(env, { token: m.token }, "POST", "/ask/take-drafts", { placeId: place, voicePath: path });
    expect(voice.status).toBe(403);
    expect(voice.json).toMatchObject({ error: { code: "consent_needed", message: AI_OFF_VOICE } });
    expect(env.stt.calls).toHaveLength(0);
    expect(env.voice.files.has(path)).toBe(false);
  });

  it("Tilly's picks: off, with a plain line, and no model call", async () => {
    const m = await member(env, { aiConsent: false });
    const [westlands] = await env.admin.sql<{ id: string }[]>`select id from public.areas where name = 'Westlands' limit 1`;
    const { plan } = await m.client.call("createPlan", { body: { occasion: "drinks", areaId: westlands!.id, ...tomorrowEvening() } });
    const r = await call(env, { token: m.token }, "POST", `/plans/${plan.id}/tilly-picks`, { trigger: "picks" });
    expect(r.status).toBe(200);
    expect(r.json).toEqual({ kind: "off", message: AI_OFF_PICKS });
    expect(env.model.calls).toHaveLength(0);
    expect(await env.admin.sql`select 1 from public.pitches where plan_id = ${plan.id} and by_tilly`).toHaveLength(0);
  });
});
