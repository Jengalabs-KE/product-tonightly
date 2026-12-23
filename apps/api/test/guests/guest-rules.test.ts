/**
 * Guest-token routes: the rules kept on top of the first guest page routes (join limit per plan,
 * approval-needed plans, group-loop plans only, link switched off, token checks, active pitches,
 * RSVP plans, out guests). Needs the database: run with `pnpm --filter api test:db`.
 * Every name, phone number and place here is made up.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { caller, seedPlaces, signIn, testEnv, tomorrowEvening, type Caller, type TestEnv } from "../helpers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => env.close());

/** A Plan on the group loop with made-up places. */
async function newPlan(opts: { mode?: "simple" | "open"; places?: number; friends?: number } = {}) {
  const places = await seedPlaces(env, opts.places ?? 3);
  const org = await signIn(env);
  const { plan } = await org.client.call("createPlan", {
    body: { occasion: "dinner", ...tomorrowEvening(), preset: "simple", ...(opts.mode ? { mode: opts.mode } : {}), options: places },
  });
  const { pitches } = await org.client.call("listPitches", { params: { planId: plan.id } });
  const friends: Awaited<ReturnType<typeof signIn>>[] = [];
  for (let i = 0; i < (opts.friends ?? 0); i++) {
    const f = await signIn(env);
    await f.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
    friends.push(f);
  }
  return { org, plan, code: plan.linkCode!, pitchIds: pitches.map((p) => p.id), friends };
}

/** An RSVP plan: one place, locked from the moment it is shared. */
async function rsvpPlan() {
  const [place] = await seedPlaces(env, 1);
  const org = await signIn(env);
  const { plan } = await org.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening(), shape: "rsvp", options: [place!] } });
  const { pitches } = await org.client.call("listPitches", { params: { planId: plan.id } });
  return { org, plan, code: plan.linkCode!, pitchId: pitches[0]!.id };
}

/** A browser holding a guest token for one plan. */
function withToken(token: string | null): Caller {
  return caller(env, token ? { headers: { "x-guest-token": token } } : {});
}

async function join(code: string, firstName?: string) {
  const r = await caller(env).client.call("joinGuestPlan", { params: { linkCode: code }, body: firstName ? { firstName } : {} });
  return { ...r, who: withToken(r.token) };
}

const vote = (who: Caller, code: string, pitchId: string, value: "in" | "maybe" | "pass") =>
  who.client.call("voteGuestPlan", { params: { linkCode: code }, body: { pitchId, value } });

const card = (who: Caller, code: string) => who.client.call("getGuestPlan", { params: { linkCode: code } });

