/**
 * No endpoint returns another member's private needs or vote (plan/04 B09 "Done").
 *
 * Amani sets private needs and a sensitive profile with values nobody else could guess, and votes
 * with anonymous voting on. Then every read endpoint is called as Brian (a member) and Chebet
 * (a web guest), before and after the lock, and every response is searched:
 *   - none of Amani's private values appear anywhere;
 *   - no object pairs Amani's ID with a vote value;
 *   - Amani's ID appears only where membership is public to the group (the member list, the time
 *     answers, the chat line she wrote).
 */
import { routes, type RouteName } from "@tonightly/contracts";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildApp } from "../../src/app";
import { mountRoutes, handler } from "../../src/lib/http";
import { Hono } from "hono";
import { passDeadline, seedEvent, seedPlaces, signIn, testEnv, tomorrowEvening, type TestEnv } from "../helpers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => env.close());

const MARKERS = ["123457", "1234.57", "zzsecretzz", "qqallergyqq", "wwdietww", "36.7111", "-1.3111", "1990-02-03", "7654321", "budget"];
const VOTE_VALUES = new Set(["love", "in", "maybe", "pass", "yes", "fine", "no"]);

/** Paths in a JSON value where `id` appears, and objects pairing it with a vote value. */
function findId(value: unknown, id: string, path = "$", out: { at: string[]; votePairs: string[] } = { at: [], votePairs: [] }) {
  if (typeof value === "string") {
    if (value.includes(id)) out.at.push(path);
  } else if (Array.isArray(value)) {
    value.forEach((v, i) => findId(v, id, `${path}[${i}]`, out));
  } else if (value && typeof value === "object") {
    const o = value as Record<string, unknown>;
    const hasId = Object.values(o).some((v) => v === id);
    const hasVote = Object.entries(o).some(([k, v]) => (k === "value" || k === "vote") && typeof v === "string" && VOTE_VALUES.has(v));
    if (hasId && hasVote) out.votePairs.push(path);
    for (const [k, v] of Object.entries(o)) findId(v, id, `${path}.${k}`, out);
  }
  return out;
}

/** Where Amani's ID may legitimately appear for another member. */
const ALLOWED_ID_PATHS = [
  /^\$\.plan\.members\[\d+\]\.userId$/,
  /^\$\.plan\.organiserId$/,
  /^\$\.answers\[\d+\]\.userId$/,
  /^\$\.options\[\d+\]\.(available|missing)\[\d+\]$/,
  /^\$\.messages\[\d+\]\.authorId$/,
  /^\$\.crew\.members\[\d+\]\.userId$/,
  /^\$\.id$/, // getUser(amani)
  /^\$\.users\[\d+\]\.id$/,
  /^\$\.member\.userId$/,
];

