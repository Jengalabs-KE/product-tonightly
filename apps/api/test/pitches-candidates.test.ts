/**
 * Tilly's picks inside a Plan come from the Explore request, with the group's hard limits (plan row
 * pbp64), on the test database. Made-up people and places only.
 *
 * - the picks are all in the Explore reply for the same request;
 * - none is ended (a place that closed, an event that was cancelled);
 * - nobody's private limit is shown: not in a pitch, its words, its flags or the answer.
 *
 * It needs the database, so it runs on the server. From apps/api: `pnpm test:db`, or
 * `npx vitest run test/pitches-candidates.test.ts`.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { exploreCandidates, planExploreRequest, SuggestAgent } from "../../../services/agents/src/suggest/agent";
import { DbCatalog } from "../src/modules/ask/catalog";
import { suggestPorts } from "../src/modules/ask/suggest";
import { askEnv, call, seedEvent, seedTagged, type AskEnv } from "../src/modules/ask/test/helpers";
import { explorePicksPort } from "../src/modules/pitches/candidates";
import { nairobi, signIn, tomorrowEvening } from "./helpers";

let env: AskEnv;

beforeAll(async () => {
  env = await askEnv({ liveWeb: false, noModelKey: true });
});
afterAll(async () => {
  await env?.close();
});

/** Words nobody but their owner may ever see. */
const SECRET_ALLERGY = "qqallergyqq";
const SECRET_NOT_TONIGHT = "zzsecretzz";
const OWNER_NAME = "Amani";

async function newArea(): Promise<{ id: string; name: string }> {
  const slug = `made-up-${randomUUID().slice(0, 8)}`;
  const [a] = await env.admin.sql<{ id: string; name: string }[]>`
    insert into public.areas (city_id, slug, name) values (${await nairobi(env)}, ${slug}, ${slug}) returning id, name`;
  return a!;
}

/** A plan for tomorrow evening in `area`: Amani organises with private limits, Brian joins. */
async function setup() {
  const area = await newArea();
  const amani = await signIn(env);
  const brian = await signIn(env);
  await amani.client.call("updateMe", { body: { firstName: OWNER_NAME } });
  const { plan } = await amani.client.call("createPlan", { body: { occasion: "dinner", areaId: area.id, ...tomorrowEvening() } });
  await brian.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
  await amani.client.call("recordConsent", { body: { type: "sensitive_profile", granted: true, wordingVersion: "v1", surface: "test" } });
  await amani.client.call("putMySensitive", { body: { allergies: [SECRET_ALLERGY], diet: [], dateOfBirth: "1990-02-03", usualSpendMinor: 120000, currency: "KES" } });
  // A cap of KES 2,000 a head, private to Amani.
  await amani.client.call("putNeeds", { params: { planId: plan.id }, body: { budgetCapMinor: 200000, currency: "KES", notTonight: [SECRET_NOT_TONIGHT] } });
  return { area, amani, brian, planId: plan.id };
}

const tilly = (planId: string) => env.admin.sql<{ placeId: string; reason: string; flags: unknown }[]>`
  select place_id, reason, hard_limit_flags as flags from public.pitches where plan_id = ${planId} and by_tilly and status = 'active'`;

