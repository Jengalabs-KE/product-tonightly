/**
 * A guest on a plan link suggests a place and asks Tilly (plan/19 1.1). Needs the database: run with
 * `pnpm --filter api test:db`. Every person, place and need here is made up.
 */
import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { GUEST } from "../../src/lib/limits";
import { whenOf } from "../../src/modules/ask/guest";
import { lift, pause } from "../pause";
import { askEnv, seedTagged, type AskEnv } from "../../src/modules/ask/test/helpers";
import { caller, expectApiError, seedEvent, seedPlaces, signIn, tomorrowEvening, type TestEnv } from "../helpers";

let env: AskEnv;
/** Made-up rooftop bars in Westlands that Tilly can find. None has a diet tag. */
let rooftops: string[];

beforeAll(async () => {
  // A model host is "switched on" (with a made-up key and a recording model), so a guest's question
  // reaching any model would show in `env.model.calls`.
  env = await askEnv();
  rooftops = await seedTagged(env, { area: "Westlands", tag: "rooftop", category: "drinks", n: 3 });
});
afterAll(async () => env.close());
// A spy is put back also when a claim failed before its own restore.
afterEach(() => { vi.restoreAllMocks(); });

interface PlanOpts {
  mode?: "simple" | "open";
  places?: number;
  settings?: Record<string, boolean>;
}

/** A shared plan with the organiser's places on it. By default guests may suggest ("Suggest another"). */
async function plan(o: PlanOpts = {}) {
  const host = await signIn(env);
  const body = o.mode === "open"
    ? { occasion: "dinner" as const, mode: "open" as const, ...tomorrowEvening() }
    : { occasion: "dinner" as const, preset: "simple" as const, ...tomorrowEvening() };
  const { plan: p } = await host.client.call("createPlan", { body });
  await settings(p.id, { suggest_another: true, ...o.settings });
  const places = await seedPlaces(env, o.places ?? 2);
  const pitched: string[] = [];
  for (const placeId of places) pitched.push((await host.client.call("createPitch", { params: { planId: p.id }, body: { placeId } })).pitch.id);
  return { host, id: p.id, code: p.linkCode!, params: { linkCode: p.linkCode! }, places, pitched };
}

const settings = (planId: string, s: Record<string, boolean>) =>
  env.admin.sql`update public.plans set settings = settings || ${env.admin.sql.json(s)} where id = ${planId}`;

async function join(code: string, firstName = "Test Guest") {
  const j = await caller(env).client.call("joinGuestPlan", { params: { linkCode: code }, body: { firstName } });
  const [row] = await env.admin.sql<{ id: string }[]>`
    select g.id from public.plan_guests g join public.plans p on p.id = g.plan_id
     where p.link_code = ${code} order by g.created_at desc, g.id limit 1`;
  return { ...caller(env, { headers: { "x-guest-token": j.token } }), token: j.token, guestId: row!.id };
}

const spot = async () => (await seedPlaces(env, 1))[0]!;
const active = (planId: string) =>
  env.admin.sql<{ placeId: string; guestId: string | null }[]>`
    select place_id, guest_id from public.pitches where plan_id = ${planId} and status = 'active' order by created_at, id`;

