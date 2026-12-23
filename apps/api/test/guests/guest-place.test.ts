/**
 * A signed-in person is on a plan once: as themself. Joining takes over their own guest place (they had said
 * "I'm in" from the link), and nobody else's. Needs the database. Made-up data only.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { caller, expectApiError, seedPlaces, signIn, testEnv, tomorrowEvening, type TestEnv } from "../helpers";
import { testCode } from "../contract/bookings-self-helpers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => env.close());

async function plan(preset: "simple" | "open" = "simple") {
  const a = await signIn(env);
  const made = await a.client.call("createPlan", {
    body: { occasion: "dinner", ...tomorrowEvening(), ...(preset === "simple" ? { preset: "simple" as const } : { mode: "open" as const, shape: "pick_place" as const }) },
  });
  const pitched: string[] = [];
  for (const placeId of await seedPlaces(env, 2))
    pitched.push((await a.client.call("createPitch", { params: { planId: made.plan.id }, body: { placeId } })).pitch.id);
  return { a, id: made.plan.id, code: made.plan.linkCode!, keycode: made.plan.keycode!, pitched };
}
type P = Awaited<ReturnType<typeof plan>>;

async function guest(p: P, firstName = "Amani", vote = true) {
  const { token } = await caller(env).client.call("joinGuestPlan", { params: { linkCode: p.code }, body: { firstName } });
  const g = caller(env, { headers: { "x-guest-token": token } });
  if (vote) await g.client.call("voteGuestPlan", { params: { linkCode: p.code }, body: { pitchId: p.pitched[0]!, value: "in" } });
  return { token, client: g.client };
}

/** With a token, and unless the body says otherwise, the person has said the place is theirs. */
const join = async (who: { raw: ReturnType<typeof caller>["raw"] }, said: object, tokens?: string[]) => {
  const { guestPlace, ...rest } = { guestPlace: tokens ? "mine" : undefined, ...said } as { guestPlace?: string };
  const body = guestPlace ? { ...rest, guestPlace } : rest;
  const res = await who.raw("POST", "/plans/join", body, tokens ? { "x-guest-tokens": tokens.join(",") } : {});
  return { status: res.status, body: (await res.json()) as { guestPlaceQuestion?: { firstName: string; addedByOrganiser?: boolean }; addedName?: { firstName: string }; notOnPlan?: string; state?: string; joinApproved?: boolean; waitingPosition?: number; guestPlace?: { sentAt: number; foodNeedsMoved: boolean } } };
};
const guests = (p: P) => env.admin.sql<{ firstName: string; state: string }[]>`select first_name, state from public.plan_guests where plan_id = ${p.id} order by created_at`;
const inCount = async (p: P) => (await caller(env).client.call("getGuestPlan", { params: { linkCode: p.code } })).inCount;
const votes = (p: P) => env.admin.sql<{ pitchId: string; userId: string | null; guestId: string | null }[]>`
  select pitch_id, user_id, guest_id from public.votes where plan_id = ${p.id}`;

