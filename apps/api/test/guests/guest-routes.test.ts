/** Guest-token routes. Needs the database (G2 schema applied): run with `pnpm --filter api test:db`. */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { testCode } from "../contract/bookings-self-helpers";
import { caller, expectApiError, seedPlaces, signIn, testEnv, tomorrowEvening, type TestEnv } from "../helpers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => env.close());

async function simplePlan() {
  const a = await signIn(env);
  const { plan } = await a.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening(), preset: "simple" } });
  const places = await seedPlaces(env, 2);
  const pitched = [];
  for (const placeId of places) pitched.push((await a.client.call("createPitch", { params: { planId: plan.id }, body: { placeId } })).pitch.id);
  return { a, plan, code: plan.linkCode!, pitched };
}

/** A light guest who joined an open plan; `decide` then locks it on the first option. */
async function joinedGuest() {
  const plan = await simplePlan();
  const joined = await caller(env).client.call("joinGuestPlan", { params: { linkCode: plan.code }, body: {} });
  const g = caller(env, { headers: { "x-guest-token": joined.token } });
  const decide = () => env.admin.sql`update public.plans set status = 'locked', decided_pitch_id = ${plan.pitched[0]!} where id = ${plan.plan.id}`;
  const row = async () => (await env.admin.sql<{ status: string; version: number; visits: number }[]>`
    select status, state_version as version, (select count(*)::int from public.visits v where v.plan_id = p.id) as visits
      from public.plans p where id = ${plan.plan.id}`)[0]!;
  return { ...plan, g, decide, row, params: { linkCode: plan.code } };
}

/** Moves the plan's table time (its proposed window start) to `now + offset`; the night opens 2 hours before it. */
const tableAt = (planId: string, offset: string) =>
  env.admin.sql`update public.plans set agreed_window = null,
    proposed_window = tstzrange(now() + ${offset}::interval, now() + ${offset}::interval + interval '3 hours', '[)') where id = ${planId}`;

describe("a guest's We're here", () => {
  it("is refused before the night opens, and changes neither plan, booking nor timer", async () => {
    for (const offset of ["3 days", "2 hours 5 minutes"]) {
      const { a, plan, g, decide, row, params } = await joinedGuest();
      await decide();
      await tableAt(plan.id, offset);
      const [b] = await env.admin.sql<{ id: string }[]>`
        insert into public.bookings (plan_id, place_id, requested_by, attempt, route, state, requested_slot, party_size, code)
        select ${plan.id}, place_id, ${a.userId}, 1, 'call_self', 'handed_off', now() + ${offset}::interval, 4, ${testCode()}
          from public.pitches where plan_id = ${plan.id} and place_id is not null limit 1 returning id`;
      const snap = async () => ({
        plan: await row(),
        booking: (await env.admin.sql`select state, confirmed_by, updated_at::text as at from public.bookings where id = ${b!.id}`)[0],
        timers: await env.admin.sql`select id, kind, fired_at, result from public.job_timers where target_id = ${plan.id} order by id`,
      });
      const before = await snap();
      await expectApiError(g.client.call("hereGuestPlan", { params }), 409, "conflict");
      expect(await snap()).toEqual(before);
      expect(before.plan).toMatchObject({ status: "locked", visits: 0 });
    }
  });

  it("is open from 2 hours before the table time", async () => {
    const { plan, g, decide, row, params } = await joinedGuest();
    await decide();
    await tableAt(plan.id, "1 hour 55 minutes");
    expect(await g.client.call("hereGuestPlan", { params })).toMatchObject({ status: "happened" });
    expect(await row()).toMatchObject({ status: "happened", visits: 0 });
  });

  it("ends a decided plan with no visit row, and closes an unanswered self booking; a second tap changes nothing", async () => {
    const { a, plan, g, decide, row, params } = await joinedGuest();
    await decide();
    await tableAt(plan.id, "1 hour");
    const [b] = await env.admin.sql<{ id: string }[]>`
      insert into public.bookings (plan_id, place_id, requested_by, attempt, route, state, requested_slot, party_size, code)
      select ${plan.id}, place_id, ${a.userId}, 1, 'call_self', 'handed_off', now() + interval '1 hour', 4, ${testCode()}
        from public.pitches where plan_id = ${plan.id} and place_id is not null limit 1 returning id`;
    const card = await g.client.call("hereGuestPlan", { params });
    expect(card).toMatchObject({ status: "happened", you: { state: "in" } });
    expect(card.winner).not.toBeNull();
    const after = await row();
    expect(after).toMatchObject({ status: "happened", visits: 0 });
    const [booking] = await env.admin.sql<{ state: string; confirmedBy: string }[]>`
      select state, confirmed_by from public.bookings where id = ${b!.id}`;
    expect(booking).toEqual({ state: "completed", confirmedBy: "user_reported" });
    expect((await g.client.call("hereGuestPlan", { params })).status).toBe("happened");
    expect(await row()).toEqual(after);
    // A member who taps afterwards still gets their own visit.
    await a.client.call("nightHere", { params: { planId: plan.id } });
    expect((await row()).visits).toBe(1);
  });

  it("is refused on a plan that is not decided, for a guest who is not in, and without this plan's token", async () => {
    const open = await joinedGuest();
    await expectApiError(open.g.client.call("hereGuestPlan", { params: open.params }), 409, "conflict");
    expect((await open.row()).status).toBe("voting");

    const out = await joinedGuest();
    await out.g.client.call("answerGuestPlan", { params: out.params, body: { state: "out" } });
    await out.decide();
    await tableAt(out.plan.id, "1 hour"); // inside the window: only the "not in" rule can refuse
    await expectApiError(out.g.client.call("hereGuestPlan", { params: out.params }), 409, "conflict");

    const held = await joinedGuest();
    await env.admin.sql`update public.plan_guests set join_approved = false where plan_id = ${held.plan.id}`;
    await held.decide();
    await tableAt(held.plan.id, "1 hour"); // inside the window: only the "not approved" rule can refuse
    await expectApiError(held.g.client.call("hereGuestPlan", { params: held.params }), 409, "conflict");

    const d = await joinedGuest();
    await d.decide();
    await expectApiError(caller(env).client.call("hereGuestPlan", { params: d.params }), 401, "guest_token_invalid");
    await expectApiError(out.g.client.call("hereGuestPlan", { params: d.params }), 401, "guest_token_invalid");
    for (const p of [out, held, d]) expect(await p.row()).toMatchObject({ status: "locked", visits: 0 });
    await env.admin.sql`update public.plans set status = 'cancelled' where id = ${d.plan.id}`;
    await expectApiError(d.g.client.call("hereGuestPlan", { params: d.params }), 409, "plan_closed");
  });
});