describe("the whole path with no account", () => {
  it("opens the link, joins, votes, finds a spot, suggests it and asks Tilly", async () => {
    const p = await plan();
    const opened = await caller(env).client.call("getGuestPlan", { params: p.params });
    expect(opened).toMatchObject({ planId: p.id, you: null, suggest: "open" });

    const g = await join(p.code, "Test Amani");
    const voted = await g.client.call("voteGuestPlan", { params: p.params, body: { pitchId: p.pitched[0]!, value: "in" } });
    expect(voted.options.find((x) => x.pitchId === p.pitched[0])?.picked).toBe(true);

    const mine = await spot();
    const [named] = await env.admin.sql<{ name: string }[]>`select name from public.places where id = ${mine}`;
    const found = await g.client.call("findGuestSpots", { params: p.params, query: { q: named!.name } });
    expect(found.spots.map((s) => s.placeId)).toContain(mine);

    const card = await g.client.call("pitchGuestPlan", { params: p.params, body: { placeId: mine } });
    expect(card.suggest).toBe("used");
    expect(card.options.map((x) => x.name)).toContain(named!.name);

    // Everyone on the plan sees it: the organiser, and another guest.
    const seen = await p.host.client.call("listPitches", { params: { planId: p.id } });
    expect(seen.pitches.map((x) => x.placeId)).toContain(mine);
    const other = await join(p.code, "Test Second");
    const theirs = await other.client.call("getGuestPlan", { params: p.params });
    expect(theirs.options.map((x) => x.name)).toContain(named!.name);
    // And can vote for it.
    const pitchId = theirs.options.find((x) => x.name === named!.name)!.pitchId;
    await other.client.call("voteGuestPlan", { params: p.params, body: { pitchId, value: "in" } });

    const answer = await g.client.call("askGuestPlan", { params: p.params, body: { question: "rooftop drinks" } });
    expect(answer.kind).toBe("picks");
    expect(answer.picks.length).toBeGreaterThan(0);
  });
});