describe("joining by code takes over the joiner's own guest place", () => {
  it("counts them once, keeps their pick as theirs, and the guest is gone", async () => {
    const p = await plan();
    const g = await guest(p);
    const b = await signIn(env);
    expect(await inCount(p)).toBe(2);
    const r = await join(b, { keycode: p.keycode }, ["gst_" + "x".repeat(32), g.token]);
    expect(r).toMatchObject({ status: 200, body: { state: "in", joinApproved: true, guestPlace: { sentAt: 1, foodNeedsMoved: true } } });
    expect(await inCount(p)).toBe(2);
    expect(await guests(p)).toHaveLength(0);
    expect(await votes(p)).toEqual([{ pitchId: p.pitched[0], userId: b.userId, guestId: null }]);
    // Their next pick moves the one they had: one person, one pick.
    await b.client.call("castVote", { params: { planId: p.id, pitchId: p.pitched[1]! }, body: { value: "in", via: "list" } });
    expect(await votes(p)).toEqual([{ pitchId: p.pitched[1], userId: b.userId, guestId: null }]);
    // The old token opens nothing.
    await expectApiError(g.client.call("voteGuestPlan", { params: { linkCode: p.code }, body: { pitchId: p.pitched[0]!, value: "in" } }), 401, "guest_token_invalid");
  });

  it("does the same for someone who is a member already, and what they said as a member wins", async () => {
    const p = await plan();
    const b = await signIn(env);
    await join(b, { linkCode: p.code });
    await b.client.call("castVote", { params: { planId: p.id, pitchId: p.pitched[1]! }, body: { value: "in", via: "list" } });
    const g = await guest(p);
    expect(await inCount(p)).toBe(3);
    expect((await join(b, { keycode: p.keycode }, [g.token])).body).toMatchObject({ state: "in", guestPlace: { sentAt: 0 } });
    expect(await inCount(p)).toBe(2);
    expect(await votes(p)).toEqual([{ pitchId: p.pitched[1], userId: b.userId, guestId: null }]);
  });

  it("someone the organiser invited in the app, who said they were in from the link, is in", async () => {
    const p = await plan();
    const b = await signIn(env);
    await env.admin.sql`insert into public.plan_members (plan_id, user_id, role, state, joined_via) values (${p.id}, ${b.userId}, 'member', 'invited', 'app')`;
    const g = await guest(p);
    expect((await join(b, { keycode: p.keycode }, [g.token])).body.state).toBe("in");
    expect(await inCount(p)).toBe(2);
    expect((await votes(p))[0]).toMatchObject({ userId: b.userId });
  });

  it("a guest's suggested place becomes the member's", async () => {
    const p = await plan("open");
    const g = await guest(p, "Amani", false);
    const [placeId] = await seedPlaces(env, 1);
    await g.client.call("pitchGuestPlan", { params: { linkCode: p.code }, body: { placeId: placeId! } });
    const b = await signIn(env);
    await join(b, { keycode: p.keycode }, [g.token]);
    const [row] = await env.admin.sql`select pitched_by, guest_id, status from public.pitches where plan_id = ${p.id} and place_id = ${placeId!}`;
    expect(row).toEqual({ pitchedBy: b.userId, guestId: null, status: "active" });
  });

  it("someone already let in does not wait to be let in again when the organiser turns approval on", async () => {
    const p = await plan();
    const g = await guest(p);
    await env.admin.sql`update public.plans set settings = settings || '{"approval_needed": true}' where id = ${p.id}`;
    expect((await join(await signIn(env), { keycode: p.keycode }, [g.token])).body).toMatchObject({ joinApproved: true, state: "in" });
    expect((await join(await signIn(env), { keycode: p.keycode })).body).toMatchObject({ joinApproved: false });
  });
});

describe("only their own place", () => {
  it("without the token nobody's place moves, whatever the name", async () => {
    const p = await plan();
    await guest(p, "Zuri");
    const b = await signIn(env, { guest: "Zuri" });
    const r = await join(b, { keycode: p.keycode });
    expect(r.body).toMatchObject({ state: "in" });
    expect(r.body.guestPlace).toBeUndefined();
    expect(await guests(p)).toEqual([{ firstName: "Zuri", state: "in" }]);
    expect((await votes(p))[0]).toMatchObject({ userId: null });
  });

  it("a guest's id, a wrong token, or another plan's token moves nothing", async () => {
    const [p, other] = [await plan(), await plan()];
    await guest(p, "Zuri");
    const mine = await guest(other, "Amani");
    const [row] = await env.admin.sql<{ id: string; tokenHash: string }[]>`select id, token_hash from public.plan_guests where plan_id = ${p.id}`;
    const r = await join(await signIn(env), { keycode: p.keycode }, [mine.token, row!.id, row!.tokenHash, "gst_" + "y".repeat(32)]);
    expect(r.status).toBe(200);
    expect(r.body.guestPlace).toBeUndefined();
    expect(await guests(p)).toHaveLength(1);
    expect(await guests(other)).toHaveLength(1);
  });

  it("with two guests on the plan, only the one whose token was sent moves", async () => {
    const p = await plan();
    const [mine] = [await guest(p, "Amani"), await guest(p, "Zuri")];
    await join(await signIn(env), { keycode: p.keycode }, [mine!.token]);
    expect(await guests(p)).toEqual([{ firstName: "Zuri", state: "in" }]);
    expect(await inCount(p)).toBe(3);
  });

  it("a refused join leaves the guest place alone", async () => {
    const p = await plan();
    const g = await guest(p);
    const b = await signIn(env);
    await env.admin.sql`insert into public.plan_removals (plan_id, user_id, removed_by) values (${p.id}, ${b.userId}, ${p.a.userId})`;
    expect((await join(b, { keycode: p.keycode }, [g.token])).status).toBe(403);
    expect(await guests(p)).toHaveLength(1);
    expect(await votes(p)).toHaveLength(1);
  });

  it("two people sending the same token at once: one gets the place, the other joins as new", async () => {
    const p = await plan();
    const g = await guest(p);
    const both = await Promise.all([await signIn(env), await signIn(env)].map((x) => join(x, { keycode: p.keycode }, [g.token])));
    expect(both.map((r) => r.status)).toEqual([200, 200]);
    expect(both.filter((r) => r.body.guestPlace)).toHaveLength(1);
    expect(await inCount(p)).toBe(3);
  });
});