/** A raw call must fail with this status and code, and with a plain message (no stack, no SQL). */
async function expectRaw(res: Response, status: number, code?: string) {
  const text = await res.text();
  expect(res.status, text).toBe(status);
  const body = JSON.parse(text) as { error: { code: string; message: string } };
  if (code) expect(body.error.code).toBe(code);
  expect(text).not.toMatch(/\bat\s+\S+\s+\(|node_modules|select |public\.|stack/i);
  return body.error;
}

/** All five routes answer 404 `link_gone`, with and without a guest's token. */
async function expectGoneEverywhere(code: string, who: Caller, pitchId: string) {
  const base = `/guest/plans/${code}`;
  await expectRaw(await caller(env).raw("GET", base), 404, "link_gone");
  await expectRaw(await who.raw("GET", base), 404, "link_gone");
  await expectRaw(await caller(env).raw("POST", `${base}/join`, {}), 404, "link_gone");
  await expectRaw(await who.raw("PUT", `${base}/vote`, { pitchId, value: "in" }), 404, "link_gone");
  await expectRaw(await who.raw("PUT", `${base}/answer`, { state: "out" }), 404, "link_gone");
  await expectRaw(await who.raw("PUT", `${base}/name`, { firstName: "Late" }), 404, "link_gone");
}

const guestRows = async (planId: string) =>
  (await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.plan_guests where plan_id = ${planId}`)[0]!.n;
const guestVotes = async (planId: string) =>
  (await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.votes where plan_id = ${planId} and guest_id is not null`)[0]!.n;

describe("join limit and approval", () => {
  it("21 joins on one plan: the 21st is 429 and writes nothing, and a join on another plan still works", async () => {
    const A = await newPlan();
    const B = await newPlan();
    // The default max_members (40) leaves room for these joins.
    const c = caller(env);
    for (let i = 0; i < 20; i++) expect((await c.raw("POST", `/guest/plans/${A.code}/join`, {})).status).toBe(201);
    await expectRaw(await c.raw("POST", `/guest/plans/${A.code}/join`, {}), 429, "rate_limited");
    // The limit is per plan, not per address: another caller is refused too, and another plan is not touched.
    await expectRaw(await caller(env).raw("POST", `/guest/plans/${A.code}/join`, {}), 429, "rate_limited");
    expect((await c.raw("POST", `/guest/plans/${B.code}/join`, {})).status).toBe(201);
    expect(await guestRows(A.plan.id)).toBe(20);
    // Joins older than an hour do not count.
    await env.admin.sql`update public.plan_guest_counts set joined_at = array(select t - interval '2 hours' from unnest(joined_at) t) where plan_id = ${A.plan.id}`;
    expect((await c.raw("POST", `/guest/plans/${A.code}/join`, {})).status).toBe(201);
  });

  it("a join on an approval-needed plan is refused and writes no guest row", async () => {
    const { plan, code } = await newPlan();
    await env.admin.sql`update public.plans set settings = settings || '{"approval_needed": true}'::jsonb where id = ${plan.id}`;
    const err = await expectRaw(await caller(env).raw("POST", `/guest/plans/${code}/join`, { firstName: "Held" }), 409, "join_needs_approval");
    expect(err.message).toBe("Ask the organiser to add you.");
    expect(await guestRows(plan.id)).toBe(0);
  });

  it("a plan that is full takes no more guests", async () => {
    const { plan, code } = await newPlan();
    await env.admin.sql`update public.plans set max_members = 2 where id = ${plan.id}`;
    await join(code, "First");
    await expectRaw(await caller(env).raw("POST", `/guest/plans/${code}/join`, {}), 409, "plan_full");
  });

  it("a held guest (made before approval was switched on) does not count and sees no names until approved", async () => {
    const { org, plan, code, pitchIds } = await newPlan();
    await org.client.call("castVote", { params: { planId: plan.id, pitchId: pitchIds[0]! }, body: { value: "in" } });
    const g = await join(code, "Held");
    // The API cannot make a held guest any more; set one up with SQL to keep the counting rule covered.
    await env.admin.sql`update public.plan_guests set join_approved = false where plan_id = ${plan.id}`;
    const held = await card(g.who, code);
    expect(held.you).toEqual({ firstName: "Held", state: "in" });
    expect(held.names).toBeNull();
    expect(held.inCount).toBe(1); // only the organiser
    const c = await vote(g.who, code, pitchIds[0]!, "in");
    expect(c.options.find((o) => o.pitchId === pitchIds[0])!.counts).toEqual({ in: 1, maybe: 0, pass: 0 });
    await env.admin.sql.begin(async (tx) => {
      await tx`select set_config('tonightly.actor', ${org.userId}, true)`;
      await tx`update public.plan_guests set join_approved = true where plan_id = ${plan.id}`;
    });
    const ok = await card(g.who, code);
    expect(ok.names).toEqual(expect.arrayContaining(["Held"]));
    expect(ok.options.find((o) => o.pitchId === pitchIds[0])!.counts).toEqual({ in: 2, maybe: 0, pass: 0 });
  });
});

describe("which plans a link opens", () => {
  it("a plan that is not on the group loop is 404 link_gone on all five routes", async () => {
    const { plan, code, pitchIds } = await newPlan();
    const g = await join(code, "Early");
    await env.admin.sql`update public.plans set settings = settings - 'loop' where id = ${plan.id}`;
    await expectGoneEverywhere(code, g.who, pitchIds[0]!);
    expect(await guestVotes(plan.id)).toBe(0);
    // Another loop value is no better; back on 'v2' the card reads again.
    await env.admin.sql`update public.plans set settings = settings || '{"loop": "v1"}'::jsonb where id = ${plan.id}`;
    await expectGoneEverywhere(code, g.who, pitchIds[0]!);
    await env.admin.sql`update public.plans set settings = settings || '{"loop": "v2"}'::jsonb where id = ${plan.id}`;
    expect((await card(g.who, code)).you!.firstName).toBe("Early");
  });

  it("a party's link is not a plan link: 404 on all five routes", async () => {
    const { plan, code, pitchIds } = await newPlan();
    const g = await join(code, "Sherehe");
    await env.admin.sql`update public.plans set kind = 'party' where id = ${plan.id}`;
    await expectGoneEverywhere(code, g.who, pitchIds[0]!);
  });

  it("a link switched off refuses every call, including a guest who joined earlier", async () => {
    const { plan, code, pitchIds } = await newPlan();
    const g = await join(code, "Chui");
    await vote(g.who, code, pitchIds[0]!, "in");
    await env.admin.sql`update public.plans set settings = settings || '{"anyone_with_link": false}'::jsonb where id = ${plan.id}`;
    await expectGoneEverywhere(code, g.who, pitchIds[1]!);
    const [row] = await env.admin.sql<{ state: string; firstName: string }[]>`select state, first_name from public.plan_guests where plan_id = ${plan.id}`;
    expect(row).toEqual({ state: "in", firstName: "Chui" });
    expect(await guestVotes(plan.id)).toBe(1);
    // A settings row without the flag at all is off too.
    await env.admin.sql`update public.plans set settings = settings - 'anyone_with_link' where id = ${plan.id}`;
    await expectGoneEverywhere(code, g.who, pitchIds[1]!);
    // Turned on again, the same token works again.
    await env.admin.sql`update public.plans set settings = settings || '{"anyone_with_link": true}'::jsonb where id = ${plan.id}`;
    expect((await card(g.who, code)).you!.firstName).toBe("Chui");
  });

  it("a cancelled plan says it was called off, with nothing else in it; every change is 409", async () => {
    const { plan, code, pitchIds } = await newPlan();
    const g = await join(code);
    await env.admin.sql`update public.plans set status = 'cancelled' where id = ${plan.id}`;
    const base = `/guest/plans/${code}`;
    for (const who of [caller(env), g.who]) {
      const res = await who.raw("GET", base);
      expect(res.status).toBe(200);
      expect(await res.json()).toMatchObject({ status: "cancelled", options: [], winner: null, organiser: null, names: null, inCount: 0 });
    }
    await expectRaw(await caller(env).raw("POST", `${base}/join`, {}), 409, "plan_closed");
    await expectRaw(await g.who.raw("PUT", `${base}/vote`, { pitchId: pitchIds[0]!, value: "in" }), 409, "plan_closed");
    await expectRaw(await g.who.raw("PUT", `${base}/answer`, { state: "out" }), 409, "plan_closed");
    await expectRaw(await g.who.raw("PUT", `${base}/name`, { firstName: "Late" }), 409, "plan_closed");
  });

  it("an expired plan is gone: every route is 404", async () => {
    const { plan, code, pitchIds } = await newPlan();
    const g = await join(code);
    await env.admin.sql`update public.plans set status = 'expired' where id = ${plan.id}`;
    await expectGoneEverywhere(code, g.who, pitchIds[0]!);
  });
});

describe("a token opens one plan", () => {
  it("a token for plan A is refused on plan B, on reads and on every change", async () => {
    const A = await newPlan();
    const B = await newPlan();
    const ga = await join(A.code, "Ada");
    const path = (c: string, p = "") => `/guest/plans/${c}${p}`;
    await expectRaw(await ga.who.raw("GET", path(B.code)), 401, "guest_token_invalid");
    await expectRaw(await ga.who.raw("PUT", path(B.code, "/vote"), { pitchId: B.pitchIds[0], value: "in" }), 401, "guest_token_invalid");
    await expectRaw(await ga.who.raw("PUT", path(B.code, "/answer"), { state: "out" }), 401, "guest_token_invalid");
    await expectRaw(await ga.who.raw("PUT", path(B.code, "/name"), { firstName: "Mallory" }), 401, "guest_token_invalid");
    expect(await guestRows(B.plan.id)).toBe(0);
    // The token still works on its own plan.
    expect((await card(ga.who, A.code)).you!.firstName).toBe("Ada");
  });

  it("no token, a malformed token, a made-up token and a removed guest are all 401", async () => {
    const { code, plan, pitchIds } = await newPlan();
    const g = await join(code);
    const body = { pitchId: pitchIds[0], value: "in" };
    await expectRaw(await caller(env).raw("PUT", `/guest/plans/${code}/vote`, body), 401, "guest_token_invalid");
    await expectRaw(await caller(env).raw("PUT", `/guest/plans/${code}/answer`, { state: "out" }), 401, "guest_token_invalid");
    await expectRaw(await caller(env).raw("PUT", `/guest/plans/${code}/name`, { firstName: "Nobody" }), 401, "guest_token_invalid");
    await expectRaw(await withToken("short").raw("PUT", `/guest/plans/${code}/vote`, body), 401, "guest_token_invalid");
    await expectRaw(await withToken("gst_" + "A".repeat(32)).raw("PUT", `/guest/plans/${code}/vote`, body), 401, "guest_token_invalid");
    // A malformed or made-up token on a read is also refused, never treated as "no token".
    await expectRaw(await withToken("short").raw("GET", `/guest/plans/${code}`), 401, "guest_token_invalid");
    await expectRaw(await withToken("x".repeat(300)).raw("GET", `/guest/plans/${code}`), 401, "guest_token_invalid");
    await expectRaw(await withToken("gst_" + "B".repeat(32)).raw("GET", `/guest/plans/${code}`), 401, "guest_token_invalid");
    // The organiser's own sign-in is not a guest token.
    const org = await signIn(env);
    await expectRaw(await withToken(org.token).raw("GET", `/guest/plans/${code}`), 401, "guest_token_invalid");
    // The guest row is gone: the token stops working.
    await env.admin.sql`delete from public.plan_guests where plan_id = ${plan.id}`;
    await expectRaw(await g.who.raw("GET", `/guest/plans/${code}`), 401, "guest_token_invalid");
  });

  it("a token from before the link was reset stops working, on reads and changes", async () => {
    const { code, plan, pitchIds } = await newPlan();
    const g = await join(code);
    await env.admin.sql`update public.plans set link_reset_at = now() + interval '1 minute' where id = ${plan.id}`;
    await expectRaw(await g.who.raw("GET", `/guest/plans/${code}`), 401, "guest_token_invalid");
    await expectRaw(await g.who.raw("PUT", `/guest/plans/${code}/vote`, { pitchId: pitchIds[0], value: "in" }), 401, "guest_token_invalid");
    await expectRaw(await g.who.raw("PUT", `/guest/plans/${code}/answer`, { state: "out" }), 401, "guest_token_invalid");
    await expectRaw(await g.who.raw("PUT", `/guest/plans/${code}/name`, { firstName: "Old" }), 401, "guest_token_invalid");
    expect(await guestVotes(plan.id)).toBe(0);
    // A reset in the past, before the guest joined, leaves the token alone.
    await env.admin.sql`update public.plans set link_reset_at = now() - interval '1 day' where id = ${plan.id}`;
    expect((await card(g.who, code)).you).not.toBeNull();
  });
});

describe("only active pitches", () => {
  it("a withdrawn or replaced pitch is not shown and cannot be voted on; a pitch of another plan neither", async () => {
    const A = await newPlan();
    const B = await newPlan();
    const g = await join(A.code, "Imani");
    await env.admin.sql`update public.pitches set status = 'withdrawn' where id = ${A.pitchIds[0]!}`;
    await env.admin.sql`update public.pitches set status = 'replaced' where id = ${A.pitchIds[1]!}`;
    expect((await card(g.who, A.code)).options.map((o) => o.pitchId)).toEqual([A.pitchIds[2]]);
    expect((await card(caller(env), A.code)).options.map((o) => o.pitchId)).toEqual([A.pitchIds[2]]);
    const base = `/guest/plans/${A.code}/vote`;
    await expectRaw(await g.who.raw("PUT", base, { pitchId: A.pitchIds[0], value: "in" }), 400, "bad_request");
    await expectRaw(await g.who.raw("PUT", base, { pitchId: A.pitchIds[1], value: "in" }), 400, "bad_request");
    await expectRaw(await g.who.raw("PUT", base, { pitchId: B.pitchIds[0], value: "in" }), 400, "bad_request");
    await expectRaw(await g.who.raw("PUT", base, { pitchId: randomUUID(), value: "in" }), 400, "bad_request");
    expect(await guestVotes(A.plan.id)).toBe(0);
    const ok = await vote(g.who, A.code, A.pitchIds[2]!, "in");
    expect(ok.options).toHaveLength(1);
    expect(ok.options[0]).toMatchObject({ pitchId: A.pitchIds[2], mine: "in", picked: true });
  });
});

describe("decided plans", () => {
  it("a locked dinner plan still reads (with the winner), takes join, answer and name, and refuses a vote", async () => {
    const { plan, code, pitchIds } = await newPlan();
    const g = await join(code, "Ndege");
    await vote(g.who, code, pitchIds[0]!, "in");
    await env.admin.sql`update public.plans set status = 'locked', decided_pitch_id = ${pitchIds[0]!} where id = ${plan.id}`;
    const c = await card(g.who, code);
    expect(c.status).toBe("locked");
    expect(c.winner).toMatchObject({ pitchId: pitchIds[0] });
    const base = `/guest/plans/${code}`;
    // Votes stay closed (the decided place does not change).
    await expectRaw(await g.who.raw("PUT", `${base}/vote`, { pitchId: pitchIds[1], value: "in" }), 409, "plan_closed");
    expect(await guestVotes(plan.id)).toBe(1);
    // A late join, out (clears the pick) and a name are taken, as for members.
    const late = await caller(env).raw("POST", `${base}/join`, { firstName: "Late" });
    expect(late.status).toBe(201);
    const out = await g.who.client.call("answerGuestPlan", { params: { linkCode: code }, body: { state: "out" } });
    expect(out.you!.state).toBe("out");
    expect(out.options.every((o) => o.mine === null && !o.picked)).toBe(true);
    expect(await guestVotes(plan.id)).toBe(0);
    const named = await g.who.client.call("renameGuest", { params: { linkCode: code }, body: { firstName: "Changed" } });
    expect(named.you!.firstName).toBe("Changed");
    const rows = await env.admin.sql<{ firstName: string; state: string }[]>`select first_name, state from public.plan_guests where plan_id = ${plan.id} order by created_at`;
    expect(rows).toEqual([{ firstName: "Changed", state: "out" }, { firstName: "Late", state: "in" }]);
  });

  it("an RSVP plan takes join, answer and name while decided, and refuses votes", async () => {
    const { plan, code, pitchId } = await rsvpPlan();
    const [row] = await env.admin.sql<{ status: string; shape: string }[]>`select status, shape from public.plans where id = ${plan.id}`;
    expect(row).toEqual({ status: "locked", shape: "rsvp" });
    const g = await join(code, "Rsvp");
    expect(g.card.you).toEqual({ firstName: "Rsvp", state: "in" });
    await expectRaw(await g.who.raw("PUT", `/guest/plans/${code}/vote`, { pitchId, value: "in" }), 409, "conflict");
    const out = await g.who.client.call("answerGuestPlan", { params: { linkCode: code }, body: { state: "out" } });
    expect(out.you!.state).toBe("out");
    const back = await g.who.client.call("answerGuestPlan", { params: { linkCode: code }, body: { state: "in" } });
    expect(back.you!.state).toBe("in");
    const named = await g.who.client.call("renameGuest", { params: { linkCode: code }, body: { firstName: "Zawadi" } });
    expect(named.you!.firstName).toBe("Zawadi");
    expect(await guestVotes(plan.id)).toBe(0);
    // Booking and booked are decided too; once it has happened the answers are closed.
    await env.admin.sql`update public.plans set status = 'booked' where id = ${plan.id}`;
    expect((await g.who.client.call("answerGuestPlan", { params: { linkCode: code }, body: { state: "out" } })).you!.state).toBe("out");
    await env.admin.sql`update public.plans set status = 'happened' where id = ${plan.id}`;
    await expectRaw(await g.who.raw("PUT", `/guest/plans/${code}/answer`, { state: "in" }), 409, "plan_closed");
    await expectRaw(await caller(env).raw("POST", `/guest/plans/${code}/join`, {}), 409, "plan_closed");
  });

  it("a pick-a-time plan takes no option votes from a guest", async () => {
    const { plan, code, pitchIds } = await newPlan({ mode: "open" });
    const g = await join(code, "Saa");
    await env.admin.sql`update public.plans set shape = 'pick_time' where id = ${plan.id}`;
    await expectRaw(await g.who.raw("PUT", `/guest/plans/${code}/vote`, { pitchId: pitchIds[0], value: "in" }), 409, "conflict");
    expect(await guestVotes(plan.id)).toBe(0);
    expect((await g.who.client.call("answerGuestPlan", { params: { linkCode: code }, body: { state: "out" } })).you!.state).toBe("out");
  });
});

describe("an out guest", () => {
  it("comes back by voting In only, and sees no `mine` while out", async () => {
    const { code, plan, pitchIds } = await newPlan({ mode: "open" });
    const g = await join(code, "Juma");
    const other = await join(code, "Tumaini");
    await vote(g.who, code, pitchIds[0]!, "in");
    await vote(g.who, code, pitchIds[1]!, "maybe");
    await vote(other.who, code, pitchIds[0]!, "maybe");
    const out = await g.who.client.call("answerGuestPlan", { params: { linkCode: code }, body: { state: "out" } });
    expect(out.you!.state).toBe("out");
    expect(out.names).toBeNull();
    expect(out.options.every((o) => o.mine === null && !o.picked)).toBe(true);
    expect((await card(g.who, code)).options.every((o) => o.mine === null && !o.picked)).toBe(true);
    // Their open votes are kept but stop counting for everyone else.
    expect(await guestVotes(plan.id)).toBe(3);
    expect((await card(other.who, code)).options.find((o) => o.pitchId === pitchIds[0])!.counts).toEqual({ in: 0, maybe: 1, pass: 0 });
    // Maybe or Pass while out is refused and changes nothing.
    await expectRaw(await g.who.raw("PUT", `/guest/plans/${code}/vote`, { pitchId: pitchIds[2], value: "maybe" }), 409, "conflict");
    await expectRaw(await g.who.raw("PUT", `/guest/plans/${code}/vote`, { pitchId: pitchIds[2], value: "pass" }), 409, "conflict");
    expect(await guestVotes(plan.id)).toBe(3);
    // In brings them back, and their answers show and count again.
    const back = await vote(g.who, code, pitchIds[2]!, "in");
    expect(back.you!.state).toBe("in");
    expect(back.options.map((o) => o.mine)).toEqual(["in", "maybe", "in"]);
    expect((await card(other.who, code)).options.find((o) => o.pitchId === pitchIds[0])!.counts).toEqual({ in: 1, maybe: 1, pass: 0 });
  });

  it("simple mode: out clears the pick for everyone; saying in again keeps no old pick", async () => {
    const { org, plan, code, pitchIds } = await newPlan({ friends: 1 });
    const a = await join(code, "Kito");
    const b = await join(code, "Pendo");
    await vote(a.who, code, pitchIds[0]!, "in");
    await vote(b.who, code, pitchIds[0]!, "in");
    const before = await card(b.who, code);
    expect(before.options.find((o) => o.pitchId === pitchIds[0])!.counts).toEqual({ in: 2, maybe: 0, pass: 0 });
    expect(before.inCount).toBe(4);
    const out = await a.who.client.call("answerGuestPlan", { params: { linkCode: code }, body: { state: "out" } });
    expect(out.options.every((o) => !o.picked && o.mine === null)).toBe(true);
    const after = await card(b.who, code);
    expect(after.options.find((o) => o.pitchId === pitchIds[0])!.counts).toEqual({ in: 1, maybe: 0, pass: 0 });
    expect(after.inCount).toBe(3);
    expect(after.names).not.toContain("Kito");
    // The organiser votes on another place: totals come only after your own vote.
    await org.client.call("castVote", { params: { planId: plan.id, pitchId: pitchIds[1]! }, body: { value: "in" } });
    const totals = await org.client.call("planTotals", { params: { planId: plan.id } });
    expect(totals.totals.pitches.find((p) => p.pitchId === pitchIds[0])!.in).toBe(1);
    const back = await a.who.client.call("answerGuestPlan", { params: { linkCode: code }, body: { state: "in" } });
    expect(back.you!.state).toBe("in");
    expect(back.options.every((o) => !o.picked)).toBe(true);
    expect(back.options.find((o) => o.pitchId === pitchIds[0])!.counts).toBeNull();
  });
});

describe("name chips and late joiners", () => {
  /** The organiser adds a name; returns its id. */
  async function addName(org: Caller, planId: string, firstName: string, theyKnow: boolean) {
    const { guests } = await org.client.call("addNamedGuest", { params: { planId }, body: { firstName, theyKnow } });
    return guests.at(-1)!.guestId;
  }
  const claim = (code: string, chipId: string) => caller(env).raw("POST", `/guest/plans/${code}/claim`, { chipId });

  it("chips show only for 'they know' names; a claim puts the visitor in; undo ends the token", async () => {
    const { org, plan, code } = await newPlan();
    const known = await addName(org, plan.id, "Baraka", true);
    const unknown = await addName(org, plan.id, "Neema", false);
    expect((await card(caller(env), code)).chips).toEqual([{ chipId: known, firstName: "Baraka" }]);
    await expectRaw(await claim(code, unknown), 404, "not_found");

    const visitor = caller(env);
    const res = await visitor.client.call("claimGuestName", { params: { linkCode: code }, body: { chipId: known } });
    expect(res.card.you).toEqual({ firstName: "Baraka", state: "in" });
    expect(res.card.chips).toBeUndefined();
    await expectRaw(await claim(code, known), 409, "conflict");
    expect((await card(caller(env), code)).chips).toBeUndefined();

    const mine = withToken(res.token);
    await org.client.call("undoGuestClaim", { params: { planId: plan.id, guestId: known } });
    await expectRaw(await mine.raw("GET", `/guest/plans/${code}`), 401, "guest_token_invalid");
    expect((await card(caller(env), code)).chips).toEqual([{ chipId: known, firstName: "Baraka" }]);
  });

  it("a claimed name can never answer out (409) and stays in the head count; a light guest still can", async () => {
    const { org, plan, code } = await newPlan();
    const id = await addName(org, plan.id, "Baraka", true);
    const res = await caller(env).client.call("claimGuestName", { params: { linkCode: code }, body: { chipId: id } });
    const mine = withToken(res.token);
    const before = (await card(mine, code)).inCount;
    await expectRaw(await mine.raw("PUT", `/guest/plans/${code}/answer`, { state: "out" }), 409, "conflict");
    const after = await card(mine, code);
    expect(after.you).toEqual({ firstName: "Baraka", state: "in" });
    expect(after.inCount).toBe(before);
    const light = await join(code, "Chui");
    expect((await light.who.client.call("answerGuestPlan", { params: { linkCode: code }, body: { state: "out" } })).you!.state).toBe("out");
  });

  it("no chips and no claim on an approval-needed plan or with the link off", async () => {
    const { org, plan, code } = await newPlan();
    const id = await addName(org, plan.id, "Baraka", true);
    await env.admin.sql`update public.plans set settings = settings || '{"approval_needed": true}'::jsonb where id = ${plan.id}`;
    expect((await card(caller(env), code)).chips).toBeUndefined();
    await expectRaw(await claim(code, id), 409, "join_needs_approval");
    await env.admin.sql`update public.plans set settings = settings || '{"anyone_with_link": false}'::jsonb where id = ${plan.id}`;
    await expectRaw(await claim(code, id), 404, "link_gone");
  });

  it("a light guest says I'm in on a locked plan; the vote stays closed; the limits still apply", async () => {
    const { plan, code, pitchIds } = await newPlan();
    const early = await join(code, "Early");
    await early.who.client.call("answerGuestPlan", { params: { linkCode: code }, body: { state: "out" } });
    await env.admin.sql`update public.plans set status = 'locked', decided_pitch_id = ${pitchIds[0]!} where id = ${plan.id}`;
    const back = await early.who.client.call("answerGuestPlan", { params: { linkCode: code }, body: { state: "in" } });
    expect(back.you!.state).toBe("in");
    const late = await join(code, "Late");
    expect(late.card.you).toEqual({ firstName: "Late", state: "in" });
    await expectRaw(await late.who.raw("PUT", `/guest/plans/${code}/vote`, { pitchId: pitchIds[0], value: "in" }), 409, "plan_closed");
    const path = `/guest/plans/${code}/join`;
    await env.admin.sql`update public.plans set max_members = 3 where id = ${plan.id}`;
    await expectRaw(await caller(env).raw("POST", path, {}), 409, "plan_full");
    await env.admin.sql`update public.plans set max_members = 40 where id = ${plan.id}`;
    for (let i = 0; i < 18; i++) expect((await caller(env).raw("POST", path, {})).status).toBe(201);
    await expectRaw(await caller(env).raw("POST", path, {}), 429, "rate_limited");
    await env.admin.sql`update public.plans set settings = settings || '{"approval_needed": true}'::jsonb where id = ${plan.id}`;
    await expectRaw(await caller(env).raw("POST", path, {}), 409, "join_needs_approval");
    await env.admin.sql`update public.plans set settings = settings || '{"anyone_with_link": false}'::jsonb where id = ${plan.id}`;
    await expectRaw(await caller(env).raw("POST", path, {}), 404, "link_gone");
  });
});
