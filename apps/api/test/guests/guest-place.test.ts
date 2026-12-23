/**
 * A signed-in person is on a plan once: as themself. Joining takes over their own guest place (they had said
 * "I'm in" from the link), and nobody else's. Needs the database. Made-up data only.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { caller, expectApiError, seedPlaces, signIn, testEnv, tomorrowEvening, type TestEnv } from "../helpers";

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

const join = async (who: { raw: ReturnType<typeof caller>["raw"] }, body: object, tokens?: string[]) => {
  const res = await who.raw("POST", "/plans/join", body, tokens ? { "x-guest-tokens": tokens.join(",") } : {});
  return { status: res.status, body: (await res.json()) as { state?: string; joinApproved?: boolean; waitingPosition?: number; guestPlace?: { sentAt: number; foodNeedsMoved: boolean } } };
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