describe("seats, bills and limits", () => {
  it("a full plan: the guest who was going keeps the seat, ahead of the line", async () => {
    const p = await plan();
    const g = await guest(p);
    await env.admin.sql`update public.plans set seat_limit = 2 where id = ${p.id}`;
    const waiting = await guest(p, "Zuri", false);
    expect((await waiting.client.call("getGuestPlan", { params: { linkCode: p.code } })).seats?.you?.position).toBe(1);
    const b = await signIn(env);
    expect((await join(b, { keycode: p.keycode }, [g.token])).body).toMatchObject({ state: "in" });
    const line = await env.admin.sql`select user_id, offered_at from public.plan_seat_line where plan_id = ${p.id}`;
    expect(line).toEqual([{ userId: null, offeredAt: null }]);
    // And the one waiting keeps first place when they join as themself.
    expect((await join(await signIn(env), { keycode: p.keycode }, [waiting.token])).body).toMatchObject({ state: "invited", waitingPosition: 1 });
    expect(await inCount(p)).toBe(2);
  });

  it("a member who was going already lets the guest's seat go to the line", async () => {
    const p = await plan();
    const b = await signIn(env);
    await join(b, { linkCode: p.code });
    const g = await guest(p);
    await env.admin.sql`update public.plans set seat_limit = 3 where id = ${p.id}`;
    await guest(p, "Zuri", false);
    expect((await join(b, { keycode: p.keycode }, [g.token])).body).toMatchObject({ state: "in" });
    const line = await env.admin.sql<{ userId: string | null; offeredAt: Date | null }[]>`select user_id, offered_at from public.plan_seat_line where plan_id = ${p.id}`;
    expect(line).toHaveLength(1);
    expect(line[0]).toMatchObject({ userId: null, offeredAt: expect.any(Date) });
  });

  it("their part of a bill stays in the bill, as theirs", async () => {
    const p = await plan();
    const g = await guest(p);
    const [row] = await env.admin.sql<{ id: string }[]>`select id from public.plan_guests where plan_id = ${p.id}`;
    await env.admin.sql`update public.plans set status = 'locked', decided_pitch_id = ${p.pitched[0]!} where id = ${p.id}`;
    const [s] = await env.admin.sql<{ id: string }[]>`
      insert into public.square_ups (plan_id, created_by, total_minor, currency, mode, pay_to, draft)
      values (${p.id}, ${p.a.userId}, 200000, 'KES', 'even', 'organiser', ${env.admin.sql.json({ members: [p.a.userId, row!.id] })}) returning id`;
    await env.admin.sql`insert into public.square_up_guest_shares (square_up_id, guest_id, first_name, amount_minor) values (${s!.id}, ${row!.id}, 'Amani', 100000)`;
    const b = await signIn(env);
    expect((await join(b, { linkCode: p.code }, [g.token])).body.guestPlace).toBeDefined();
    expect(await env.admin.sql`select user_id, amount_minor::int as amount, state from public.square_up_shares where square_up_id = ${s!.id}`)
      .toEqual([{ userId: b.userId, amount: 100000, state: "owed" }]);
    expect(await env.admin.sql`select 1 from public.square_up_guest_shares where square_up_id = ${s!.id}`).toHaveLength(0);
    const [d] = await env.admin.sql<{ draft: { members: string[] } }[]>`select draft from public.square_ups where id = ${s!.id}`;
    expect(d!.draft.members).toEqual([p.a.userId, b.userId]);
  });

  it("spend moves; food needs move only when the account has said yes to keeping them", async () => {
    for (const yes of [false, true]) {
      const p = await plan();
      const g = await guest(p);
      await g.client.call("putGuestLimits", { params: { linkCode: p.code }, body: { allergies: ["nuts"], maxSpendMinor: 300000, currency: "KES", consent: true } });
      const b = await signIn(env);
      if (yes) await env.admin.sql`insert into public.consents (user_id, type, wording_version, granted, surface) values (${b.userId}, 'sensitive_profile', 'test', true, 'test')`;
      expect((await join(b, { keycode: p.keycode }, [g.token])).body.guestPlace).toEqual({ sentAt: 0, foodNeedsMoved: yes });
      const [n] = await env.admin.sql`select budget_cap_minor::int as cap, allergies from public.plan_private_needs where plan_id = ${p.id} and user_id = ${b.userId}`;
      expect(n).toEqual({ cap: 300000, allergies: yes ? ["nuts"] : null });
    }
  });
});

