/**
 * Contract tests: guest plan-link routes (plg3g guest). A friend without the app uses /guest/plans/:linkCode
 * with a guest token: read the card, join, vote In / Maybe / Pass, say out, set a name.
 * Every name, phone number and place here is made up.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { caller, expectApiError, seedPlaces, signIn, testEnv, tomorrowEvening, type Caller, type TestEnv } from "../helpers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => env.close());

/** A Plan on the group loop with made-up places; the organiser has a real (made-up) phone number. */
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

/** A browser holding a guest token for one plan. */
function withToken(token: string | null): Caller {
  return caller(env, token ? { headers: { "x-guest-token": token } } : {});
}

async function join(code: string, firstName?: string) {
  const r = await caller(env).client.call("guestPlanJoin", { params: { linkCode: code }, body: firstName ? { firstName } : {} });
  return { ...r, who: withToken(r.token) };
}

const vote = (who: Caller, code: string, pitchId: string, value: "in" | "maybe" | "pass") =>
  who.client.call("guestPlanVote", { params: { linkCode: code }, body: { pitchId, value } });

/** A raw call must fail with this status and code, and with a plain message (no stack, no SQL). */
async function expectRaw(res: Response, status: number, code?: string) {
  const text = await res.text();
  expect(res.status, text).toBe(status);
  const body = JSON.parse(text) as { error: { code: string; message: string } };
  if (code) expect(body.error.code).toBe(code);
  expect(text).not.toMatch(/\bat\s+\S+\s+\(|node_modules|select |public\.|stack/i);
  return body.error;
}

const PHONE_LIKE = /\+?254\d{6,}|\b0[17]\d{8}\b|\+\d{10,}/;

async function setPlan(planId: string, sql: "locked" | "cancelled" | "link_off" | "approval") {
  if (sql === "locked") await env.admin.sql`update public.plans set status = 'locked' where id = ${planId}`;
  if (sql === "cancelled") await env.admin.sql`update public.plans set status = 'cancelled' where id = ${planId}`;
  if (sql === "link_off") await env.admin.sql`update public.plans set settings = settings || '{"anyone_with_link": false}'::jsonb where id = ${planId}`;
  if (sql === "approval") await env.admin.sql`update public.plans set settings = settings || '{"approval_needed": true}'::jsonb where id = ${planId}`;
}

describe("GET by link code", () => {
  it("returns the plan, its options and counts, and no phone numbers", async () => {
    const { org, plan, code, pitchIds } = await newPlan({ friends: 2 });
    const card = await caller(env).client.call("guestPlanGet", { params: { linkCode: code } });
    expect(card).toMatchObject({ planId: plan.id, status: "voting", mode: "simple", shape: "pick_place", you: null, names: null, plusGuests: 0 });
    expect(card.options.map((o) => o.pitchId).sort()).toEqual([...pitchIds].sort());
    expect(card.options.every((o) => o.name.startsWith("Test Place") && o.counts === null && o.mine === null && !o.picked)).toBe(true);
    expect(card.inCount).toBe(3); // the organiser and two friends who joined by the link
    expect(card.window).not.toBeNull();
    expect(card.title).toBe("Dinner");
    // A reader with the link alone gets no names and no phone number anywhere in the card.
    const text = JSON.stringify(card);
    expect(text).not.toMatch(PHONE_LIKE);
    expect(text).not.toContain(org.phone!);
    expect(text).not.toMatch(/phone/i);
    // The card is the whole answer: nothing about other plans or other people's ids.
    expect(Object.keys(card).sort()).toEqual(
      ["area", "cutoff", "date", "inCount", "mode", "names", "options", "organiser", "planId", "plusGuests", "shape", "status", "title", "window", "winner", "you"].sort());
  });

  it("shows totals only after the guest has voted, and then the group's numbers", async () => {
    const { org, plan, code, pitchIds } = await newPlan({ friends: 1 });
    await org.client.call("castVote", { params: { planId: plan.id, pitchId: pitchIds[0]! }, body: { value: "in" } });
    const g = await join(code, "Amani");
    expect(g.card.options.every((o) => o.counts === null)).toBe(true);
    const after = await vote(g.who, code, pitchIds[0]!, "in");
    expect(after.options.find((o) => o.pitchId === pitchIds[0])!.counts).toEqual({ in: 2, maybe: 0, pass: 0 });
    // Reading again with the token keeps showing them; the link alone still does not.
    const again = await g.who.client.call("guestPlanGet", { params: { linkCode: code } });
    expect(again.options.find((o) => o.pitchId === pitchIds[0])!.counts).toEqual({ in: 2, maybe: 0, pass: 0 });
    const anon = await caller(env).client.call("guestPlanGet", { params: { linkCode: code } });
    expect(anon.options.every((o) => o.counts === null)).toBe(true);
  });
});

describe("join, vote, answer out and name each work with the guest token", () => {
  it("join: no phone, no code, no account; the name is optional; names only for those who are in", async () => {
    const { code, plan } = await newPlan({ friends: 1 });
    const a = await join(code); // no name
    expect(a.token).toMatch(/^gst_/);
    expect(a.card.you).toEqual({ firstName: "Guest", state: "in" });
    expect(a.card.names).toContain("Guest");
    expect(a.card.inCount).toBe(3); // organiser, friend, this guest
    const b = await join(code, "  Zuri  ");
    expect(b.card.you).toEqual({ firstName: "Zuri", state: "in" });
    // Only the token's hash is kept, and no user or member row was made.
    const rows = await env.admin.sql<{ tokenHash: string; kind: string }[]>`select token_hash, kind from public.plan_guests where plan_id = ${plan.id}`;
    expect(rows).toHaveLength(2);
    expect(rows.every((r) => r.kind === "light" && /^[0-9a-f]{64}$/.test(r.tokenHash) && r.tokenHash !== a.token)).toBe(true);
    const [m] = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.plan_members where plan_id = ${plan.id}`;
    expect(m!.n).toBe(2);
    // The card they get back names who is in, first names only.
    expect(JSON.stringify(b.card)).not.toMatch(PHONE_LIKE);
    expect(b.card.names).toEqual(expect.arrayContaining(["Guest", "Zuri"]));
  });

  it("vote (Simple): In is the pick and moves; another value clears it", async () => {
    const { code, plan, pitchIds } = await newPlan();
    const g = await join(code, "Imani");
    const c1 = await vote(g.who, code, pitchIds[0]!, "in");
    expect(c1.options.find((o) => o.pitchId === pitchIds[0])).toMatchObject({ mine: "in", picked: true });
    const c2 = await vote(g.who, code, pitchIds[1]!, "in");
    expect(c2.options.filter((o) => o.picked).map((o) => o.pitchId)).toEqual([pitchIds[1]]);
    const picks = await env.admin.sql<{ pitchId: string; kind: string }[]>`select pitch_id, kind from public.votes where plan_id = ${plan.id}`;
    expect(picks).toEqual([{ pitchId: pitchIds[1], kind: "pick" }]);
    const c3 = await vote(g.who, code, pitchIds[1]!, "pass");
    expect(c3.options.every((o) => !o.picked && o.mine === null)).toBe(true);
    expect(c3.you!.state).toBe("in");
  });

  it("vote (open): In, Maybe and Pass each stick, totals count them, a vote of In marks the guest in", async () => {
    const { code, plan, pitchIds } = await newPlan({ mode: "open" });
    const g1 = await join(code, "Baraka");
    const g2 = await join(code, "Neema");
    await vote(g1.who, code, pitchIds[0]!, "in");
    await vote(g1.who, code, pitchIds[1]!, "maybe");
    await vote(g1.who, code, pitchIds[2]!, "pass");
    const c = await vote(g2.who, code, pitchIds[0]!, "maybe");
    const by = (id: string) => c.options.find((o) => o.pitchId === id)!;
    expect(by(pitchIds[0]!)).toMatchObject({ mine: "maybe", counts: { in: 1, maybe: 1, pass: 0 }, picked: false });
    expect(by(pitchIds[1]!).counts).toEqual({ in: 0, maybe: 1, pass: 0 });
    expect(by(pitchIds[2]!).counts).toEqual({ in: 0, maybe: 0, pass: 1 });
    // A changed mind replaces the vote, it does not add one.
    const c2 = await vote(g1.who, code, pitchIds[0]!, "pass");
    expect(c2.options.find((o) => o.pitchId === pitchIds[0])!.counts).toEqual({ in: 0, maybe: 1, pass: 1 });
    const [n] = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.votes where plan_id = ${plan.id} and guest_id is not null`;
    expect(n!.n).toBe(4);
    // Out, then In on an option: back in.
    await g1.who.client.call("guestPlanAnswer", { params: { linkCode: code }, body: { state: "out" } });
    const back = await vote(g1.who, code, pitchIds[1]!, "in");
    expect(back.you!.state).toBe("in");
  });

  it("answer: in and out; an out guest can only come back with In", async () => {
    const { code, pitchIds } = await newPlan({ mode: "open" });
    const g = await join(code, "Juma");
    const out = await g.who.client.call("guestPlanAnswer", { params: { linkCode: code }, body: { state: "out" } });
    expect(out.you!.state).toBe("out");
    expect(out.inCount).toBe(1); // the organiser only
    expect(out.names).toBeNull();
    const res = await g.who.raw("PUT", `/guest/plans/${code}/vote`, { pitchId: pitchIds[0], value: "maybe" });
    await expectRaw(res, 409, "conflict");
    const back = await g.who.client.call("guestPlanAnswer", { params: { linkCode: code }, body: { state: "in" } });
    expect(back.you!.state).toBe("in");
    expect(back.inCount).toBe(2);
  });

  it("name: sets the first name; control characters go; empty or long names are refused", async () => {
    const { code } = await newPlan();
    const g = await join(code);
    const c = await g.who.client.call("guestPlanName", { params: { linkCode: code }, body: { firstName: "  Wanjiru\u0000 \n K " } });
    expect(c.you!.firstName).toBe("Wanjiru K");
    expect(c.names).toContain("Wanjiru K");
    await expectRaw(await g.who.raw("PUT", `/guest/plans/${code}/name`, { firstName: "   " }), 400, "bad_request");
    await expectRaw(await g.who.raw("PUT", `/guest/plans/${code}/name`, { firstName: "x".repeat(41) }), 400, "bad_request");
    await expectRaw(await g.who.raw("PUT", `/guest/plans/${code}/name`, { firstName: "Ok", phone: "+254000100000" }), 400, "bad_request");
    const again = await g.who.client.call("guestPlanGet", { params: { linkCode: code } });
    expect(again.you!.firstName).toBe("Wanjiru K");
  });
});

describe("answering out", () => {
  it("clears the guest's pick, and their votes stop counting for everyone", async () => {
    const { org, plan, code, pitchIds } = await newPlan({ friends: 1 });
    const a = await join(code, "Kito");
    const b = await join(code, "Pendo");
    await vote(a.who, code, pitchIds[0]!, "in");
    await vote(b.who, code, pitchIds[0]!, "in");
    const before = await b.who.client.call("guestPlanGet", { params: { linkCode: code } });
    expect(before.options.find((o) => o.pitchId === pitchIds[0])!.counts).toEqual({ in: 2, maybe: 0, pass: 0 });
    expect(before.inCount).toBe(4);

    const out = await a.who.client.call("guestPlanAnswer", { params: { linkCode: code }, body: { state: "out" } });
    expect(out.you!.state).toBe("out");
    expect(out.options.every((o) => !o.picked && o.mine === null)).toBe(true);
    const rows = await env.admin.sql`select 1 from public.votes where plan_id = ${plan.id} and guest_id = (select id from public.plan_guests where plan_id = ${plan.id} and first_name = 'Kito')`;
    expect(rows).toHaveLength(0);

    // Another guest and a member see Kito gone from the numbers.
    const after = await b.who.client.call("guestPlanGet", { params: { linkCode: code } });
    expect(after.options.find((o) => o.pitchId === pitchIds[0])!.counts).toEqual({ in: 1, maybe: 0, pass: 0 });
    expect(after.inCount).toBe(3);
    expect(after.names).not.toContain("Kito");
    const totals = await org.client.call("planTotals", { params: { planId: plan.id } });
    expect(totals.totals.pitches.find((p) => p.pitchId === pitchIds[0])!.in).toBe(1);

    // Saying in again keeps no old pick.
    const back = await a.who.client.call("guestPlanAnswer", { params: { linkCode: code }, body: { state: "in" } });
    expect(back.you!.state).toBe("in");
    expect(back.options.every((o) => !o.picked)).toBe(true);
    expect(back.options.find((o) => o.pitchId === pitchIds[0])!.counts).toBeNull();
  });

  it("an out guest's open votes stop counting while out and count again once back in", async () => {
    const { code, pitchIds } = await newPlan({ mode: "open" });
    const a = await join(code, "Sauti");
    const b = await join(code, "Tumaini");
    await vote(a.who, code, pitchIds[0]!, "in");
    await vote(b.who, code, pitchIds[0]!, "maybe");
    await a.who.client.call("guestPlanAnswer", { params: { linkCode: code }, body: { state: "out" } });
    const during = await b.who.client.call("guestPlanGet", { params: { linkCode: code } });
    expect(during.options.find((o) => o.pitchId === pitchIds[0])!.counts).toEqual({ in: 0, maybe: 1, pass: 0 });
    await a.who.client.call("guestPlanAnswer", { params: { linkCode: code }, body: { state: "in" } });
    const back = await b.who.client.call("guestPlanGet", { params: { linkCode: code } });
    expect(back.options.find((o) => o.pitchId === pitchIds[0])!.counts).toEqual({ in: 1, maybe: 1, pass: 0 });
  });

  it("a member who is out is left out of the totals too", async () => {
    const { plan, code, pitchIds, friends } = await newPlan({ friends: 1 });
    await friends[0]!.client.call("castVote", { params: { planId: plan.id, pitchId: pitchIds[0]! }, body: { value: "in" } });
    const g = await join(code, "Rafiki");
    expect((await vote(g.who, code, pitchIds[0]!, "in")).options.find((o) => o.pitchId === pitchIds[0])!.counts!.in).toBe(2);
    await env.admin.sql`update public.plan_members set state = 'out' where plan_id = ${plan.id} and user_id = ${friends[0]!.userId}`;
    const c = await g.who.client.call("guestPlanGet", { params: { linkCode: code } });
    expect(c.options.find((o) => o.pitchId === pitchIds[0])!.counts!.in).toBe(1);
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
    // Nothing was changed on plan B.
    const [n] = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.plan_guests where plan_id = ${B.plan.id}`;
    expect(n!.n).toBe(0);
    // The token still works on its own plan.
    expect((await ga.who.client.call("guestPlanGet", { params: { linkCode: A.code } })).you!.firstName).toBe("Ada");
  });

  it("a pitch of another plan is not a vote on this one", async () => {
    const A = await newPlan();
    const B = await newPlan();
    const g = await join(A.code);
    await expectRaw(await g.who.raw("PUT", `/guest/plans/${A.code}/vote`, { pitchId: B.pitchIds[0], value: "in" }), 400, "bad_request");
    await expectRaw(await g.who.raw("PUT", `/guest/plans/${A.code}/vote`, { pitchId: randomUUID(), value: "in" }), 400, "bad_request");
    const [n] = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.votes where plan_id in (${A.plan.id}, ${B.plan.id}) and guest_id is not null`;
    expect(n!.n).toBe(0);
  });

  it("no token, a malformed token, a made-up token and a removed guest are all 401 on changes", async () => {
    const { code, plan, pitchIds } = await newPlan();
    const g = await join(code);
    const body = { pitchId: pitchIds[0], value: "in" };
    await expectRaw(await caller(env).raw("PUT", `/guest/plans/${code}/vote`, body), 401, "guest_token_invalid");
    await expectRaw(await caller(env).raw("PUT", `/guest/plans/${code}/answer`, { state: "out" }), 401, "guest_token_invalid");
    await expectRaw(await withToken("short").raw("PUT", `/guest/plans/${code}/vote`, body), 401, "guest_token_invalid");
    await expectRaw(await withToken("gst_" + "A".repeat(32)).raw("PUT", `/guest/plans/${code}/vote`, body), 401, "guest_token_invalid");
    // A bad token on a read is also refused, never treated as "no token".
    await expectRaw(await withToken("gst_" + "B".repeat(32)).raw("GET", `/guest/plans/${code}`), 401, "guest_token_invalid");
    // The organiser's own sign-in is not a guest token.
    const org = await signIn(env);
    await expectRaw(await withToken(org.token).raw("GET", `/guest/plans/${code}`), 401, "guest_token_invalid");
    // The organiser removes the guest: the token stops working.
    await env.admin.sql`delete from public.plan_guests where plan_id = ${plan.id}`;
    await expectRaw(await g.who.raw("GET", `/guest/plans/${code}`), 401, "guest_token_invalid");
  });

  it("a token from before the link was reset stops working", async () => {
    const { code, plan } = await newPlan();
    const g = await join(code);
    await env.admin.sql`update public.plans set link_reset_at = now() + interval '1 minute' where id = ${plan.id}`;
    await expectRaw(await g.who.raw("GET", `/guest/plans/${code}`), 401, "guest_token_invalid");
  });
});

describe("a closed plan or a link turned off", () => {
  it("a locked plan still reads (with the winner) and refuses every write", async () => {
    const { plan, code, pitchIds } = await newPlan();
    const g = await join(code, "Ndege");
    await vote(g.who, code, pitchIds[0]!, "in");
    await env.admin.sql`update public.plans set status = 'locked', decided_pitch_id = ${pitchIds[0]!} where id = ${plan.id}`;
    const card = await g.who.client.call("guestPlanGet", { params: { linkCode: code } });
    expect(card.status).toBe("locked");
    expect(card.winner).toMatchObject({ pitchId: pitchIds[0] });
    const base = `/guest/plans/${code}`;
    await expectRaw(await caller(env).raw("POST", `${base}/join`, { firstName: "Late" }), 409, "plan_closed");
    await expectRaw(await g.who.raw("PUT", `${base}/vote`, { pitchId: pitchIds[1], value: "in" }), 409, "plan_closed");
    await expectRaw(await g.who.raw("PUT", `${base}/answer`, { state: "out" }), 409, "plan_closed");
    await expectRaw(await g.who.raw("PUT", `${base}/name`, { firstName: "Changed" }), 409, "plan_closed");
    const [row] = await env.admin.sql<{ firstName: string; state: string }[]>`select first_name, state from public.plan_guests where plan_id = ${plan.id}`;
    expect(row).toEqual({ firstName: "Ndege", state: "in" });
    const [v] = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.votes where plan_id = ${plan.id} and guest_id is not null`;
    expect(v!.n).toBe(1);
  });

  it("a cancelled plan is gone: every route is 404", async () => {
    const { plan, code, pitchIds } = await newPlan();
    const g = await join(code);
    await setPlan(plan.id, "cancelled");
    const base = `/guest/plans/${code}`;
    await expectRaw(await g.who.raw("GET", base), 404, "link_gone");
    await expectRaw(await caller(env).raw("POST", `${base}/join`, {}), 404, "link_gone");
    await expectRaw(await g.who.raw("PUT", `${base}/vote`, { pitchId: pitchIds[0], value: "in" }), 404, "link_gone");
    await expectRaw(await g.who.raw("PUT", `${base}/answer`, { state: "out" }), 404, "link_gone");
    await expectRaw(await g.who.raw("PUT", `${base}/name`, { firstName: "X" }), 404, "link_gone");
  });

  it("a link turned off refuses every call, including a guest who joined earlier", async () => {
    const { plan, code, pitchIds } = await newPlan();
    const g = await join(code, "Chui");
    await vote(g.who, code, pitchIds[0]!, "in");
    await setPlan(plan.id, "link_off");
    const base = `/guest/plans/${code}`;
    await expectRaw(await caller(env).raw("GET", base), 404, "link_gone");
    await expectRaw(await g.who.raw("GET", base), 404, "link_gone");
    await expectRaw(await caller(env).raw("POST", `${base}/join`, {}), 404, "link_gone");
    await expectRaw(await g.who.raw("PUT", `${base}/vote`, { pitchId: pitchIds[1], value: "in" }), 404, "link_gone");
    await expectRaw(await g.who.raw("PUT", `${base}/answer`, { state: "out" }), 404, "link_gone");
    await expectRaw(await g.who.raw("PUT", `${base}/name`, { firstName: "X" }), 404, "link_gone");
    const [row] = await env.admin.sql<{ state: string; firstName: string }[]>`select state, first_name from public.plan_guests where plan_id = ${plan.id}`;
    expect(row).toEqual({ state: "in", firstName: "Chui" });
    // Turned on again, the same token works again.
    await env.admin.sql`update public.plans set settings = settings || '{"anyone_with_link": true}'::jsonb where id = ${plan.id}`;
    expect((await g.who.client.call("guestPlanGet", { params: { linkCode: code } })).you!.firstName).toBe("Chui");
  });
});

describe("a garbled link code", () => {
  it("is 404, not a stack trace, on every route", async () => {
    const bad = ["x", "a b c d e f", "../../etc/passwd", "a".repeat(17), "'; drop table plans;--", "%00%00%00%00%00%00", "ZZZZZZZZZZ", "0".repeat(100)];
    const g = withToken(null);
    for (const code of bad) {
      const base = `/guest/plans/${encodeURIComponent(code)}`;
      await expectRaw(await g.raw("GET", base), 404, "link_gone");
      await expectRaw(await g.raw("POST", `${base}/join`, { firstName: "Q" }), 404, "link_gone");
      await expectRaw(await g.raw("PUT", `${base}/vote`, { pitchId: randomUUID(), value: "in" }), 404, "link_gone");
      await expectRaw(await g.raw("PUT", `${base}/answer`, { state: "in" }), 404, "link_gone");
      await expectRaw(await g.raw("PUT", `${base}/name`, { firstName: "Q" }), 404, "link_gone");
    }
    // A code with a good shape that no plan has is the same answer (no hint whether it ever existed).
    await expectRaw(await g.raw("GET", "/guest/plans/Abcdef1234"), 404, "link_gone");
    // And a token on a bad code does not change the answer.
    const { code } = await newPlan();
    const real = await join(code);
    await expectRaw(await real.who.raw("GET", "/guest/plans/not-a-real-code-at-all"), 404, "link_gone");
  });

  it("a party's link is not a plan link", async () => {
    const { plan, code } = await newPlan();
    await env.admin.sql`update public.plans set kind = 'party' where id = ${plan.id}`;
    await expectRaw(await caller(env).raw("GET", `/guest/plans/${code}`), 404, "link_gone");
  });
});

describe("limits and holds", () => {
  it("a plan that is full takes no more guests", async () => {
    const { plan, code } = await newPlan();
    await env.admin.sql`update public.plans set max_members = 2 where id = ${plan.id}`;
    await join(code, "First");
    await expectRaw(await caller(env).raw("POST", `/guest/plans/${code}/join`, {}), 409, "plan_full");
  });

  it("21 joins on one plan: the 21st is 429, and a join on another plan still works", async () => {
    const A = await newPlan();
    const B = await newPlan();
    // The default max_members (40, the most the table allows) leaves room for these joins.
    const c = caller(env);
    for (let i = 0; i < 20; i++) expect((await c.raw("POST", `/guest/plans/${A.code}/join`, {})).status).toBe(201);
    await expectRaw(await c.raw("POST", `/guest/plans/${A.code}/join`, {}), 429, "rate_limited");
    // Another plan is not touched, from the same address; the refused join wrote nothing.
    expect((await c.raw("POST", `/guest/plans/${B.code}/join`, {})).status).toBe(201);
    const [row] = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.plan_guests where plan_id = ${A.plan.id}`;
    expect(row!.n).toBe(20);
    // Joins older than an hour do not count.
    await env.admin.sql`update public.plan_guests set created_at = now() - interval '2 hours' where plan_id = ${A.plan.id}`;
    expect((await c.raw("POST", `/guest/plans/${A.code}/join`, {})).status).toBe(201);
  });

  it("a join on an approval-needed plan is refused and writes no guest row", async () => {
    const { plan, code } = await newPlan();
    await setPlan(plan.id, "approval");
    const err = await expectRaw(await caller(env).raw("POST", `/guest/plans/${code}/join`, { firstName: "Held" }), 409, "join_needs_approval");
    expect(err.message).toBe("Ask the organiser to add you.");
    const [row] = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.plan_guests where plan_id = ${plan.id}`;
    expect(row!.n).toBe(0);
  });

  it("a plan that is not on the group loop answers 404 link_gone for card, join, vote and answer", async () => {
    const { plan, code, pitchIds } = await newPlan();
    const g = await join(code, "Early");
    await env.admin.sql`update public.plans set settings = settings - 'loop' where id = ${plan.id}`;
    const base = `/guest/plans/${code}`;
    await expectRaw(await g.who.raw("GET", base), 404, "link_gone");
    await expectRaw(await caller(env).raw("GET", base), 404, "link_gone");
    await expectRaw(await caller(env).raw("POST", `${base}/join`, {}), 404, "link_gone");
    await expectRaw(await g.who.raw("PUT", `${base}/vote`, { pitchId: pitchIds[0], value: "in" }), 404, "link_gone");
    await expectRaw(await g.who.raw("PUT", `${base}/answer`, { state: "out" }), 404, "link_gone");
    await expectRaw(await g.who.raw("PUT", `${base}/name`, { firstName: "Late" }), 404, "link_gone");
    const [row] = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.votes where plan_id = ${plan.id} and guest_id is not null`;
    expect(row!.n).toBe(0);
  });

  it("when the organiser approves joins, a held guest's answers do not count and they see no names", async () => {
    const { org, plan, code, pitchIds } = await newPlan();
    await org.client.call("castVote", { params: { planId: plan.id, pitchId: pitchIds[0]! }, body: { value: "in" } });
    const g = await join(code, "Held");
    // A held guest cannot be made by the API any more; set one up with SQL to keep the counting rule covered.
    await setPlan(plan.id, "approval");
    await env.admin.sql`update public.plan_guests set join_approved = false where plan_id = ${plan.id}`;
    g.card = await g.who.client.call("guestPlanGet", { params: { linkCode: code } });
    expect(g.card.you).toEqual({ firstName: "Held", state: "in" });
    expect(g.card.names).toBeNull();
    expect(g.card.inCount).toBe(1); // only the organiser: the guest is not approved yet
    const c = await vote(g.who, code, pitchIds[0]!, "in");
    expect(c.options.find((o) => o.pitchId === pitchIds[0])!.counts).toEqual({ in: 1, maybe: 0, pass: 0 });
    // Approved: now they count and see names.
    await env.admin.sql.begin(async (tx) => {
      await tx`select set_config('tonightly.actor', ${org.userId}, true)`;
      await tx`update public.plan_guests set join_approved = true where plan_id = ${plan.id}`;
    });
    const ok = await g.who.client.call("guestPlanGet", { params: { linkCode: code } });
    expect(ok.names).toEqual(expect.arrayContaining(["Held"]));
    expect(ok.options.find((o) => o.pitchId === pitchIds[0])!.counts).toEqual({ in: 2, maybe: 0, pass: 0 });
  });

  it("a named guest the organiser has not ticked 'they know' is only '+1 guest' to others", async () => {
    const { plan, code } = await newPlan();
    await env.admin.sql`insert into public.plan_guests (plan_id, kind, first_name, state) values (${plan.id}, 'named', 'Plusone', 'in')`;
    const g = await join(code, "Mwenzi");
    expect(g.card.names).toEqual(["Mwenzi"]);
    expect(g.card.plusGuests).toBe(1);
    expect(JSON.stringify(g.card)).not.toContain("Plusone");
  });

  it("a plan with one place (RSVP) takes no option votes: just in or out", async () => {
    const [place] = await seedPlaces(env, 1);
    const org = await signIn(env);
    const { plan } = await org.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening(), shape: "rsvp", options: [place!] } });
    const { pitches } = await org.client.call("listPitches", { params: { planId: plan.id } });
    const g = await join(plan.linkCode!, "Rsvp");
    await expectRaw(await g.who.raw("PUT", `/guest/plans/${plan.linkCode}/vote`, { pitchId: pitches[0]!.id, value: "in" }), 409, "conflict");
    const out = await g.who.client.call("guestPlanAnswer", { params: { linkCode: plan.linkCode! }, body: { state: "out" } });
    expect(out.you!.state).toBe("out");
  });
});

describe("errors in the API's own shape", () => {
  it("expectApiError still sees the status (the typed client keeps an unknown code's message)", async () => {
    await expectApiError(caller(env).client.call("guestPlanGet", { params: { linkCode: "nope" } }), 404);
  });
});
