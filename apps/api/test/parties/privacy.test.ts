/**
 * B31 done criteria: private parties never appear in search, feeds, Ask or the warehouse, and the
 * address and the guest list never reach anyone who may not see them (plan/01 6.2, docs/product/09).
 * Ask's first level is our own search (`ranking.search`, B25), so the search checks cover it too.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { caller, nairobi, seedPlaces, signIn, testEnv, type TestEnv } from "../helpers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv({ parties: true });
});
afterAll(async () => env.close());

const TITLE = "Zanzibarvelvet secret rooftop";
const ADDRESS = "Penthouse 9, Hidden Close (made up)";

async function party() {
  const h = await signIn(env);
  const [placeId] = await seedPlaces(env, 1);
  const d = new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10);
  const start = `${d}T16:30:00.000Z`;
  const v = await h.client.call("createParty", {
    body: { title: TITLE, type: "house_party", planDate: d, window: { start, end: new Date(Date.parse(start) + 5 * 3600_000).toISOString() },
      address: ADDRESS, placeId, areaId: null, questions: ["Diet?"], approvalNeeded: true },
  });
  return { h, planId: v.party.planId, code: v.host!.linkCode, placeId: placeId! };
}

describe("private parties stay private", () => {
  it("never in search or feeds (and so never in Ask's own-data step)", async () => {
    const { h, planId } = await party();
    const g = await signIn(env, { guest: "Wairimu" });
    const city = await nairobi(env);
    // The API's place and event search.
    const anon = caller(env);
    const places = await anon.client.call("searchPlaces", { query: { q: "Zanzibarvelvet" } });
    expect(places.places).toHaveLength(0);
    const from = new Date().toISOString();
    const to = new Date(Date.now() + 7 * 86_400_000).toISOString();
    const events = await anon.client.call("listEvents", { query: { from, to } });
    expect(JSON.stringify(events)).not.toContain("Zanzibarvelvet");
    // B25's ranked search and every feed, for the host, a guest and a visitor.
    for (const viewer of [h.userId, g.userId, null]) {
      const s = await env.admin.sql<{ id: string; display: unknown }[]>`
        select id, display from ranking.search(${viewer}::uuid, ${env.admin.sql.json({ q: TITLE, city_id: city })})`;
      expect(s.some((r) => r.id === planId)).toBe(false);
      expect(JSON.stringify(s)).not.toContain("Zanzibarvelvet");
      for (const feed of ["for_you", "events_tonight", "this_weekend", "trending", "new_this_week", "friends", "nearby", "right_now"]) {
        const rows = await env.admin.sql<{ id: string }[]>`
          select id, display from ranking.feed(${viewer}::uuid, ${feed}, ${env.admin.sql.json({ city_id: city, limit: 300 })})`;
        expect(rows.some((r) => r.id === planId)).toBe(false);
        expect(JSON.stringify(rows)).not.toContain("Zanzibarvelvet");
      }
    }
    // No party ever becomes an event or a search document.
    const docs = await env.admin.sql`select 1 from public.events where title = ${TITLE}`;
    expect(docs).toHaveLength(0);
  });

  it("never in the warehouse export", async () => {
    const { h, planId, code } = await party();
    const g = await signIn(env, { guest: "Achieng" });
    await g.client.call("rsvpParty", { params: { planId }, body: { linkCode: code, answer: "going" } });
    await env.admin.sql`insert into pseudo.pseudonym_keys (user_id) values (${h.userId}), (${g.userId}) on conflict do nothing`;
    const [ev] = await env.admin.sql<{ id: string }[]>`insert into public.events_raw (name, occurred_at, plan_id, screen)
      values ('plan_created', now(), ${planId}, 'party') returning id`;
    // A normal Plan is exported, so the filter is not just an empty view.
    const t = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
    const { plan } = await h.client.call("createPlan", { body: { occasion: "dinner", planDate: t, proposedWindow: { start: `${t}T16:30:00.000Z`, end: `${t}T19:00:00.000Z` } } });
    expect(await env.admin.sql`select 1 from wh_export.plans where id = ${plan.id}`).toHaveLength(1);
    expect(await env.admin.sql`select 1 from wh_export.plans where id = ${planId}`).toHaveLength(0);
    expect(await env.admin.sql`select 1 from wh_export.plan_members where plan_id = ${planId}`).toHaveLength(0);
    expect(await env.admin.sql`select 1 from wh_export.events_raw where plan_id = ${planId}`).toHaveLength(0);
    // The tracked event itself is still exported, without the party's ID.
    expect(await env.admin.sql`select plan_id from wh_export.events_raw where id = ${ev!.id}`).toEqual([{ planId: null }]);
    // Nothing pitched, voted or decided in a party, and no party notification, is exported.
    const [placeId] = await seedPlaces(env, 1);
    const [pi] = await env.admin.sql<{ id: string }[]>`insert into public.pitches (plan_id, place_id, pitched_by) values (${planId}, ${placeId!}, ${h.userId}) returning id`;
    await env.admin.sql`insert into public.votes (pitch_id, plan_id, user_id, value) values (${pi!.id}, ${planId}, ${h.userId}, 'in')`;
    await env.admin.sql`insert into public.plan_results (plan_id, locked_how, engine_version, weights_version) values (${planId}, 'organiser', 't', 't')`;
    expect(await env.admin.sql`select 1 from wh_export.pitches where plan_id = ${planId}`).toHaveLength(0);
    expect(await env.admin.sql`select 1 from wh_export.votes where plan_id = ${planId}`).toHaveLength(0);
    expect(await env.admin.sql`select 1 from wh_export.plan_results where plan_id = ${planId}`).toHaveLength(0);
    expect(await env.admin.sql`select 1 from wh_export.notifications where type like 'party%'`).toHaveLength(0);
    expect((await env.admin.sql`select 1 from public.notifications where type like 'party%'`).length).toBeGreaterThan(0);
    // No export view reads the party tables at all.
    const uses = await env.admin.sql`select distinct view_name from information_schema.view_table_usage
      where view_schema = 'wh_export' and table_schema = 'public' and table_name in ('party_details', 'party_rsvps', 'plan_messages')`;
    expect(uses).toHaveLength(0);
    // Nor does any export function name them.
    const fns = await env.admin.sql`select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'wh_export' and (p.prosrc ilike '%party_details%' or p.prosrc ilike '%party_rsvps%')`;
    expect(fns).toHaveLength(0);
  });

  it("the address and the guest list never leak, through the API or the database", async () => {
    const { h, planId, code, placeId } = await party();
    const waiting = await signIn(env, { guest: "Baraka" });
    const accepted = await signIn(env, { guest: "Ciku" });
    const stranger = await signIn(env, { guest: "Dalia" });
    await waiting.client.call("rsvpParty", { params: { planId }, body: { linkCode: code, answer: "going", answers: { "Diet?": "Vegan" } } });
    await accepted.client.call("rsvpParty", { params: { planId }, body: { linkCode: code, answer: "going", answers: { "Diet?": "Halal" } } });
    await h.client.call("decidePartyGuest", { params: { planId, userId: accepted.userId }, body: { accept: true } });

    // Every read for a waiting guest, a stranger with the link and a visitor: no address, no venue,
    // no other guest's name or answer.
    const reads: [string, string][] = [
      [waiting.token!, `/parties/${planId}`],
      [waiting.token!, `/parties`],
      [stranger.token!, `/parties/${planId}?linkCode=${code}`],
      ["", `/parties/link/${code}`],
    ];
    for (const [token, path] of reads) {
      const c = caller(env, { token: token || null });
      const res = await c.raw("GET", path);
      const text = await res.text();
      for (const secret of ["Hidden Close", placeId, "Halal", "Ciku", accepted.userId]) expect(text).not.toContain(secret);
    }
    // The waiting guest's own answer is theirs; the accepted guest sees the address but no one's answers.
    const mine = await waiting.client.call("getMyParty", { params: { planId } });
    expect(mine.rsvp?.answers).toEqual({ "Diet?": "Vegan" });
    const acc = await (await caller(env, { token: accepted.token }).raw("GET", `/parties/${planId}`)).text();
    expect(acc).toContain("Hidden Close");
    expect(acc).not.toContain("Vegan");
    expect(acc).not.toContain("Baraka");

    // The database: the address column is never readable by the app roles, even for the host.
    const refused = (p: Promise<unknown>) => p.then(() => "ran", (e: { code?: string }) => e.code);
    for (const who of [h.userId, accepted.userId]) {
      const r = await refused(env.admin.sql.begin(async (tx) => {
        await tx.unsafe("set local role authenticated");
        await tx`select set_config('request.jwt.claims', ${JSON.stringify({ sub: who, role: "authenticated" })}, true)`;
        return tx`select private_address_enc from public.party_details where plan_id = ${planId}`;
      }));
      expect(r).toBe("42501");
    }
    // Row-level security: a waiting guest reads no party row and only their own RSVP.
    const rls = await env.admin.sql.begin(async (tx) => {
      await tx.unsafe("set local role authenticated");
      await tx`select set_config('request.jwt.claims', ${JSON.stringify({ sub: waiting.userId, role: "authenticated" })}, true)`;
      const d = await tx`select plan_id from public.party_details where plan_id = ${planId}`;
      const r = await tx<{ userId: string }[]>`select user_id from public.party_rsvps where plan_id = ${planId}`;
      const m = await tx`select user_id from public.plan_members where plan_id = ${planId}`;
      return { d: d.length, r: r.map((x) => x.userId), m: m.length };
    });
    expect(rls).toEqual({ d: 0, r: [waiting.userId], m: 0 });
    // The address function answers only for the host and accepted guests who are coming.
    const [f] = await env.admin.sql<{ host: string | null; acc: string | null; wait: string | null; stranger: string | null }[]>`
      select private.party_address_for(${planId}::uuid, ${h.userId}::uuid) as host,
             private.party_address_for(${planId}::uuid, ${accepted.userId}::uuid) as acc,
             private.party_address_for(${planId}::uuid, ${waiting.userId}::uuid) as wait,
             private.party_address_for(${planId}::uuid, ${stranger.userId}::uuid) as stranger`;
    expect(f).toEqual({ host: ADDRESS, acc: ADDRESS, wait: null, stranger: null });
    // The app roles cannot call it.
    const call = await refused(env.admin.sql.begin(async (tx) => {
      await tx.unsafe("set local role authenticated");
      return tx`select private.party_address_for(${planId}::uuid, ${h.userId}::uuid)`;
    }));
    expect(call).toBe("42501");
  });

  it("guest answers and the address go 90 days after the party; a deleted guest's answer goes at once", async () => {
    const { planId, code } = await party();
    const g = await signIn(env, { guest: "Esther" });
    const gone = await signIn(env, { guest: "Fatuma" });
    await g.client.call("rsvpParty", { params: { planId }, body: { linkCode: code, answer: "going" } });
    await gone.client.call("rsvpParty", { params: { planId }, body: { linkCode: code, answer: "going" } });
    await env.admin.sql`delete from public.users where id = ${gone.userId}`;
    expect(await env.admin.sql`select 1 from public.party_rsvps where plan_id = ${planId}`).toHaveLength(1);
    await env.admin.sql`update public.plans set plan_date = current_date - 91 where id = ${planId}`;
    await env.admin.sql`select private.retention_sweep()`;
    expect(await env.admin.sql`select 1 from public.party_rsvps where plan_id = ${planId}`).toHaveLength(0);
    const [d] = await env.admin.sql<{ enc: Buffer | null; questions: unknown }[]>`
      select private_address_enc as enc, questions from public.party_details where plan_id = ${planId}`;
    expect(d).toEqual({ enc: null, questions: [] });
  });
});