const members = (p: P) => env.admin.sql<{ userId: string; state: string; joinApproved: boolean }[]>`
  select user_id, state, join_approved from public.plan_members where plan_id = ${p.id} and role = 'member' order by created_at`;
const needApproval = (p: P) => env.admin.sql`update public.plans set settings = settings || '{"approval_needed": true}' where id = ${p.id}`;

describe("a shared browser: nothing moves before the person says the place is theirs", () => {
  it("no answer: asks who, by link and by code, and changes nothing", async () => {
    const p = await plan();
    const g = await guest(p);
    const b = await signIn(env);
    for (const by of [{ linkCode: p.code }, { keycode: p.keycode }, { linkCode: p.code, answer: "out" }, { linkCode: p.code, answer: "keep" }]) {
      const r = await join(b, { ...by, guestPlace: undefined }, [g.token]);
      expect(r).toMatchObject({ status: 200, body: { joinApproved: false, guestPlaceQuestion: { firstName: "Amani" } } });
      expect(r.body.guestPlace).toBeUndefined();
    }
    expect(await guests(p)).toEqual([{ firstName: "Amani", state: "in" }]);
    expect(await members(p)).toEqual([]);
    expect((await votes(p))[0]).toMatchObject({ userId: null });
  });

  it("no: joins as a new person, and the guest keeps their place, their pick and their token", async () => {
    const p = await plan();
    const g = await guest(p);
    const b = await signIn(env);
    const r = await join(b, { keycode: p.keycode, guestPlace: "not_mine" }, [g.token]);
    expect(r.body).toMatchObject({ state: "in", joinApproved: true });
    expect(r.body.guestPlace).toBeUndefined();
    expect(await inCount(p)).toBe(3);
    expect(await guests(p)).toEqual([{ firstName: "Amani", state: "in" }]);
    expect((await votes(p))[0]).toMatchObject({ userId: null });
    expect((await g.client.call("getGuestPlan", { params: { linkCode: p.code } })).you).toMatchObject({ firstName: "Amani" });
  });

  it("asks someone who is a member already too, and a no leaves both as they were", async () => {
    const p = await plan();
    const b = await signIn(env);
    await join(b, { linkCode: p.code });
    const g = await guest(p);
    expect((await join(b, { keycode: p.keycode, guestPlace: undefined }, [g.token])).body.guestPlaceQuestion).toEqual({ firstName: "Amani" });
    expect((await join(b, { keycode: p.keycode, guestPlace: "not_mine" }, [g.token])).body.guestPlace).toBeUndefined();
    expect(await inCount(p)).toBe(3);
  });

  it("a no does not get someone past the organiser's approval", async () => {
    const p = await plan();
    const g = await guest(p);
    await needApproval(p);
    expect((await join(await signIn(env), { keycode: p.keycode, guestPlace: "not_mine" }, [g.token])).body).toMatchObject({ joinApproved: false });
  });
});

