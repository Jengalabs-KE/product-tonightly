/**
 * pwfix-pause: the console's pause switches stop Ask, Tilly's picks, the Take helper, voice notes and
 * reading, and people are told it is off for now. Made-up places and people only.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { classifyKey } from "../../../../../../services/agents/src/finder/classify";
import { signIn, tomorrowEvening, nairobi } from "../../../../test/helpers";
import { lift, pause } from "../../../../test/pause";
import { TillySubmissionReader } from "../reader";
import { ask, askEnv, call, m4a, yesMember as member, parse, seedTagged, type AskEnv } from "./helpers";

let env: AskEnv;
const SUSHI = "a cosy sushi place in Westlands";
const OFF = /off for now/;
let rooftops: string[] = [];

beforeAll(async () => {
  env = await askEnv();
  rooftops = await seedTagged(env, { area: "Westlands", tag: "rooftop", category: "drinks", n: 3 });
});
afterAll(async () => {
  await env?.close();
});
beforeEach(async () => {
  await env.rebuild({
    recordings: {
      [classifyKey(SUSHI)]: parse({ intent: "food", categories: ["food"], tags: ["sushi"], area: "Westlands" }),
      "review.draft:the cocktails were great": { reply: { text: "The cocktails were great.", scores: [], tags: [], personalData: [] } },
    },
  });
  await env.admin.sql`delete from public.budget_days`;
  await env.admin.sql`delete from public.rate_limits`;
});
afterEach(() => lift(env));

const EVERY = [["all", null], ["agent", "finder"], ["city", "nairobi"]] as const;
const n = async (rows: Promise<{ n: number }[]>) => (await rows)[0]!.n;

describe("Ask while staff have paused it", () => {
  it.each(EVERY)("%s %s: says it is off, reads and searches nothing, and counts nothing", async (scope, target) => {
    const m = await member(env);
    await pause(env, scope, target);
    const r = await ask(env, { token: m.token }, { text: SUSHI });
    expect(r.status).toBe(200);
    expect(r.lines.map((l) => l.type)).toEqual(["error"]);
    expect(r.lines[0].message).toMatch(OFF);
    expect(r.lines[0].message).not.toContain("Made-up reason");
    expect(env.model.calls).toHaveLength(0);
    expect(env.web.calls).toHaveLength(0);
    expect(await n(env.admin.sql`select count(*)::int as n from public.agent_runs where user_id = ${m.userId}`)).toBe(0);
    expect(await n(env.admin.sql`select count(*)::int as n from public.usage_counters where user_id = ${m.userId}`)).toBe(0);

    await lift(env);
    expect((await ask(env, { token: m.token }, { text: SUSHI })).lines.at(-1).type).toBe("answer");
  });

  it("another agent's pause does not stop it", async () => {
    const m = await member(env);
    await pause(env, "agent", "booking");
    expect((await ask(env, { token: m.token }, { text: "rooftop bar in Westlands" })).lines.at(-1).type).toBe("answer");
  });

  it("a voice note is not listened to and not kept", async () => {
    const m = await member(env);
    const up = await call(env, { token: m.token }, "POST", "/ask/voice-uploads", { contentType: "audio/mp4", bytes: 2_000, seconds: 3 });
    const path = up.json.voicePath as string;
    env.voice.files.set(path, { contentType: "audio/mp4", data: m4a(3) });
    await pause(env, "agent", "finder");
    const r = await ask(env, { token: m.token }, { mode: "voice", voicePath: path });
    expect(r.lines.at(-1)).toMatchObject({ type: "error", message: expect.stringMatching(OFF) });
    expect(env.voice.files.has(path)).toBe(false);
  });

  it("with only the reading of web pages paused, Ask answers from our places and says so", async () => {
    const m = await member(env);
    await pause(env, "agent", "extraction");
    const r = await ask(env, { token: m.token }, { text: SUSHI });
    expect(r.lines.at(-1).type).toBe("answer");
    expect(env.web.calls).toHaveLength(0);
    expect(JSON.stringify(r.lines.at(-1).answer)).toMatch(/Searching the web is off for now/);
  });
});

describe("the Take helper, voice notes and reading while paused", () => {
  it.each([["all", null], ["agent", "take_helper"]] as const)("%s %s: no draft is written", async (scope, target) => {
    const m = await member(env);
    await pause(env, scope, target);
    const r = await call(env, { token: m.token }, "POST", "/ask/take-drafts", { placeId: rooftops[0], text: "the cocktails were great" });
    expect(r.status).toBe(503);
    expect((r.json.error as { message: string }).message).toMatch(OFF);
    expect(env.model.calls).toHaveLength(0);
    await lift(env);
    expect((await call(env, { token: m.token }, "POST", "/ask/take-drafts", { placeId: rooftops[0], text: "the cocktails were great" })).status).toBe(200);
  });

  it("no voice note is taken in when everything is paused; with only Ask paused a Take's note still is", async () => {
    const m = await member(env);
    const up = () => call(env, { token: m.token }, "POST", "/ask/voice-uploads", { contentType: "audio/mp4", bytes: 2_000, seconds: 3 });
    await pause(env, "agent", "finder");
    expect((await up()).status).toBeLessThan(300);
    await pause(env, "all");
    const r = await up();
    expect(r.status).toBe(503);
    expect((r.json.error as { message: string }).message).toMatch(OFF);
  });

  it.each([["all", null], ["agent", "extraction"]] as const)("%s %s: a submission is not read, and the person fills in the form", async (scope, target) => {
    const reader = new TillySubmissionReader(env.deps);
    const input = { kind: "event" as const, text: "Made-up Jazz Night, Friday 8pm", city: { name: "Nairobi", timeZone: "Africa/Nairobi" }, now: new Date() };
    await pause(env, scope, target);
    expect(await reader.read(input)).toBeNull();
    expect(env.model.calls).toHaveLength(0);
    await lift(env);
    await reader.read(input);
    expect(env.model.calls.length).toBeGreaterThan(0);
  });
});

describe("Tilly's picks while paused", () => {
  it.each([["all", null], ["agent", "suggest"], ["city", "nairobi"]] as const)("%s %s: none is added to a plan", async (scope, target) => {
    const m = await member(env);
    const [area] = await env.admin.sql<{ id: string }[]>`select id from public.areas where name = 'Westlands' limit 1`;
    const { plan } = await m.client.call("createPlan", { body: { occasion: "drinks", areaId: area!.id, ...tomorrowEvening() } });
    await pause(env, scope, target);
    const r = await call(env, { token: m.token }, "POST", `/plans/${plan.id}/tilly-picks`, { trigger: "picks" });
    expect(r.json).toMatchObject({ kind: "off", message: expect.stringMatching(OFF) });
    expect(await n(env.admin.sql`select count(*)::int as n from public.pitches where plan_id = ${plan.id}`)).toBe(0);
    await lift(env);
    expect((await call(env, { token: m.token }, "POST", `/plans/${plan.id}/tilly-picks`, { trigger: "picks" })).json.kind).toBe("picked");
  });

  it.each([["all", null], ["agent", "suggest"]] as const)("%s %s: \"Let Tilly pick\" offers nothing, and an earlier offer makes no plan", async (scope, target) => {
    const m = await signIn(env);
    await env.admin.sql`update public.users set declared_18_plus = true where id = ${m.userId}`;
    const [area] = await env.admin.sql<{ id: string }[]>`select id from public.areas where name = 'Westlands' limit 1`;
    const body = { occasion: "drinks" as const, ...tomorrowEvening(), areaId: area!.id, cityId: await nairobi(env) };
    const offer = await m.client.call("tillyPick", { body });
    if (offer.kind !== "proposal") throw new Error(`expected an offer, got ${offer.kind}`);
    await pause(env, scope, target);
    expect(await m.client.call("tillyPick", { body })).toMatchObject({ kind: "nothing", message: expect.stringMatching(OFF) });
    expect(await m.client.call("confirmTillyPick", { body: { token: offer.token } })).toMatchObject({ kind: "nothing", message: expect.stringMatching(OFF) });
    expect(await n(env.admin.sql`select count(*)::int as n from public.plans where organiser_id = ${m.userId}`)).toBe(0);
    await lift(env);
    expect((await m.client.call("confirmTillyPick", { body: { token: offer.token } })).kind).toBe("created");
  });
});