describe("a guest's pitch", () => {
  it("shows the guest's first name only where the plan shows who pitched", async () => {
    const p = await plan();
    const g = await join(p.code, "Test Zuri");
    const mine = await spot();
    await g.client.call("pitchGuestPlan", { params: p.params, body: { placeId: mine } });
    const list = async () => (await p.host.client.call("listPitches", { params: { planId: p.id } })).pitches.find((x) => x.placeId === mine)!;
    expect(await list()).toMatchObject({ pitchedBy: null, guestName: null, mine: false });
    await settings(p.id, { show_pitched_by: true });
    expect(await list()).toMatchObject({ pitchedBy: null, guestName: "Test Zuri" });
  });

  it("an anonymous pitch never shows the guest's name", async () => {
    const p = await plan({ settings: { show_pitched_by: true, anonymous_pitches: true } });
    const g = await join(p.code, "Test Nameless");
    await g.client.call("pitchGuestPlan", { params: p.params, body: { placeId: await spot() } });
    const asHost = await p.host.client.call("listPitches", { params: { planId: p.id } });
    expect(asHost.pitches).toHaveLength(3);
    expect(JSON.stringify(asHost)).not.toContain("Nameless");
    // A visitor with the link sees the place and no name anywhere.
    expect(JSON.stringify(await caller(env).client.call("getGuestPlan", { params: p.params }))).not.toContain("Nameless");
  });

  it("is not an ended or cancelled event, or a closed place", async () => {
    const p = await plan({ mode: "open" });
    const g = await join(p.code);
    const pitch = (body: { placeId?: string; eventId?: string }) => g.client.call("pitchGuestPlan", { params: p.params, body });
    const ended = await seedEvent(env, await spot());
    await env.admin.sql`update public.events set starts_at = now() - interval '2 days', ends_at = now() - interval '1 day' where id = ${ended}`;
    await expectApiError(pitch({ eventId: ended }), 409, "conflict");
    const off = await seedEvent(env, await spot());
    await env.admin.sql`update public.events set status = 'cancelled' where id = ${off}`;
    await expectApiError(pitch({ eventId: off }), 409, "conflict");
    const shut = await spot();
    await env.admin.sql`update public.places set status = 'closed_permanently' where id = ${shut}`;
    await expectApiError(pitch({ placeId: shut }), 409, "conflict");
    expect(await active(p.id)).toHaveLength(2);
    // None of the refusals used the guest's one suggestion.
    await pitch({ eventId: await seedEvent(env, await spot()) });
    expect(await active(p.id)).toHaveLength(3);
  });

  it("is one per guest, listed places only, and never a duplicate", async () => {
    const p = await plan({ mode: "open" });
    const g = await join(p.code);
    const pitch = (body: { placeId?: string; eventId?: string }) => g.client.call("pitchGuestPlan", { params: p.params, body });
    await expectApiError(pitch({ placeId: randomUUID() }), 404, "not_listed");
    const hidden = await spot();
    await env.admin.sql`update public.places set listing_status = 'hidden' where id = ${hidden}`;
    await expectApiError(pitch({ placeId: hidden }), 404, "not_listed");
    await expectApiError(pitch({ placeId: p.places[0]! }), 409, "already_pitched");
    await pitch({ placeId: await spot() });
    await expectApiError(pitch({ placeId: await spot() }), 409, "pitch_limit");
    expect(await active(p.id)).toHaveLength(3);
    // No words from a guest are taken, and one target exactly.
    for (const body of [{}, { placeId: hidden, eventId: hidden }, { placeId: hidden, note: "hello" }]) {
      expect((await g.raw("POST", `/guest/plans/${p.code}/pitches`, body)).status).toBe(400);
    }
  });

  it("is refused on a decided plan", async () => {
    const p = await plan();
    const g = await join(p.code);
    await env.admin.sql`update public.plans set status = 'locked', decided_pitch_id = ${p.pitched[0]!} where id = ${p.id}`;
    await expectApiError(g.client.call("pitchGuestPlan", { params: p.params, body: { placeId: await spot() } }), 409, "plan_closed");
    expect((await g.client.call("getGuestPlan", { params: p.params })).suggest).toBe("closed");
    expect(await active(p.id)).toHaveLength(2);
  });

  it("is refused once suggestions have closed", async () => {
    const p = await plan();
    const g = await join(p.code);
    await env.admin.sql`update public.plans set created_at = now() - interval '1 day', deadline = now() + interval '5 minutes',
                               settings = settings || '{"custom_deadline":true}' where id = ${p.id}`;
    await expectApiError(g.client.call("pitchGuestPlan", { params: p.params, body: { placeId: await spot() } }), 409, "plan_closed");
    expect((await g.client.call("getGuestPlan", { params: p.params })).suggest).toBe("closed");
  });

  it("is refused through a switched-off link, a reset link, and with another plan's token or none", async () => {
    const off = await plan();
    const g1 = await join(off.code);
    await settings(off.id, { anyone_with_link: false });
    await expectApiError(g1.client.call("pitchGuestPlan", { params: off.params, body: { placeId: await spot() } }), 404, "link_gone");

    const reset = await plan();
    const g2 = await join(reset.code);
    const { linkCode } = await reset.host.client.call("resetPlanLink", { params: { planId: reset.id } });
    await expectApiError(g2.client.call("pitchGuestPlan", { params: reset.params, body: { placeId: await spot() } }), 404, "link_gone");
    await expectApiError(g2.client.call("pitchGuestPlan", { params: { linkCode }, body: { placeId: await spot() } }), 401, "guest_token_invalid");

    const a = await plan();
    const b = await plan();
    const g3 = await join(a.code);
    await expectApiError(g3.client.call("pitchGuestPlan", { params: b.params, body: { placeId: await spot() } }), 401, "guest_token_invalid");
    await expectApiError(caller(env).client.call("pitchGuestPlan", { params: b.params, body: { placeId: await spot() } }), 401, "guest_token_invalid");
    for (const p of [off, reset, b]) expect(await active(p.id)).toHaveLength(2);
  });

  it("is refused for a removed guest, whose place comes off the list with their votes", async () => {
    const p = await plan();
    const g = await join(p.code);
    const mine = await spot();
    await g.client.call("pitchGuestPlan", { params: p.params, body: { placeId: mine } });
    await p.host.client.call("removeGuest", { params: { planId: p.id, guestId: g.guestId } });
    expect((await active(p.id)).map((x) => x.placeId)).not.toContain(mine);
    expect((await p.host.client.call("listPitches", { params: { planId: p.id } })).pitches).toHaveLength(2);
    await expectApiError(g.client.call("pitchGuestPlan", { params: p.params, body: { placeId: await spot() } }), 401, "guest_token_invalid");
  });

  it("follows the member's rules on who may add: Simple mode, out guests, RSVP, old plans", async () => {
    const simple = await plan({ settings: { suggest_another: false } });
    const g1 = await join(simple.code);
    await expectApiError(g1.client.call("pitchGuestPlan", { params: simple.params, body: { placeId: await spot() } }), 403, "forbidden");
    expect((await g1.client.call("getGuestPlan", { params: simple.params })).suggest).toBe("organiser");

    const p = await plan();
    const out = await join(p.code);
    await out.client.call("answerGuestPlan", { params: p.params, body: { state: "out" } });
    await expectApiError(out.client.call("pitchGuestPlan", { params: p.params, body: { placeId: await spot() } }), 409, "plan_closed");
    expect((await out.client.call("getGuestPlan", { params: p.params })).suggest).toBe("out");

    const rsvp = await plan({ places: 1 });
    const g2 = await join(rsvp.code);
    await env.admin.sql`update public.plans set shape = 'rsvp', deadline = null where id = ${rsvp.id}`;
    await expectApiError(g2.client.call("pitchGuestPlan", { params: rsvp.params, body: { placeId: await spot() } }), 409, "conflict");

    const old = await plan();
    const g4 = await join(old.code);
    await env.admin.sql`update public.plans set settings = settings - 'loop' where id = ${old.id}`;
    await expectApiError(g4.client.call("pitchGuestPlan", { params: old.params, body: { placeId: await spot() } }), 404, "link_gone");
  });

  it("a full Simple list takes no more", async () => {
    const p = await plan({ places: 3 });
    const g = await join(p.code);
    expect((await g.client.call("getGuestPlan", { params: p.params })).suggest).toBe("full");
    await expectApiError(g.client.call("pitchGuestPlan", { params: p.params, body: { placeId: await spot() } }), 409, "pool_full");
  });

  it("is not swapped out of a full open list as if it were one of Tilly's picks", async () => {
    const p = await plan({ mode: "open", places: 5 });
    const first = await join(p.code);
    const kept = await spot();
    await first.client.call("pitchGuestPlan", { params: p.params, body: { placeId: kept } });

    // A second guest, then a member, on the full list: neither may push the first guest's place off.
    const second = await join(p.code);
    await expectApiError(second.client.call("pitchGuestPlan", { params: p.params, body: { placeId: await spot() } }), 409, "pool_full");
    const friend = await signIn(env);
    await env.admin.sql`insert into public.plan_members (plan_id, user_id, role, state) values (${p.id}, ${friend.userId}, 'member', 'in')`;
    await expectApiError(friend.client.call("createPitch", { params: { planId: p.id }, body: { placeId: await spot() } }), 409, "pool_full");
    expect((await active(p.id)).map((x) => x.placeId)).toContain(kept);
    expect(await active(p.id)).toHaveLength(6);
  });

  it("never tells the guest whose needs a place fits, and keeps group-level flags for members", async () => {
    const p = await plan();
    await env.admin.sql`insert into public.plan_private_needs (plan_id, user_id, budget_cap_minor, currency)
                        values (${p.id}, ${p.host.userId}, 10000, 'KES')`;
    const g = await join(p.code);
    const card = await g.client.call("pitchGuestPlan", { params: p.params, body: { placeId: await spot() } });
    expect(JSON.stringify(card)).not.toMatch(/needs|budget|flags/i);
    const [row] = await env.admin.sql<{ flags: string }[]>`
      select hard_limit_flags::text as flags from public.pitches where plan_id = ${p.id} and guest_id = ${g.guestId}`;
    expect(row!.flags).toContain("doesn't fit everyone's needs");
  });
});