describe("moving the place only (keep)", () => {
  it("someone who joined in the app and had answered in a browser is counted once", async () => {
    const p = await plan();
    const g = await guest(p);
    const b = await signIn(env);
    await join(b, { keycode: p.keycode }); // the app has no proof of the browser's place
    expect(await inCount(p)).toBe(3);
    expect((await join(b, { linkCode: p.code, answer: "keep" }, [g.token])).body).toMatchObject({ state: "in", guestPlace: { sentAt: 0 } });
    expect(await inCount(p)).toBe(2);
  });

  it("keeps what the guest said: a can't stays a can't", async () => {
    const p = await plan();
    const g = await guest(p);
    await g.client.call("answerGuestPlan", { params: { linkCode: p.code }, body: { state: "out" } });
    const b = await signIn(env);
    expect((await join(b, { linkCode: p.code, answer: "keep" }, [g.token])).body).toMatchObject({ state: "out", joinApproved: true, guestPlace: {} });
    expect(await members(p)).toEqual([{ userId: b.userId, state: "out", joinApproved: true }]);
    expect(await guests(p)).toHaveLength(0);
    expect(await inCount(p)).toBe(1);
  });

  it("a member's own can't stands", async () => {
    const p = await plan();
    const b = await signIn(env);
    await join(b, { linkCode: p.code, answer: "out" });
    const g = await guest(p);
    expect((await join(b, { linkCode: p.code, answer: "keep" }, [g.token])).body).toMatchObject({ state: "out", guestPlace: {} });
    expect(await inCount(p)).toBe(1);
  });

  it("an answer from before a change stays an old answer", async () => {
    const p = await plan();
    const g = await guest(p);
    const [was] = await env.admin.sql<{ at: Date }[]>`update public.plan_guests set answered_at = now() - interval '2 hours' where plan_id = ${p.id} returning answered_at as at`;
    await join(await signIn(env), { linkCode: p.code, answer: "keep" }, [g.token]);
    const [now] = await env.admin.sql<{ at: Date }[]>`select answered_at as at from public.plan_members where plan_id = ${p.id} and role = 'member'`;
    expect(now!.at).toEqual(was!.at);
  });

  it("with no place that is theirs, nobody is added", async () => {
    const p = await plan();
    const g = await guest(p);
    const b = await signIn(env);
    expect((await join(b, { linkCode: p.code, answer: "keep" }, ["gst_" + "z".repeat(32)])).body.notOnPlan).toBe("no_guest_place");
    expect((await join(b, { linkCode: p.code, answer: "keep", guestPlace: "not_mine" }, [g.token])).body.notOnPlan).toBe("no_guest_place");
    expect(await members(p)).toEqual([]);
    expect(await guests(p)).toHaveLength(1);
  });
});

describe("a No is a No", () => {
  it("where the organiser lets people in, a No asks for nothing", async () => {
    const p = await plan();
    await needApproval(p);
    const b = await signIn(env);
    expect((await join(b, { linkCode: p.code, answer: "out" })).body).toMatchObject({ joinApproved: false, notOnPlan: "nothing_to_cancel" });
    expect(await members(p)).toEqual([]);
    expect(await env.admin.sql`select 1 from public.notifications where user_id = ${p.a.userId} and type = 'plan_join_request'`).toHaveLength(0);
  });

  it("a No takes back a request that waits, so letting them in cannot count them as coming", async () => {
    const p = await plan();
    await needApproval(p);
    const b = await signIn(env);
    await join(b, { linkCode: p.code });
    expect((await join(b, { linkCode: p.code, answer: "out" })).body).toMatchObject({ joinApproved: false, notOnPlan: "request_withdrawn" });
    expect(await members(p)).toEqual([]);
    await expectApiError(p.a.client.call("approveMember", { params: { planId: p.id, userId: b.userId } }), 404, "not_found");
    expect(await inCount(p)).toBe(1);
  });

  it("on any other plan it is saved as theirs, and never takes a seat", async () => {
    const p = await plan();
    await env.admin.sql`update public.plans set seat_limit = 1 where id = ${p.id}`;
    const b = await signIn(env);
    const r = await join(b, { linkCode: p.code, answer: "out" });
    expect(r.body).toMatchObject({ joinApproved: true, state: "out" });
    expect(r.body.waitingPosition).toBeUndefined();
    expect(await inCount(p)).toBe(1);
  });

  it("a full \"I decide\" plan still hears it, and still takes no yes", async () => {
    const p = await plan();
    await join(await signIn(env), { linkCode: p.code });
    await env.admin.sql`update public.plans set max_members = 2, settings = settings || '{"i_decide": {"show_name": true, "suggestions": []}}' where id = ${p.id}`;
    expect((await join(await signIn(env), { linkCode: p.code })).status).toBe(409);
    expect((await join(await signIn(env), { linkCode: p.code, answer: "out" })).body).toMatchObject({ joinApproved: true, state: "out" });
    expect(await inCount(p)).toBe(2);
  });

  it("said over their own guest place, it frees the guest's seat for the next in line", async () => {
    const p = await plan();
    const g = await guest(p);
    await env.admin.sql`update public.plans set seat_limit = 2 where id = ${p.id}`;
    await guest(p, "Zuri", false);
    expect((await join(await signIn(env), { linkCode: p.code, answer: "out" }, [g.token])).body).toMatchObject({ state: "out", guestPlace: {} });
    const line = await env.admin.sql<{ guestId: string | null; offeredAt: Date | null }[]>`select guest_id, offered_at from public.plan_seat_line where plan_id = ${p.id}`;
    expect(line).toEqual([{ guestId: expect.any(String), offeredAt: expect.any(Date) }]);
    expect(await inCount(p)).toBe(1);
  });
});