describe("no endpoint returns another member's private needs or vote", () => {
  it("holds for every read, for a member and a web guest, before and after the lock", async () => {
    const places = await seedPlaces(env, 3);
    const eventId = await seedEvent(env, places[0]!);
    const amani = await signIn(env);
    const brian = await signIn(env);
    const chebet = await signIn(env, { guest: "Chebet" });
    await amani.client.call("updateMe", { body: { firstName: "Amani" } });

    const { plan } = await amani.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening() } });
    await brian.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
    await chebet.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
    await brian.client.call("follow", { params: { userId: amani.userId } });
    const crew = await amani.client.call("createCrew", { body: { name: "Friday people", memberIds: [brian.userId] } });

    // Amani's private things.
    await amani.client.call("recordConsent", { body: { type: "sensitive_profile", granted: true, wordingVersion: "v1", surface: "test" } });
    await amani.client.call("putMySensitive", {
      body: { allergies: ["qqallergyqq"], diet: ["wwdietww"], dateOfBirth: "1990-02-03", usualSpendMinor: 7654321, currency: "KES" },
    });
    await amani.client.call("recordConsent", { body: { type: "location", granted: true, wordingVersion: "v1", surface: "test" } });
    // Below every seeded place's price (KES 1,500 and up): Amani's cap fails every pitch.
    await amani.client.call("putNeeds", {
      params: { planId: plan.id },
      body: { budgetCapMinor: 123457, currency: "KES", notTonight: ["zzsecretzz"], startPoint: { lat: -1.3111, lng: 36.7111 } },
    });
    await amani.client.call("putAvailability", { params: { planId: plan.id }, body: { answer: "works" } });
    await amani.client.call("postMessage", { params: { planId: plan.id }, body: { body: "See you there" } });

    // Pitches: the first one fails Amani's limits, which the group may only see as an effect.
    const pitches: Awaited<ReturnType<typeof brian.client.call<"createPitch">>>[] = [];
    pitches.push(await brian.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: places[0]! } }));
    pitches.push(await chebet.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: places[1]! } }));
    pitches.push(await amani.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: places[2]! } }));
    pitches.push(await brian.client.call("createPitch", { params: { planId: plan.id }, body: { eventId } }));
    // The pitcher gets a private warning (only that it does not fit, never which need or whose) ...
    expect(pitches[0]!.warning).toMatch(/^This place may not work for someone in the group: .*it doesn't fit everyone's needs/);
    expect(pitches[0]!.warning).not.toMatch(/budget/);
    expect(pitches[0]!.warning).not.toContain("Amani");
    // ... and the group sees only the effect, with no hint that it is a budget.
    const groupView = await chebet.client.call("listPitches", { params: { planId: plan.id } });
    expect(groupView.pitches.find((p) => p.id === pitches[0]!.pitch.id)!.flags).toContain("doesn't fit everyone's needs");

    // Amani votes; votes are anonymous (open voting off).
    for (const [i, v] of (["pass", "love", "in", "maybe"] as const).entries()) {
      await amani.client.call("castVote", { params: { planId: plan.id, pitchId: pitches[i]!.pitch.id }, body: { value: v } });
    }
    await brian.client.call("castVote", { params: { planId: plan.id, pitchId: pitches[1]!.pitch.id }, body: { value: "in" } });

    const check = async (who: typeof brian, label: string, ownVotes: number) => {
      const calls: [RouteName, Record<string, unknown>][] = [
        ["getPlan", { params: { planId: plan.id } }],
        ["listPlans", {}],
        ["listAvailability", { params: { planId: plan.id } }],
        ["getNeeds", { params: { planId: plan.id } }],
        ["listPitches", { params: { planId: plan.id } }],
        ["myVotes", { params: { planId: plan.id } }],
        ["planTotals", { params: { planId: plan.id } }],
        ["listMessages", { params: { planId: plan.id } }],
        ["getUser", { params: { userId: amani.userId } }],
        ["getMe", {}],
        ["getMySensitive", {}],
        ["getMyProfile", {}],
        ["listConsents", {}],
        ["listSessions", {}],
        ["listCrews", {}],
      ];
      if (who === brian) calls.push(["getCrew", { params: { crewId: crew.crew.id } }], ["listFollowers", {}], ["listFollowing", {}], ["listSaves", {}], ["getMyTerms", {}]);
      for (const [name, req] of calls) {
        // Every one of these must answer: a route that errors would prove nothing.
        const body: unknown = await who.client.call(name, req as never);
        const text = JSON.stringify(body);
        for (const m of MARKERS) expect(text, `${label} ${name} leaks ${m}`).not.toContain(m);
        const found = findId(body, amani.userId);
        expect(found.votePairs, `${label} ${name} pairs Amani with a vote`).toEqual([]);
        for (const at of found.at) expect(ALLOWED_ID_PATHS.some((re) => re.test(at)), `${label} ${name} shows Amani at ${at}`).toBe(true);
      }
      // The one route that shows who voted what refuses while voting is private.
      await expect(who.client.call("openVotes", { params: { planId: plan.id } })).rejects.toMatchObject({ code: "votes_are_private" });
      // Own votes only.
      const mine = await who.client.call("myVotes", { params: { planId: plan.id } });
      expect(mine.votes.every((v) => pitches.some((p) => p.pitch.id === v.pitchId))).toBe(true);
      expect(mine.votes.length).toBe(ownVotes);
      // Own needs only.
      expect((await who.client.call("getNeeds", { params: { planId: plan.id } })).needs).toBeNull();
      // Pitchers stay hidden.
      const list = await who.client.call("listPitches", { params: { planId: plan.id } });
      expect(list.pitches.every((p) => p.pitchedBy === null)).toBe(true);
    };

    await check(brian, "member", 1);
    await check(chebet, "guest", 0);

    // Lock at the deadline (quorum: Amani voted on all four), then check the result too.
    await brian.client.call("castVote", { params: { planId: plan.id, pitchId: pitches[0]!.pitch.id }, body: { value: "in" } });
    await brian.client.call("castVote", { params: { planId: plan.id, pitchId: pitches[2]!.pitch.id }, body: { value: "in" } });
    await brian.client.call("castVote", { params: { planId: plan.id, pitchId: pitches[3]!.pitch.id }, body: { value: "maybe" } });
    await passDeadline(env, plan.id);
    await env.worker.tick();
    const res = await brian.client.call("getResult", { params: { planId: plan.id } });
    expect(res.result.lockedHow).toBe("deadline");
    for (const who of [brian, chebet]) {
      const r = await who.client.call("getResult", { params: { planId: plan.id } });
      const text = JSON.stringify(r);
      // When nothing fits, the help line may name the blocking limit in general terms ("budget and
      // halal together leave nothing open"), never the person (docs/product/04 edge cases).
      for (const m of MARKERS.filter((x) => x !== "budget")) expect(text, `result leaks ${m}`).not.toContain(m);
      expect(JSON.stringify(r.result.scores), "score flags name the budget").not.toContain("budget");
      for (const u of [amani.userId, brian.userId, chebet.userId]) expect(text).not.toContain(u);
    }
    // After the lock the Plan chat carries the decision line, which may use the same general help.
    MARKERS.splice(MARKERS.indexOf("budget"), 1);
    await check(brian, "member after lock", 4);

    // Notifications and Realtime carry IDs of the Plan and pitches only.
    const rt = await env.admin.sql<{ payload: unknown }[]>`select payload from realtime.messages where topic = ${"plan:" + plan.id}`;
    const rtText = JSON.stringify(rt);
    for (const u of [amani.userId, brian.userId, chebet.userId]) expect(rtText).not.toContain(u);
    for (const m of MARKERS) expect(rtText).not.toContain(m);

    // No number built from members' own inputs reaches the group: no travel times, no member-score
    // averages, no totals (in a small group they give away a start point or a budget).
    const stored0 = await env.admin.sql<{ doc: Record<string, unknown> }[]>`select score_parts as doc from public.plan_results where plan_id = ${plan.id}`;
    const storedText = JSON.stringify(stored0);
    for (const k of ['"travel"', '"meanU"', '"minU"', '"fairnessTravel"', '"total"', '"score"']) expect(storedText).not.toContain(k);
    expect(JSON.stringify(res)).not.toMatch(/minutes/);

    // The stored result and pitch flags hold nothing from Amani's needs.
    const stored = await env.admin.sql<{ doc: string }[]>`
      select score_parts::text || reasons::text as doc from public.plan_results where plan_id = ${plan.id}
      union all select hard_limit_flags::text from public.pitches where plan_id = ${plan.id}`;
    for (const s of stored) for (const m of MARKERS) expect(s.doc).not.toContain(m);
  });

  it("with open voting on, members see who voted what, and still not private needs", async () => {
    const places = await seedPlaces(env, 1);
    const a = await signIn(env);
    const b = await signIn(env);
    const { plan } = await a.client.call("createPlan", { body: { occasion: "drinks", settings: { openVoting: true, showPitchedBy: true }, ...tomorrowEvening() } });
    await b.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
    await a.client.call("putNeeds", { params: { planId: plan.id }, body: { budgetCapMinor: 123457 } });
    const p = await a.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: places[0]! } });
    await a.client.call("castVote", { params: { planId: plan.id, pitchId: p.pitch.id }, body: { value: "pass" } });
    const open = await b.client.call("openVotes", { params: { planId: plan.id } });
    expect(open.votes).toEqual([{ userId: a.userId, pitchId: p.pitch.id, value: "pass" }]);
    const list = await b.client.call("listPitches", { params: { planId: plan.id } });
    expect(list.pitches[0]!.pitchedBy).toBe(a.userId);
    expect((await b.client.call("getNeeds", { params: { planId: plan.id } })).needs).toBeNull();
  });

  it("a stranger gets nothing about a Plan", async () => {
    const a = await signIn(env);
    const stranger = await signIn(env);
    const { plan } = await a.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening() } });
    const planRoutes = (Object.keys(routes) as RouteName[]).filter((n) => routes[n].method === "GET" && routes[n].path.startsWith("/plans/:planId"));
    expect(planRoutes.length).toBeGreaterThanOrEqual(9);
    for (const name of planRoutes) {
      const err = await stranger.client.call(name, { params: { planId: plan.id } } as never).catch((e) => e);
      expect(err, `${name} answered a stranger`).toMatchObject({ status: expect.any(Number) });
      expect([403, 404], name).toContain(err.status);
    }
  });

  it("responses carry only the fields the contract names", async () => {
    const app = new Hono();
    mountRoutes(app, env.deps, {
      version: handler("version", async () => ({ name: "tonightly-api", version: "x", commit: null, contract: "1", engine: "e", phone: "+254000100001" }) as never),
    });
    const r = await app.request("http://api.test/version", { headers: { "x-forwarded-for": "10.3.3.3" } });
    const body = (await r.json()) as { error: { code: string; issues: unknown[] }; version?: string };
    expect(body).not.toHaveProperty("phone");
    expect(body.version).toBe("x");
    void buildApp;
  });

  it("as the database sees it: the API's reads as a member return only their own needs and votes", async () => {
    const places = await seedPlaces(env, 1);
    const a = await signIn(env);
    const b = await signIn(env);
    const { plan } = await a.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening() } });
    await b.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
    await a.client.call("putNeeds", { params: { planId: plan.id }, body: { budgetCapMinor: 1234567 } });
    const p = await a.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: places[0]! } });
    await a.client.call("castVote", { params: { planId: plan.id, pitchId: p.pitch.id }, body: { value: "pass" } });
    const seen = await env.deps.db.asUser(b.userId, async (tx) => ({
      needs: await tx`select * from public.plan_private_needs where plan_id = ${plan.id}`,
      votes: await tx`select * from public.votes where plan_id = ${plan.id}`,
    }));
    expect(seen.needs).toHaveLength(0);
    expect(seen.votes).toHaveLength(0);
  });
});