const askAs = (g: { client: ReturnType<typeof caller>["client"] }, params: { linkCode: string }, question: string) =>
  g.client.call("askGuestPlan", { params, body: { question } });

/**
 * The text of what was given on, without its random parts (record ids, the tail of a made-up place's
 * name): either may hold any short run of digits by chance.
 */
const withoutIds = (v: unknown) =>
  JSON.stringify(v).replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|(?<=Made-up [a-z-]+ )[0-9a-f]{6}\b/g, "<id>");

/** Everything Ask must not write for a guest. */
const written = async (e: TestEnv) =>
  (await e.admin.sql<{ runs: number; demand: number; candidates: number; usage: number; pitches: number; bookings: number }[]>`
    select (select count(*)::int from public.agent_runs) as runs,
           (select coalesce(sum(unanswered_asks), 0)::int from public.demand_signals) as demand,
           (select count(*)::int from public.candidates) as candidates,
           (select count(*)::int from public.usage_counters) as usage,
           (select count(*)::int from public.pitches) as pitches,
           (select count(*)::int from public.bookings) as bookings`)[0]!;

const inWestlands = (planId: string) =>
  env.admin.sql`update public.plans set area_id = (select id from public.areas where name = 'Westlands' limit 1) where id = ${planId}`;

describe("a guest asks Tilly", () => {
  it.each([["all", null], ["agent", "finder"]] as const)("pwfix-pause: %s %s paused: Tilly says it is off, and none of today's questions is used", async (scope, target) => {
    const p = await plan();
    const g = await join(p.code);
    await pause(env, scope, target);
    try {
      // One more than a guest has in a day: a counted question would be refused.
      for (let i = 0; i <= GUEST.askPerGuest[0].max; i++) {
        expect(await askAs(g, p.params, "rooftop drinks")).toMatchObject({ kind: "nothing", message: expect.stringMatching(/off for now/), picks: [] });
      }
    } finally {
      await lift(env);
    }
    expect((await askAs(g, p.params, "rooftop drinks")).picks.length).toBeGreaterThan(0);
  });

  it("answers from the plan's own area and time, calls no model and writes nothing", async () => {
    const p = await plan();
    await inWestlands(p.id);
    const g = await join(p.code);
    const before = await written(env);
    const calls = env.model.calls.length;
    const findThings = vi.spyOn(env.rt.catalog, "findThings");
    // The question names another area and day; the plan's own are used.
    const a = await askAs(g, p.params, "rooftop drinks in Karen next week");
    expect(a.kind).toBe("picks");
    expect(a.picks.map((x) => x.refId).some((id) => rooftops.includes(id))).toBe(true);
    expect(a.message).toContain("Westlands");
    expect(a.message).not.toContain("Karen");
    const [request] = findThings.mock.calls[0]!;
    expect(request).toMatchObject({ window: "day", where: { areas: expect.arrayContaining(["westlands"]) }, for: { plan: p.id } });
    findThings.mockRestore();
    expect(env.model.calls.length).toBe(calls);
    expect(await written(env)).toEqual(before);
  });

  it("uses and says nothing of any member's diet, allergy, budget, start or name", async () => {
    const p = await plan();
    await inWestlands(p.id);
    await env.admin.sql`update public.users set first_name = 'Zzplantedname' where id = ${p.host.userId}`;
    await env.admin.sql`insert into public.consents (user_id, type, granted, wording_version, surface)
                        values (${p.host.userId}, 'sensitive_profile', true, 'v1', 'test')`;
    await env.admin.sql`insert into public.user_sensitive (user_id, diet, allergies, usual_spend_minor)
                        values (${p.host.userId}, '{vegan}', '{zzplantedallergen}', 12300)`;
    await env.admin.sql`insert into public.plan_private_needs (plan_id, user_id, budget_cap_minor, currency, not_tonight)
                        values (${p.id}, ${p.host.userId}, 12300, 'KES', '{zzplantednot}')`;
    const [start] = await env.admin.sql<{ id: string }[]>`
      update public.plan_private_needs
         set start_area_id = (select id from public.areas where name = 'Karen' limit 1),
             start_point = extensions.st_setsrid(extensions.st_makepoint(36.70433, -1.31877), 4326)::extensions.geography
       where plan_id = ${p.id} and user_id = ${p.host.userId}
      returning start_area_id as id`;
    expect(start!.id).toBeTruthy();
    const g = await join(p.code);
    const findThings = vi.spyOn(env.rt.catalog, "findThings");
    const calls = env.model.calls.length;
    const a = await askAs(g, p.params, "rooftop drinks");
    // None of these places is tagged vegan and each costs 1,500: either limit would have dropped them.
    expect(a.picks.map((x) => x.refId).some((id) => rooftops.includes(id))).toBe(true);
    for (const given of [a, findThings.mock.calls]) {
      expect(JSON.stringify(given)).not.toMatch(/zzplanted|vegan|your needs|karen|36\.70433|1\.31877|36\.705|1\.32/i);
      expect(JSON.stringify(given)).not.toContain(start!.id);
      expect(withoutIds(given)).not.toMatch(/123|12,300/);
    }
    findThings.mockRestore();
    expect(env.model.calls.length).toBe(calls);
    expect(JSON.stringify(env.model.calls)).not.toMatch(/zzplanted/i);
  });

  it("says when it does not know, and turns down what is not about going out", async () => {
    const p = await plan();
    await inWestlands(p.id);
    const g = await join(p.code);
    const before = await written(env);
    expect(await askAs(g, p.params, "hmm ok then")).toMatchObject({ kind: "unsure", picks: [] });
    const none = await askAs(g, p.params, "pottery class");
    expect(none.kind).toBe("nothing");
    expect(none.message).toMatch(/couldn't find|don't know/);
    expect(await askAs(g, p.params, "who won the election")).toMatchObject({ kind: "refused", picks: [] });
    expect(await written(env)).toEqual(before);
  });

  it("in an area staff have left out for the plan's time, says so and names nothing there", async () => {
    const p = await plan();
    await inWestlands(p.id);
    const g = await join(p.code);
    const [advisory] = await env.admin.sql<{ id: string }[]>`
      insert into public.area_advisories (area_id, first_day, last_day, level, message)
      select id, (now() at time zone 'Africa/Nairobi')::date, (now() at time zone 'Africa/Nairobi')::date + 3, 'hide', 'Made-up test advisory for this area.'
        from public.areas where name = 'Westlands' limit 1
      returning id`;
    try {
      const a = await askAs(g, p.params, "rooftop drinks");
      expect(a.picks.map((x) => x.refId).filter((id) => rooftops.includes(id))).toEqual([]);
      expect(a.message).toContain("Made-up test advisory for this area.");
    } finally {
      await env.admin.sql`delete from public.area_advisories where id = ${advisory!.id}`;
    }
  });

  it("past the guest's daily limit is 429, nothing runs, and the plan's allowance is not used", async () => {
    const p = await plan();
    await inWestlands(p.id);
    const g = await join(p.code);
    for (let i = 0; i < GUEST.askPerGuest[0].max; i++) await askAs(g, p.params, "rooftop drinks");
    const findThings = vi.spyOn(env.rt.catalog, "findThings");
    const search = vi.spyOn(env.rt.catalog, "search");
    for (let i = 0; i < 3; i++) {
      const err = await expectApiError(askAs(g, p.params, "rooftop drinks"), 429, "rate_limited");
      expect(err.message).toContain("tomorrow");
    }
    expect(findThings).not.toHaveBeenCalled();
    expect(search).not.toHaveBeenCalled();
    findThings.mockRestore();
    search.mockRestore();
    // 10 asks were counted for the plan, not 13: another 30 fit.
    for (let i = 0; i < GUEST.askPerPlan[0].max - GUEST.askPerGuest[0].max; i++) await env.deps.limiter.hit(GUEST.askPerPlan, `plan:${p.id}`);
    const other = await join(p.code, "Test Other");
    const spy = vi.spyOn(env.rt.catalog, "findThings");
    const err = await expectApiError(askAs(other, p.params, "rooftop drinks"), 429, "rate_limited");
    expect(err.message).toContain("This plan");
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });

  it("is refused without this plan's token, for a removed guest, a switched-off link and a happened plan", async () => {
    const p = await plan();
    const other = await plan();
    const g = await join(p.code);
    const spy = vi.spyOn(env.rt.catalog, "findThings");
    await expectApiError(askAs(caller(env), p.params, "rooftop"), 401, "guest_token_invalid");
    await expectApiError(askAs(g, other.params, "rooftop"), 401, "guest_token_invalid");
    await expectApiError(g.client.call("findGuestSpots", { params: other.params, query: { q: "Test" } }), 401, "guest_token_invalid");
    await expectApiError(caller(env).client.call("findGuestSpots", { params: p.params, query: { q: "Test" } }), 401, "guest_token_invalid");
    await env.admin.sql`update public.plans set status = 'happened' where id = ${p.id}`;
    await expectApiError(askAs(g, p.params, "rooftop"), 409, "plan_closed");
    await env.admin.sql`update public.plans set status = 'voting' where id = ${p.id}`;
    await settings(p.id, { anyone_with_link: false });
    await expectApiError(askAs(g, p.params, "rooftop"), 404, "link_gone");
    await settings(p.id, { anyone_with_link: true });
    await p.host.client.call("removeGuest", { params: { planId: p.id, guestId: g.guestId } });
    await expectApiError(askAs(g, p.params, "rooftop"), 401, "guest_token_invalid");
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });
});