describe("guest routes", () => {
  it("join gives a token once; the card needs it for names; a wrong token is 401; an unknown link is 404", async () => {
    const { code, plan } = await simplePlan();
    const stranger = caller(env);
    const before = await stranger.client.call("getGuestPlan", { params: { linkCode: code } });
    expect(before).toMatchObject({ planId: plan.id, you: null, names: null });
    const joined = await stranger.client.call("joinGuestPlan", { params: { linkCode: code }, body: { firstName: "Amani" } });
    expect(joined.card.you).toEqual({ firstName: "Amani", state: "in" });
    const g = caller(env, { headers: { "x-guest-token": joined.token } });
    expect((await g.client.call("getGuestPlan", { params: { linkCode: code } })).names).toContain("Amani");
    await expectApiError(caller(env, { headers: { "x-guest-token": "gst_" + "x".repeat(30) } }).client.call("getGuestPlan", { params: { linkCode: code } }), 401, "guest_token_invalid");
    await expectApiError(stranger.client.call("getGuestPlan", { params: { linkCode: "NoSuchLink1" } }), 404, "link_gone");
    // A token of another plan is not a guest of this one.
    const other = await simplePlan();
    await expectApiError(g.client.call("getGuestPlan", { params: { linkCode: other.code } }), 401, "guest_token_invalid");
  });

  it("simple mode: In is the pick and moves; Out clears the pick and the guest stops counting", async () => {
    const { code, pitched } = await simplePlan();
    const j = await caller(env).client.call("joinGuestPlan", { params: { linkCode: code }, body: {} });
    const g = caller(env, { headers: { "x-guest-token": j.token } });
    const p = { linkCode: code };
    let card = await g.client.call("voteGuestPlan", { params: p, body: { pitchId: pitched[0]!, value: "in" } });
    expect(card.options.map((o) => o.picked)).toEqual([true, false]);
    card = await g.client.call("voteGuestPlan", { params: p, body: { pitchId: pitched[1]!, value: "in" } });
    expect(card.options.map((o) => o.picked)).toEqual([false, true]);
    expect(card.options[1]!.counts).toMatchObject({ in: 1 });
    const inBefore = card.inCount;
    card = await g.client.call("answerGuestPlan", { params: p, body: { state: "out" } });
    expect(card.you!.state).toBe("out");
    expect(card.options.every((o) => !o.picked)).toBe(true);
    expect(card.inCount).toBe(inBefore - 1);
    expect(card.options.every((o) => (o.counts?.in ?? 0) === 0)).toBe(true);
    // Back in on the same place.
    card = await g.client.call("voteGuestPlan", { params: p, body: { pitchId: pitched[1]!, value: "in" } });
    expect(card.you!.state).toBe("in");
    expect(card.options[1]!.picked).toBe(true);
  });

  it("rename, a bad option and a locked plan: out and in are still taken, a vote is not", async () => {
    const { a, code, plan, pitched } = await simplePlan();
    const j = await caller(env).client.call("joinGuestPlan", { params: { linkCode: code }, body: {} });
    const g = caller(env, { headers: { "x-guest-token": j.token } });
    expect((await g.client.call("renameGuest", { params: { linkCode: code }, body: { firstName: "Zuri" } })).you!.firstName).toBe("Zuri");
    await expectApiError(g.client.call("voteGuestPlan", { params: { linkCode: code }, body: { pitchId: "00000000-0000-4000-8000-000000000000", value: "in" } }), 400);
    await env.admin.sql`update public.plans set status = 'locked', decided_pitch_id = ${pitched[0]!} where id = ${plan.id}`;
    expect((await g.client.call("answerGuestPlan", { params: { linkCode: code }, body: { state: "out" } })).you!.state).toBe("out");
    await expectApiError(g.client.call("voteGuestPlan", { params: { linkCode: code }, body: { pitchId: pitched[1]!, value: "in" } }), 409, "plan_closed");
    const card = await g.client.call("getGuestPlan", { params: { linkCode: code } });
    expect(card.winner?.pitchId).toBe(pitched[0]);
    // A group-loop plan takes a late join once decided, as for members (joinPlan).
    expect((await caller(env).client.call("joinGuestPlan", { params: { linkCode: code }, body: {} })).card.you!.state).toBe("in");
    // A plan that is not on the group loop is not opened by the guest routes at all (main's loadPlan).
    await env.admin.sql`update public.plans set settings = settings - 'loop' where id = ${plan.id}`;
    await expectApiError(g.client.call("getGuestPlan", { params: { linkCode: code } }), 404, "link_gone");
    await expectApiError(caller(env).client.call("joinGuestPlan", { params: { linkCode: code }, body: {} }), 404, "link_gone");
    void a;
  });

  it("an RSVP plan is locked from the start and a guest can join and answer it (fixz)", async () => {
    const a = await signIn(env);
    const [placeId] = await seedPlaces(env, 1);
    const { plan } = await a.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening(), shape: "rsvp", options: [placeId!] } });
    expect(plan.status).toBe("locked");
    const p = { linkCode: plan.linkCode! };
    const j = await caller(env).client.call("joinGuestPlan", { params: p, body: {} });
    expect(j.card).toMatchObject({ shape: "rsvp", status: "locked", you: { state: "in" } });
    const g = caller(env, { headers: { "x-guest-token": j.token } });
    expect((await g.client.call("answerGuestPlan", { params: p, body: { state: "out" } })).you!.state).toBe("out");
  });

  it("a withdrawn option is not shown and a vote on it is refused (r-c2 #2)", async () => {
    const { code, plan, pitched } = await simplePlan();
    await env.admin.sql`update public.pitches set status = 'withdrawn' where id = ${pitched[1]!}`;
    const j = await caller(env).client.call("joinGuestPlan", { params: { linkCode: code }, body: {} });
    const g = caller(env, { headers: { "x-guest-token": j.token } });
    const card = await g.client.call("getGuestPlan", { params: { linkCode: code } });
    expect(card.options.map((o) => o.pitchId)).toEqual([pitched[0]]);
    await expectApiError(g.client.call("voteGuestPlan", { params: { linkCode: code }, body: { pitchId: pitched[1]!, value: "in" } }), 400);
    void plan;
  });

  it("a party link code does not open the plan guest routes (r-c2 #3)", async () => {
    const { code, plan } = await simplePlan();
    await env.admin.sql`update public.plans set kind = 'party' where id = ${plan.id}`;
    await expectApiError(caller(env).client.call("joinGuestPlan", { params: { linkCode: code }, body: {} }), 404, "link_gone");
  });

});