describe("Tilly's picks from the Plan's Explore request", () => {
  it("are all in the Explore reply for the same request; none is ended; nobody's private limit is shown", async () => {
    const { area, amani, planId } = await setup();
    const good = await seedTagged(env, { area: area.name, tag: "pbp64-good", category: "food", n: 5, priceKes: 1500 });
    // Over Amani's private cap (KES 2,000): the search must drop it before the cut.
    const dear = await seedTagged(env, { area: area.name, tag: "pbp64-dear", category: "food", n: 2, priceKes: 4500 });
    // A place that has closed, and a cancelled event at one of the good places.
    const [closed] = await seedTagged(env, { area: area.name, tag: "pbp64-closed", category: "food", n: 1, priceKes: 1500 });
    await env.admin.sql`update public.places set status = 'closed_temporarily' where id = ${closed!}`;
    const cancelled = await seedEvent(env, { tag: "pbp64-gig", placeId: good[0]!, daysOut: 1, status: "cancelled" });

    const catalog = new DbCatalog(env.deps);
    const port = explorePicksPort(env.deps, catalog, amani.userId);
    const agent = new SuggestAgent({ ports: suggestPorts(env.deps, catalog, amani.userId), explore: port });
    const r = await agent.run({ planId, trigger: "picks", groupSize: 2, tillyPicksOn: true, byUserId: amani.userId });
    if (r.kind !== "picked") throw new Error(`expected picks, got ${r.kind}`);
    expect(r.picks).toHaveLength(3);

    // The same request, asked again here: every pick is one of its cards.
    const request = planExploreRequest(await port.planFacts(planId));
    const reply = await catalog.findThings(request, { limits: await port.groupLimits(planId) });
    const inReply = new Set(reply.cards.map((c) => `${c.kind}:${c.id}`));
    for (const p of r.picks) expect(inReply.has(`${p.kind}:${p.id}`), p.id).toBe(true);
    // The pitches saved are those picks, and nothing else.
    expect((await tilly(planId)).map((x) => x.placeId).sort()).toEqual(r.picks.map((p) => p.id).sort());

    // None is ended or over the private cap.
    const picked = new Set(r.picks.map((p) => p.id));
    expect(picked.has(closed!)).toBe(false);
    expect(picked.has(cancelled)).toBe(false);
    expect(reply.cards.map((c) => c.id)).not.toContain(cancelled);
    for (const id of dear) expect(picked.has(id)).toBe(false);
    for (const id of picked) expect(good).toContain(id);

    // Nobody's private limit is shown: not in the request, the pitch rows, the words or the answer.
    const seen = JSON.stringify([request, r, await tilly(planId)]);
    for (const s of [SECRET_ALLERGY, SECRET_NOT_TONIGHT, OWNER_NAME, "200000", "budgetCap"]) expect(seen, s).not.toContain(s);
    expect(JSON.stringify(request)).not.toMatch(/limits|diet|allerg/i);
    expect(request.for).toEqual({ plan: planId });
    for (const p of r.picks) expect(p.reason).toMatch(/^(Fits everyone's needs|Worth a look)/);
  });

  it("through POST /plans/:planId/tilly-picks: every pick is a card of the Explore reply; none ended; no private limit shown", async () => {
    const { area, amani, planId } = await setup();
    const good = await seedTagged(env, { area: area.name, tag: "pbp64-route-good", category: "food", n: 5, priceKes: 1500 });
    const dear = await seedTagged(env, { area: area.name, tag: "pbp64-route-dear", category: "food", n: 2, priceKes: 4500 });
    const [closed] = await seedTagged(env, { area: area.name, tag: "pbp64-route-closed", category: "food", n: 1, priceKes: 1500 });
    await env.admin.sql`update public.places set status = 'closed_temporarily' where id = ${closed!}`;
    // The route uses the shared runtime, built in beforeAll. Its catalog keeps the area list for 10 minutes,
    // so it does not know the area made above. A new runtime reads the list again.
    await env.rebuild({ liveWeb: false, noModelKey: true });

    const res = await call(env, { token: amani.token }, "POST", `/plans/${planId}/tilly-picks`, { trigger: "picks" });
    expect(res.status).toBe(200);
    const r = res.json as { kind: string; picks: { placeId: string | null; eventId: string | null }[] };
    if (r.kind !== "picked") throw new Error(`expected picks, got ${r.kind}`);
    expect(r.picks.length).toBeGreaterThan(0);

    const catalog = new DbCatalog(env.deps);
    const port = explorePicksPort(env.deps, catalog, amani.userId);
    const request = planExploreRequest(await port.planFacts(planId));
    const reply = await catalog.findThings(request, { limits: await port.groupLimits(planId) });
    const inReply = new Set(reply.cards.map((c) => c.id));
    for (const p of r.picks) {
      const id = (p.placeId ?? p.eventId)!;
      expect(inReply.has(id), id).toBe(true);
      expect(good).toContain(id);
      expect(dear).not.toContain(id);
      expect(id).not.toBe(closed);
    }
    const seen = JSON.stringify(r);
    for (const s of [SECRET_ALLERGY, SECRET_NOT_TONIGHT, OWNER_NAME, "200000", "budgetCap"]) expect(seen, s).not.toContain(s);
  });

  it("picks nothing from outside the reply: a good place in another area is not offered", async () => {
    const { area, amani, planId } = await setup();
    const other = await newArea();
    const here = await seedTagged(env, { area: area.name, tag: "pbp64-here", category: "food", n: 3, priceKes: 1500 });
    const away = await seedTagged(env, { area: other.name, tag: "pbp64-away", category: "food", n: 4, priceKes: 1500 });
    const catalog = new DbCatalog(env.deps);
    const agent = new SuggestAgent({ ports: suggestPorts(env.deps, catalog, amani.userId), explore: explorePicksPort(env.deps, catalog, amani.userId) });
    const r = await agent.run({ planId, trigger: "picks", groupSize: 2, tillyPicksOn: true, byUserId: amani.userId });
    if (r.kind !== "picked") throw new Error(`expected picks, got ${r.kind}`);
    for (const p of r.picks) {
      expect(here).toContain(p.id);
      expect(away).not.toContain(p.id);
    }
  });

  /** Two open places and one that has not opened, all in the Plan's area. */
  async function withOneNotOpen(tag: string) {
    const s = await setup();
    const open = await seedTagged(env, { area: s.area.name, tag: `${tag}-open`, category: "food", n: 2, priceKes: 1500 });
    const [soon] = await seedTagged(env, { area: s.area.name, tag: `${tag}-soon`, category: "food", n: 1, priceKes: 1500 });
    const setStatus = (status: string) => env.admin.sql`update public.places set status = ${status} where id = ${soon!}`;
    const catalog = new DbCatalog(env.deps);
    return { ...s, open, soon: soon!, setStatus, port: explorePicksPort(env.deps, catalog, s.amani.userId), ports: suggestPorts(env.deps, catalog, s.amani.userId) };
  }

  it("never picks a place that has not opened, with too few open places to fill the three", async () => {
    const { amani, planId, open, soon, setStatus, port, ports } = await withOneNotOpen("pfrankm-pick");
    await setStatus("opening_soon");
    const { reply, candidates } = await exploreCandidates(port, planId);
    expect(reply.cards.map((c) => c.id)).not.toContain(soon);
    expect(candidates.map((c) => c.id).sort()).toEqual([...open].sort());

    const r = await new SuggestAgent({ ports, explore: port }).run({ planId, trigger: "picks", groupSize: 2, tillyPicksOn: true, byUserId: amani.userId });
    if (r.kind !== "picked") throw new Error(`expected picks, got ${r.kind}`);
    expect(r.picks.map((p) => p.id).sort()).toEqual([...open].sort());
    expect((await tilly(planId)).map((x) => x.placeId)).not.toContain(soon);
  });

  it("the group check leaves out a card whose place turned out not to have opened", async () => {
    const { planId, open, soon, setStatus, port } = await withOneNotOpen("pfrankm-rank");
    // The reply is read while the place counts as open; its status changes before the check.
    const { reply } = await exploreCandidates(port, planId);
    expect(reply.cards.map((c) => c.id)).toContain(soon);
    await setStatus("opening_soon");
    expect((await port.rank(planId, reply.cards)).map((c) => c.id).sort()).toEqual([...open].sort());
  });

  it("a pick is not saved when its place turned out not to have opened", async () => {
    const { planId, open, soon, setStatus, ports } = await withOneNotOpen("pfrankm-save");
    await setStatus("opening_soon");
    const pick = (id: string) => ({ id, kind: "place" as const, reason: "Worth a look", flags: [] });
    const saved = await ports.savePicks(planId, "picks", [pick(soon), pick(open[0]!)]);
    expect(saved.map((p) => p.id)).toEqual([open[0]]);
    expect((await tilly(planId)).map((x) => x.placeId)).toEqual([open[0]]);
  });

  it("the group's limits reach the search as one set with no member in it", async () => {
    const { amani, planId } = await setup();
    const limits = await explorePicksPort(env.deps, new DbCatalog(env.deps), amani.userId).groupLimits(planId);
    expect(limits.budgetMaxKes).toBe(2000);
    expect(JSON.stringify(limits)).not.toContain(amani.userId);
  });
});