describe("a guest looks for a spot", () => {
  it("matches names as typed, listed places only", async () => {
    const p = await plan();
    const g = await join(p.code);
    const mine = await spot();
    const find = (q: string) => g.client.call("findGuestSpots", { params: p.params, query: { q } });
    const [row] = await env.admin.sql<{ name: string }[]>`select name from public.places where id = ${mine}`;
    expect((await find(row!.name.toUpperCase())).spots).toEqual([expect.objectContaining({ placeId: mine })]);
    // Wildcards are letters like any other.
    expect((await find("%%")).spots).toEqual([]);
    expect((await find("__")).spots).toEqual([]);
    await env.admin.sql`update public.places set listing_status = 'hidden' where id = ${mine}`;
    expect((await find(row!.name)).spots).toEqual([]);
  });

  it("does not find a place the reader's rule hid (flats, a school), and finds it again once it is shown (pxl6r)", async () => {
    const p = await plan();
    const g = await join(p.code);
    const mine = await spot();
    const [row] = await env.admin.sql<{ name: string }[]>`select name from public.places where id = ${mine}`;
    const find = async () => (await g.client.call("findGuestSpots", { params: p.params, query: { q: row!.name } })).spots.map((s) => s.placeId);
    await env.admin.sql`select private.place_rule_hide(${mine}, 'home_name', 'court', 'test')`;
    expect(await find()).toEqual([]);
    await env.admin.sql`select private.place_rule_show(${mine}, 'undo')`;
    expect(await find()).toEqual([mine]);
  });
});

describe("the plan's time as Tilly reads it", () => {
  it("is the city's date and the part of the day", () => {
    const at = (iso: string) => whenOf({ start: new Date(iso), date: null });
    expect(at("2026-12-11T16:30:00Z")).toEqual({ kind: "date", date: "2026-12-11", partOfDay: "night" });
    // 01:00 on Saturday in Nairobi is still Friday night.
    expect(at("2026-12-11T22:00:00Z")).toEqual({ kind: "date", date: "2026-12-11", partOfDay: "late" });
    expect(at("2026-12-12T09:30:00Z")).toEqual({ kind: "date", date: "2026-12-12", partOfDay: "afternoon" });
    expect(whenOf({ start: null, date: "2026-12-12" })).toEqual({ kind: "date", date: "2026-12-12" });
    expect(whenOf({ start: null, date: null })).toBeUndefined();
  });
});