describe("a name the organiser added stays the organiser's", () => {
  /** The organiser adds Baraka, and somebody joins from the link with that name. */
  async function named(p: P) {
    const { guests: list } = await p.a.client.call("addNamedGuest", { params: { planId: p.id }, body: { firstName: "Baraka", theyKnow: true } });
    const id = list.find((g) => g.kind === "named")!.guestId;
    const { token } = await caller(env).client.call("claimGuestName", { params: { linkCode: p.code }, body: { chipId: id } });
    const g = caller(env, { headers: { "x-guest-token": token } });
    await g.client.call("voteGuestPlan", { params: { linkCode: p.code }, body: { pitchId: p.pitched[0]!, value: "in" } });
    return { id, token };
  }
  const told = (p: P) => env.admin.sql<{ payload: object }[]>`
    select payload from public.notifications where user_id = ${p.a.userId} and type = 'plan_added_name_joined'`;
  const undo = (p: P, guestId: string) => p.a.client.call("undoGuestClaim", { params: { planId: p.id, guestId } });

  it("the question says so, and asking changes nothing and tells nobody", async () => {
    const p = await plan();
    const g = await named(p);
    const r = await join(await signIn(env), { linkCode: p.code, guestPlace: undefined }, [g.token]);
    expect(r.body).toMatchObject({ joinApproved: false, guestPlaceQuestion: { firstName: "Baraka", addedByOrganiser: true } });
    expect(await members(p)).toEqual([]);
    expect(await told(p)).toHaveLength(0);
  });

  it.each([["in", "in", 3], ["out", "out", 2]] as const)("yes, and %s: they join as themself, the name still counts, the organiser is told and can undo", async (answer, state, count) => {
    const p = await plan();
    const g = await named(p);
    const b = await signIn(env);
    const r = await join(b, { linkCode: p.code, answer }, [g.token]);
    expect(r.body).toMatchObject({ state, joinApproved: true, addedName: { firstName: "Baraka" } });
    expect(r.body.guestPlace).toBeUndefined();
    expect(await guests(p)).toEqual([{ firstName: "Baraka", state: "in" }]);
    expect(await members(p)).toEqual([{ userId: b.userId, state, joinApproved: true }]);
    expect(await inCount(p)).toBe(count);
    expect((await votes(p))[0]).toMatchObject({ userId: null, guestId: g.id });
    expect(await told(p)).toEqual([{ payload: { planId: p.id } }]);
    expect((await undo(p, g.id)).guests).toMatchObject([{ guestId: g.id, claimed: false, state: "in" }]);
    expect(await votes(p)).toEqual([]);
    expect(await inCount(p)).toBe(count);
  });

  it.each(["in", "out", "keep"] as const)("a member already, who says %s: the name stays and the organiser is told once", async (answer) => {
    const p = await plan();
    const g = await named(p);
    const b = await signIn(env);
    await join(b, { linkCode: p.code });
    for (let i = 0; i < 2; i++) {
      const r = await join(b, { linkCode: p.code, answer }, [g.token]);
      expect(r.body).toMatchObject({ state: "in", addedName: { firstName: "Baraka" } });
      expect(r.body.guestPlace).toBeUndefined();
    }
    expect(await guests(p)).toEqual([{ firstName: "Baraka", state: "in" }]);
    expect(await told(p)).toHaveLength(1);
    expect((await undo(p, g.id)).guests).toMatchObject([{ claimed: false, state: "in" }]);
  });

  it("moving the place only, by someone not on the plan: nothing changes, and they hear why", async () => {
    const p = await plan();
    const g = await named(p);
    const r = await join(await signIn(env), { linkCode: p.code, answer: "keep" }, [g.token]);
    expect(r.body).toMatchObject({ notOnPlan: "no_guest_place", addedName: { firstName: "Baraka" } });
    expect(await members(p)).toEqual([]);
    expect(await guests(p)).toHaveLength(1);
    expect(await told(p)).toHaveLength(0);
  });

  it("not theirs: they join as new and the organiser is told nothing", async () => {
    const p = await plan();
    const g = await named(p);
    const r = await join(await signIn(env), { linkCode: p.code, guestPlace: "not_mine" }, [g.token]);
    expect(r.body).toMatchObject({ state: "in", joinApproved: true });
    expect(r.body.addedName).toBeUndefined();
    expect(await told(p)).toHaveLength(0);
  });

  it("where the organiser lets people in, an added name lets nobody past that, and a No takes nothing off", async () => {
    const p = await plan();
    const g = await named(p);
    await needApproval(p);
    expect((await join(await signIn(env), { linkCode: p.code, answer: "out" }, [g.token])).body).toMatchObject({ notOnPlan: "nothing_to_cancel", addedName: { firstName: "Baraka" } });
    expect((await join(await signIn(env), { linkCode: p.code }, [g.token])).body).toMatchObject({ joinApproved: false, addedName: { firstName: "Baraka" } });
    expect(await guests(p)).toEqual([{ firstName: "Baraka", state: "in" }]);
  });

  it("with a place of their own as well, that one moves and the name stays", async () => {
    const p = await plan();
    const g = await named(p);
    const own = await guest(p, "Amani");
    expect((await join(await signIn(env), { linkCode: p.code }, [g.token, own.token])).body.guestPlace).toMatchObject({ sentAt: 1 });
    expect(await guests(p)).toEqual([{ firstName: "Baraka", state: "in" }]);
  });
});