/** A group-loop plan, made through the real create route. An RSVP plan is locked as it is made. */
async function loopPlan(shape: "pick_place" | "rsvp") {
  const a = await signIn(env);
  const places = await seedPlaces(env, shape === "rsvp" ? 1 : 2);
  const { plan } = await a.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening(), shape, options: places } });
  return { a, plan, code: plan.linkCode! };
}
const join = (code: string) => caller(env).client.call("joinGuestPlan", { params: { linkCode: code }, body: {} });
const as = (tok: string) => caller(env, { headers: { "x-guest-token": tok } }).client;
const setStatus = (planId: string, status: string) => env.admin.sql`update public.plans set status = ${status} where id = ${planId}`;
const decidedPitch = async (planId: string) =>
  (await env.admin.sql`select decided_pitch_id::text as id from public.plans where id = ${planId}`)[0]!.id as string;

describe("guests on a decided plan", () => {
  it("a new guest joins a locked RSVP plan, answers in, then out; it never takes a vote", async () => {
    const { code, plan } = await loopPlan("rsvp");
    const params = { linkCode: code };
    const j = await join(code);
    expect(j.card).toMatchObject({ status: "locked", shape: "rsvp", you: { state: "in" } });
    const before = j.card.inCount;
    const g = as(j.token);
    expect((await g.call("answerGuestPlan", { params, body: { state: "in" } })).you!.state).toBe("in");
    const out = await g.call("answerGuestPlan", { params, body: { state: "out" } });
    expect(out.you!.state).toBe("out");
    expect(out.inCount).toBe(before - 1);
    const winner = await decidedPitch(plan.id);
    await expectApiError(g.call("voteGuestPlan", { params, body: { pitchId: winner, value: "in" } }), 409, "conflict");
    expect(await decidedPitch(plan.id)).toBe(winner);
  });

  for (const status of ["locked", "booking", "booked"] as const) {
    it(`a ${status} plan: a late join, answers and a name are taken; a vote is not and the place stays`, async () => {
      const { code, plan } = await loopPlan("pick_place");
      const params = { linkCode: code };
      const early = await join(code);
      const [first, second] = early.card.options.map((o) => o.pitchId);
      await as(early.token).call("voteGuestPlan", { params, body: { pitchId: first!, value: "in" } });
      await env.admin.sql`update public.plans set status = ${status}, decided_pitch_id = ${first!} where id = ${plan.id}`;

      const late = await join(code);
      expect(late.card.you!.state).toBe("in");
      expect((await as(late.token).call("renameGuest", { params, body: { firstName: "Zuri" } })).you!.firstName).toBe("Zuri");

      // "Out" clears the pick, also after the lock; saying in again keeps no old pick.
      const g = as(early.token);
      expect((await g.call("answerGuestPlan", { params, body: { state: "out" } })).you!.state).toBe("out");
      const kept = await env.admin.sql`select count(*)::int as n from public.votes where plan_id = ${plan.id} and kind = 'pick'`;
      expect(kept[0]!.n).toBe(0);
      const back = await g.call("answerGuestPlan", { params, body: { state: "in" } });
      expect(back.you!.state).toBe("in");
      expect(back.options[0]!.picked).toBe(false);
      expect(back.options[0]!.mine).toBeNull();
      expect((await g.call("renameGuest", { params, body: { firstName: "Amani" } })).you!.firstName).toBe("Amani");

      await expectApiError(g.call("voteGuestPlan", { params, body: { pitchId: second!, value: "in" } }), 409, "plan_closed");
      await expectApiError(as(late.token).call("voteGuestPlan", { params, body: { pitchId: second!, value: "in" } }), 409, "plan_closed");
      expect(await decidedPitch(plan.id)).toBe(first);
    });
  }

  it("a happened or called-off plan refuses join, answer and name; an expired one is link_gone", async () => {
    const { code, plan } = await loopPlan("rsvp");
    const params = { linkCode: code };
    const g = as((await join(code)).token);
    const changes = () => [
      () => join(code),
      () => g.call("answerGuestPlan", { params, body: { state: "out" } }),
      () => g.call("renameGuest", { params, body: { firstName: "Zuri" } }),
    ];
    await setStatus(plan.id, "happened");
    for (const change of changes()) await expectApiError(change(), 409, "plan_closed");
    await setStatus(plan.id, "cancelled");
    for (const change of changes()) await expectApiError(change(), 409, "plan_closed");
    await setStatus(plan.id, "expired");
    for (const change of changes()) await expectApiError(change(), 404, "link_gone");
  });

  it("a full plan and a switched-off link still refuse a late join", async () => {
    const full = await loopPlan("rsvp");
    await env.admin.sql`update public.plans set max_members = 2 where id = ${full.plan.id}`;
    await join(full.code); // the organiser and one guest
    await expectApiError(join(full.code), 409, "plan_full");

    const off = await loopPlan("rsvp");
    await env.admin.sql`update public.plans set settings = settings || '{"anyone_with_link": false}'::jsonb where id = ${off.plan.id}`;
    await expectApiError(join(off.code), 404, "link_gone");
  });
});