describe("a No over their own guest place is heard", () => {
  it("on a booked plan the organiser is offered the smaller table, once", async () => {
    const p = await plan();
    const g = await guest(p);
    await guest(p, "Zuri");
    await env.admin.sql`update public.plans set status = 'booking', decided_pitch_id = ${p.pitched[0]!} where id = ${p.id}`;
    const offers = () => env.admin.sql`select 1 from public.notifications where user_id = ${p.a.userId} and type = 'plan_resize_offer'`;
    await env.admin.sql`insert into public.bookings (plan_id, place_id, requested_by, attempt, route, state, requested_slot, party_size, code)
      select ${p.id}, place_id, ${p.a.userId}, 1, 'call_self', 'handed_off', now() + interval '1 day', 3, ${testCode()} from public.pitches where id = ${p.pitched[0]!}`;
    expect((await join(await signIn(env), { linkCode: p.code, answer: "out" }, [g.token])).body).toMatchObject({ state: "out", guestPlace: {} });
    expect(await offers()).toHaveLength(1);
  });

  it("someone the organiser had also invited in the app: the can't they gave from the link stays a can't", async () => {
    const p = await plan();
    const b = await signIn(env);
    await env.admin.sql`insert into public.plan_members (plan_id, user_id, role, state, joined_via) values (${p.id}, ${b.userId}, 'member', 'invited', 'app')`;
    const g = await guest(p);
    await g.client.call("answerGuestPlan", { params: { linkCode: p.code }, body: { state: "out" } });
    expect((await join(b, { linkCode: p.code, answer: "keep" }, [g.token])).body).toMatchObject({ state: "out", guestPlace: {} });
    expect(await members(p)).toEqual([{ userId: b.userId, state: "out", joinApproved: true }]);
  });

  it("a member waiting in line for a seat has said yes: moving a guest place that said can't leaves them waiting", async () => {
    const p = await plan();
    const g = await guest(p);
    await g.client.call("answerGuestPlan", { params: { linkCode: p.code }, body: { state: "out" } });
    await env.admin.sql`update public.plans set seat_limit = 1 where id = ${p.id}`;
    const b = await signIn(env);
    expect((await join(b, { linkCode: p.code })).body).toMatchObject({ state: "invited", waitingPosition: 1 });
    expect((await join(b, { linkCode: p.code, answer: "keep" }, [g.token])).body).toMatchObject({ state: "invited", waitingPosition: 1, guestPlace: {} });
    expect(await members(p)).toEqual([{ userId: b.userId, state: "invited", joinApproved: true }]);
    expect(await guests(p)).toHaveLength(0);
    // The limit is lifted: their yes gets its seat.
    await p.a.client.call("updatePlan", { params: { planId: p.id }, body: { seatLimit: null } });
    expect(await members(p)).toEqual([{ userId: b.userId, state: "in", joinApproved: true }]);
  });
});
