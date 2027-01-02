/**
 * pxparty3-fix1: never more people let in than a party has places, whichever way places come back or go: an account
 * that waits to be deleted and is kept, a block and its end, the host's limit, a second host, a no taken back. After
 * each step the count, the host's list, the guest's page and the places left say the same.
 */
import { randomInt } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { notifyJobHandlers } from "../../src/modules/system/notify";
import { MockPush } from "../../src/modules/whatsapp/notify-lib";
import { caller, expectApiError, signIn, testEnv, type TestEnv } from "../helpers";

let env: TestEnv;
/** A second copy of the API with its own connections, for answers at the same moment. */
let twin: TestEnv;
let started: Date;
beforeAll(async () => {
  env = await testEnv({ parties: true });
  twin = await testEnv({ parties: true });
  started = (await env.admin.sql<{ now: Date }[]>`select now() as now`)[0]!.now;
});
beforeEach(async () => {
  await env.admin.sql`delete from public.rate_limits`;
});
afterAll(async () => {
  // Every block and every deletion asked for here queued a job. The files share a database, and a worker's round takes
  // a set number: left there, they would stand before the jobs another file waits for.
  await env.admin.sql`delete from public.jobs where state = 'queued' and kind in ('blocks.settle', 'plan.organiser_gone') and created_at >= ${started}`;
  await twin.close();
  await env.close();
});

type Who = Awaited<ReturnType<typeof signIn>>;
type Answer = "going" | "maybe" | "cant";
interface P { h: Who; planId: string; code: string }

async function party(over: Record<string, unknown> = {}, h?: Who): Promise<P> {
  const host = h ?? (await signIn(env));
  const d = new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10);
  const v = await host.client.call("createParty", {
    body: { title: "Test birthday", type: "birthday", planDate: d, window: { start: `${d}T16:30:00.000Z`, end: `${d}T20:30:00.000Z` },
      address: "House 14, Test Lane (made up)", plusOnesAllowed: 3, showGuestList: true, ...over } as never,
  });
  return { h: host, planId: v.party.planId, code: v.host!.linkCode };
}
const say = (p: P, g: Who, answer: Answer = "going", plusOnes = 0) =>
  g.client.call("rsvpParty", { params: { planId: p.planId }, body: { linkCode: p.code, answer, plusOnes, answers: {} } });
const change = (p: P, body: Record<string, unknown>) => p.h.client.call("updateParty", { params: { planId: p.planId }, body: body as never });
const decide = (p: P, g: Who, accept: boolean, by: Who = p.h) =>
  by.client.call("decidePartyGuest", { params: { planId: p.planId, userId: g.userId }, body: { accept } });
const page = async (p: P, g: Who) => (await g.client.call("getMyParty", { params: { planId: p.planId } })).rsvp;
const leave = async (g: Who) => expect((await g.raw("POST", "/me/account-deletion", { confirm: "DELETE", keepTakes: false })).status).toBe(202);
const comeBack = (g: Who) => g.raw("DELETE", "/me/account-deletion");
const block = async (a: Who, b: Who) => expect((await a.raw("PUT", `/users/${b.userId}/block`)).status).toBeLessThan(300);
const unblock = async (a: Who, b: Who) => expect((await a.raw("DELETE", `/users/${b.userId}/block`)).status).toBeLessThan(300);
const notes = async (g: Who) => (await env.admin.sql<{ type: string }[]>`select type from public.notifications where user_id = ${g.userId} order by created_at, id`).map((n) => n.type);
async function coHost(p: P): Promise<Who> {
  const co = await signIn(env);
  await env.admin.sql`insert into public.plan_members (plan_id, user_id, role, state) values (${p.planId}, ${co.userId}, 'cohost', 'in')`;
  return co;
}

/** What the server holds: everybody who was told that they are in, whatever hides them. */
async function toldIn(planId: string): Promise<number> {
  const [r] = await env.admin.sql<{ n: number }[]>`
    select coalesce(sum(1 + plus_ones), 0)::int as n from public.party_rsvps where plan_id = ${planId} and answer = 'going' and accepted and not declined`;
  return r!.n;
}

/** The link's page, the host's page, the host's list and the names on it, and what is held: all one number. */
async function sameEverywhere(p: P): Promise<number> {
  const held = await toldIn(p.planId);
  const [host, list] = [await p.h.client.call("getMyParty", { params: { planId: p.planId } }), await p.h.client.call("listPartyGuests", { params: { planId: p.planId } })];
  const inn = list.guests.filter((g) => g.answer === "going" && g.accepted);
  const onList = inn.reduce((n, g) => n + 1 + g.plusOnes, 0);
  expect({ page: host.party.goingCount, counts: list.counts.going + list.counts.plusOnes, hostPage: host.host!.counts, onList, names: host.whoIsGoing!.length })
    .toEqual({ page: held, counts: held, hostPage: list.counts, onList: held, names: inn.length });
  const max = host.host!.maxGuests;
  expect(host.party.joinable).toBe(host.party.rsvpOpen && host.host!.linkOn && (max === null || held < max));
  return held;
}

describe("a guest whose account waits to be deleted", () => {
  it("keeps the places: nobody else is let in to them, and coming back lets in nobody too many", async () => {
    const p = await party({ maxGuests: 2 });
    const [a, b, c] = [await signIn(env, { guest: "Akinyi" }), await signIn(env, { guest: "Baraka" }), await signIn(env, { guest: "Chebet" })];
    await say(p, a, "going", 1);
    await leave(a);
    expect((await expectApiError(say(p, b), 409, "plan_full")).message).toBe("This party is full.");
    expect((await expectApiError(say(p, c), 409, "plan_full")).message).toBe("This party is full.");
    expect((await comeBack(a)).status).toBe(200);
    expect(await sameEverywhere(p)).toBe(2);
    expect(await page(p, a)).toMatchObject({ answer: "going", accepted: true, plusOnes: 1 });
  });

  it("looks the same as before to the host, a second host, a guest and the link: no number and no name moves", async () => {
    const p = await party({ maxGuests: 6 });
    const [a, b, co] = [await signIn(env, { guest: "Akinyi" }), await signIn(env, { guest: "Baraka" }), await coHost(p)];
    await say(p, a, "going", 1);
    await say(p, b);
    const seen = async () => ({
      host: await p.h.client.call("getMyParty", { params: { planId: p.planId } }),
      list: await p.h.client.call("listPartyGuests", { params: { planId: p.planId } }),
      second: await co.client.call("listPartyGuests", { params: { planId: p.planId } }),
      guest: await b.client.call("getMyParty", { params: { planId: p.planId } }),
      link: await caller(env).client.call("partyPreview", { params: { linkCode: p.code } }),
    });
    const before = await seen();
    expect(before.guest.whoIsGoing).toEqual(["Akinyi", "Baraka"]);
    await leave(a);
    expect(await seen()).toEqual(before);
    await comeBack(a);
    expect(await seen()).toEqual(before);
    expect(await sameEverywhere(p)).toBe(3);
  });

  it("frees the places when the account is gone, and an account whose day has come can not be kept", async () => {
    const p = await party({ maxGuests: 2 });
    const [a, b] = [await signIn(env, { guest: "Akinyi" }), await signIn(env, { guest: "Baraka" })];
    await say(p, a, "going", 1);
    await leave(a);
    await env.admin.sql`update public.users set deleted_at = now() - interval '1 second' where id = ${a.userId}`;
    // Its day has come, before the nightly sweep: the places are free, and stay so.
    await say(p, b, "going", 1);
    const r = await comeBack(a);
    expect([r.status, ((await r.json()) as { error: { message: string } }).error.message]).toEqual([403, "This account has been deleted."]);
    const [u] = await env.admin.sql<{ gone: boolean }[]>`select deleted_at is not null as gone from public.users where id = ${a.userId}`;
    expect(u!.gone).toBe(true);
    await env.admin.sql`select private.delete_account(${a.userId}::uuid, false)`;
    expect(await sameEverywhere(p)).toBe(2);
  });

  it("kept in the second its day comes, while somebody answers: one of them has the place, never both", async () => {
    const p = await party({ maxGuests: 2 });
    const [a, b] = [await signIn(env, { guest: "Akinyi" }), await signIn(env, { guest: "Baraka" })];
    await say(p, a, "going", 1);
    await leave(a);
    // An answer holds the party. The guest asks to keep the account before its day, and gets their turn after it.
    await env.admin.sql`update public.users set deleted_at = clock_timestamp() + interval '700 milliseconds' where id = ${a.userId}`;
    let back: Promise<Response> | undefined;
    await twin.admin.sql.begin(async (tx) => {
      await tx`select 1 from public.plans where id = ${p.planId} for update`;
      back = Promise.resolve(comeBack(a));
      await new Promise((r) => setTimeout(r, 1000));
    });
    const kept = (await back!).status === 200;
    const got = await say(p, b, "going", 1).then(() => true, () => false);
    expect([kept, got]).toEqual([false, true]);
  });

  it("hears after coming back what the host did meanwhile: fewer plus-ones, a no, a call-off", async () => {
    const names = ["Akinyi", "Baraka", "Chebet"] as const;
    const [p, off] = [await party({ maxGuests: 9, plusOnesAllowed: 2 }), await party({ maxGuests: 9 })];
    const [fewer, no, called] = [await signIn(env, { guest: names[0] }), await signIn(env, { guest: names[1] }), await signIn(env, { guest: names[2] })];
    await say(p, fewer, "going", 2);
    await say(p, no);
    await say(off, called);
    for (const g of [fewer, no, called]) await leave(g);
    await change(p, { plusOnesAllowed: 1 });
    await decide(p, no, false);
    await off.h.client.call("cancelParty", { params: { planId: off.planId } });
    const drain = async () => {
      await env.admin.sql`update public.notifications set deliver_after = now() + interval '1 day' where state = 'queued' and user_id <> all(${[fewer, no, called].map((g) => g.userId)}::uuid[])`;
      await notifyJobHandlers(env.deps, new MockPush())["notify.drain"]!(env.deps, { payload: {} } as never);
    };
    const lines = async (g: Who) => (await env.admin.sql<{ type: string }[]>`
      select type from public.notifications where user_id = ${g.userId} and channel = 'in_app' and content is not null`).map((n) => n.type);
    await drain();
    // Nothing reaches an account that waits to be deleted.
    for (const g of [fewer, no, called]) expect(await lines(g)).toEqual([]);
    for (const g of [fewer, no, called]) await comeBack(g);
    await drain();
    expect([await lines(fewer), await lines(no), await lines(called)]).toEqual([["party_updated"], ["party_declined"], ["party_cancelled"]]);
    expect(await page(p, fewer)).toMatchObject({ accepted: true, plusOnes: 1 });
    expect(await page(p, no)).toMatchObject({ accepted: false, declined: true });
    expect(await sameEverywhere(p)).toBe(2);
  });

  it("told no and let in again meanwhile: only what holds now is said", async () => {
    const p = await party({ maxGuests: 2 });
    const a = await signIn(env, { guest: "Akinyi" });
    await say(p, a);
    await leave(a);
    await decide(p, a, false);
    await notifyJobHandlers(env.deps, new MockPush())["notify.drain"]!(env.deps, { payload: {} } as never);
    await decide(p, a, true);
    await comeBack(a);
    const rows = await env.admin.sql<{ type: string }[]>`select type from public.notifications where user_id = ${a.userId} and state = 'queued'`;
    expect(rows.map((r) => r.type)).toEqual(["party_accepted"]);
    expect(await sameEverywhere(p)).toBe(1);
  });

  it("waiting when the host stops asking for approval: let in while there is room, and counted like anybody", async () => {
    const p = await party({ maxGuests: 2, approvalNeeded: true });
    const [a, b] = [await signIn(env, { guest: "Akinyi" }), await signIn(env, { guest: "Baraka" })];
    await say(p, a, "going", 1);
    await say(p, b, "going", 1);
    await leave(a);
    await change(p, { approvalNeeded: false });
    expect(await sameEverywhere(p)).toBe(2);
    await comeBack(a);
    expect(await sameEverywhere(p)).toBe(2);
    expect([(await page(p, a))!.accepted, (await page(p, b))!.accepted]).toEqual([true, false]);
  });
});

describe("the other ways places come back or go", () => {
  it("a host whose account waits to be deleted: every guest keeps their places, before and after", async () => {
    const p = await party({ maxGuests: 2 });
    const co = await coHost(p);
    const [a, b] = [await signIn(env, { guest: "Akinyi" }), await signIn(env, { guest: "Baraka" })];
    await say(p, a, "going", 1);
    await leave(p.h);
    await expectApiError(say(p, b), 409, "plan_full");
    expect((await co.client.call("listPartyGuests", { params: { planId: p.planId } })).counts).toMatchObject({ going: 1, plusOnes: 1 });
    await comeBack(p.h);
    expect(await sameEverywhere(p)).toBe(2);
  });

  it("an account paused by staff, and given back: the places stay taken all the while", async () => {
    const p = await party({ maxGuests: 2 });
    const [a, b] = [await signIn(env, { guest: "Akinyi" }), await signIn(env, { guest: "Baraka" })];
    await say(p, a, "going", 1);
    for (const status of ["suspended", "active"]) {
      await env.admin.sql`update public.users set status = ${status} where id = ${a.userId}`;
      expect(await sameEverywhere(p)).toBe(2);
      await expectApiError(say(p, b), 409, "plan_full");
    }
  });

  it("a block, by the host or the guest: the places go for good, and its end brings none back", async () => {
    for (const byHost of [true, false]) {
      const p = await party({ maxGuests: 2 });
      const [a, b] = [await signIn(env), await signIn(env, { guest: "Baraka" })];
      await say(p, a, "going", 1);
      const [x, y] = byHost ? [p.h, a] : [a, p.h];
      await block(x, y);
      expect(await sameEverywhere(p)).toBe(0);
      await say(p, b, "going", 1);
      await unblock(x, y);
      expect(await sameEverywhere(p)).toBe(2);
      expect((await expectApiError(say(p, a), 409, "plan_full")).message).toBe("This party is full.");
    }
  });

  it("a block beside an answer on its way: the answer does not wait behind the block and count when it ends", async () => {
    const p = await party({ maxGuests: 2 });
    const [a, b] = [await signIn(env), await signIn(env, { guest: "Baraka" })];
    let blocking: Promise<Response> | undefined;
    // The answer read "no block", holds the party, and is not saved yet when the host blocks.
    await twin.admin.sql.begin(async (tx) => {
      await tx`select 1 from public.plans where id = ${p.planId} for update`;
      await tx`insert into public.party_rsvps (plan_id, user_id, answer, accepted, plus_ones) values (${p.planId}, ${a.userId}, 'going', true, 1)`;
      blocking = Promise.resolve(p.h.raw("PUT", `/users/${a.userId}/block`));
      await new Promise((r) => setTimeout(r, 400));
    });
    expect((await blocking!).status).toBeLessThan(300);
    expect(await toldIn(p.planId)).toBe(0);
    await say(p, b, "going", 1);
    await unblock(p.h, a);
    expect(await sameEverywhere(p)).toBe(2);
  });

  it("an answer left behind a block by any other way goes when the block ends, and only then; no block, nothing goes", async () => {
    const p = await party({ maxGuests: 2 });
    const [a, b] = [await signIn(env), await signIn(env, { guest: "Baraka" })];
    await say(p, a, "going", 1);
    await unblock(p.h, a);
    expect(await toldIn(p.planId)).toBe(2);
    await env.admin.sql`insert into public.blocks (blocker_id, blocked_id) values (${p.h.userId}, ${a.userId})`;
    await say(p, b, "going", 1);
    await unblock(p.h, a);
    expect(await sameEverywhere(p)).toBe(2);
    expect((await page(p, b))!.accepted).toBe(true);
  });

  it("the host's limit goes down, away and up: who is in stays in, and nobody new past it", async () => {
    const p = await party({ maxGuests: 3 });
    const [a, b, c] = [await signIn(env, { guest: "Akinyi" }), await signIn(env, { guest: "Baraka" }), await signIn(env, { guest: "Chebet" })];
    await say(p, a, "going", 1);
    await say(p, b);
    await change(p, { maxGuests: 2 });
    expect(await sameEverywhere(p)).toBe(3);
    await expectApiError(say(p, c), 409, "plan_full");
    // Places given up under the lower limit do not come back.
    await say(p, b, "cant");
    expect((await expectApiError(say(p, b), 409, "plan_full")).message).toBe("This party is full.");
    await change(p, { maxGuests: null });
    await say(p, c);
    await change(p, { maxGuests: 4 });
    await say(p, b);
    await expectApiError(say(p, b, "going", 1), 409, "plan_full");
    expect(await sameEverywhere(p)).toBe(4);
  });

  it("two hosts let in two guests at the same moment for one place: one gets it", async () => {
    for (let i = 0; i < 5; i++) {
      const p = await party({ maxGuests: 2, approvalNeeded: true });
      const co = await coHost(p);
      const [a, b] = [await signIn(env, { guest: "Akinyi" }), await signIn(env, { guest: "Baraka" })];
      await say(p, a, "going", 1);
      await say(p, b, "going", 1);
      const r = await Promise.allSettled([decide(p, a, true), decide(p, b, true, co)]);
      expect(r.map((x) => x.status).sort()).toEqual(["fulfilled", "rejected"]);
      expect(await sameEverywhere(p)).toBe(2);
    }
  });

  it("a no taken back: only while there is room, and the no stands otherwise", async () => {
    const p = await party({ maxGuests: 2 });
    const [a, b] = [await signIn(env, { guest: "Akinyi" }), await signIn(env, { guest: "Baraka" })];
    await say(p, a, "going", 1);
    await decide(p, a, false);
    await say(p, b);
    expect((await expectApiError(decide(p, a, true), 409, "plan_full")).message).toBe("Only 1 place is left, and they need 2.");
    expect(await page(p, a)).toMatchObject({ accepted: false, declined: true });
    await say(p, b, "maybe");
    await decide(p, a, true);
    expect(await sameEverywhere(p)).toBe(2);
  });

  it("a Can't go or Maybe taken back is counted again", async () => {
    const p = await party({ maxGuests: 2 });
    const [a, b] = [await signIn(env, { guest: "Akinyi" }), await signIn(env, { guest: "Baraka" })];
    for (const out of ["cant", "maybe"] as const) {
      await say(p, a, "going", 1);
      await say(p, a, out);
      await say(p, b, "going", 1);
      expect((await expectApiError(say(p, a, "going", 1), 409, "plan_full")).message).toBe("This party is full.");
      expect((await page(p, a))!.answer).toBe(out);
      await say(p, b, "cant");
    }
  });
});

describe("approval switched off while a guest waits", () => {
  it("their next answer is a first answer: in when there is room, else they hear what is left and go on waiting", async () => {
    const p = await party({ maxGuests: 3, approvalNeeded: true });
    const [a, w, n] = [await signIn(env, { guest: "Akinyi" }), await signIn(env, { guest: "Wanja" }), await signIn(env, { guest: "Njeri" })];
    await say(p, a);
    await decide(p, a, true);
    await say(p, w, "going", 2);
    await change(p, { approvalNeeded: false });
    expect(await page(p, w)).toMatchObject({ accepted: false, plusOnes: 2 });
    expect((await expectApiError(say(p, w, "going", 2), 409, "plan_full")).message).toBe("Only 2 places are left.");
    expect(await page(p, w)).toMatchObject({ accepted: false, declined: false, plusOnes: 2 });
    const v = await say(p, w, "going", 1);
    expect(v.rsvp).toMatchObject({ accepted: true, plusOnes: 1 });
    expect(v.address).toBe("House 14, Test Lane (made up)");
    expect((await expectApiError(say(p, n), 409, "plan_full")).message).toBe("This party is full.");
    expect(await sameEverywhere(p)).toBe(3);
  });

  it("the same answer again when there is room lets them in, and the host hears it once", async () => {
    const p = await party({ maxGuests: 2, approvalNeeded: true });
    const [a, w] = [await signIn(env, { guest: "Akinyi" }), await signIn(env, { guest: "Wanja" })];
    await say(p, a, "going", 1);
    await decide(p, a, true);
    await say(p, w, "going", 1);
    await change(p, { approvalNeeded: false });
    await say(p, a, "cant");
    const before = (await notes(p.h)).length;
    expect((await say(p, w, "going", 1)).rsvp).toMatchObject({ answer: "going", accepted: true });
    await say(p, w, "going", 1);
    expect((await notes(p.h)).slice(before)).toEqual(["party_rsvp"]);
  });

  it("while approval is asked, an answer lets nobody in, and a no stays a no", async () => {
    const p = await party({ approvalNeeded: true });
    const [w, x] = [await signIn(env, { guest: "Wanja" }), await signIn(env, { guest: "Zawadi" })];
    await say(p, w);
    expect((await say(p, w, "going", 1)).rsvp!.accepted).toBe(false);
    await say(p, x);
    await decide(p, x, false);
    await change(p, { approvalNeeded: false });
    await expectApiError(say(p, x), 403);
  });
});

describe("in any order", () => {
  it("220 random orders, each with answers at the same moment: never more let in than places, and one number everywhere", async () => {
    // A seed, so a red order can be run again.
    const seed = Number(process.env.PARTY_SEED ?? randomInt(1, 2 ** 31));
    let s = seed;
    const rnd = (n: number) => {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      return Math.floor((s / 2 ** 32) * n);
    };
    const pick = <T>(xs: readonly T[]): T => xs[rnd(xs.length)]!;
    const h = await signIn(env);
    const co = await signIn(env);
    const pool: Who[] = [];
    for (let i = 0; i < 5; i++) pool.push(await signIn(env));
    /** The same person through the other copy of the API. */
    const other = (g: Who) => Object.assign(caller(twin, { token: g.token, ip: g.ip }), { session: g.session, userId: g.userId }) as Who;
    const twins = new Map(pool.map((g) => [g.userId, other(g)]));
    const seen: Record<string, number> = {};
    let most = 0;
    for (let order = 0; order < 220; order++) {
      await env.admin.sql`delete from public.rate_limits`;
      let max: number | null = 2 + rnd(4);
      const p = await party({ maxGuests: max, approvalNeeded: rnd(3) === 0 }, h);
      await env.admin.sql`insert into public.plan_members (plan_id, user_id, role, state) values (${p.planId}, ${co.userId}, 'cohost', 'in')`;
      const away = new Set<string>();
      const blocks = new Set<string>();
      const did: string[] = [];
      let was = 0;
      let high = 0;
      const step = async (via: "own" | "twin"): Promise<unknown> => {
        const g = pick(pool);
        const me = via === "own" ? g : twins.get(g.userId)!;
        const what = pick(["say", "say", "say", "say", "leave", "leave", "back", "back", "block", "unblock", "limit", "yes", "yes", "no", "approval"] as const);
        did.push(`${what}:${pool.indexOf(g)}`);
        seen[what] = (seen[what] ?? 0) + 1;
        switch (what) {
          case "say": return say(p, me, pick(["going", "going", "going", "maybe", "cant"] as const), rnd(4));
          case "leave": away.add(g.userId); return g.raw("POST", "/me/account-deletion", { confirm: "DELETE", keepTakes: false });
          case "back": away.delete(g.userId); return g.raw("DELETE", "/me/account-deletion");
          case "block": blocks.add(g.userId); return h.raw("PUT", `/users/${g.userId}/block`);
          case "unblock": blocks.delete(g.userId); return h.raw("DELETE", `/users/${g.userId}/block`);
          case "limit": { const to = 2 + rnd(4); high = Math.max(high, to); max = Math.max(max ?? 0, to); return change(p, { maxGuests: to }).then(() => { max = to; }); }
          case "yes": return decide(p, g, true, pick([h, co]));
          case "no": return decide(p, g, false, pick([h, co]));
          case "approval": return change(p, { approvalNeeded: rnd(2) === 0 });
        }
      };
      for (let i = 0; i < 9; i++) {
        // One step alone, or two or three at the same moment. A refusal is an answer too; a broken server is not.
        const before = max!;
        high = before;
        const r = await Promise.allSettled(Array.from({ length: 1 + rnd(3) }, (_, n) => step(n % 2 ? "twin" : "own")));
        for (const x of r) {
          if (x.status === "rejected") expect((x.reason as { status?: number }).status, `seed ${seed}, order ${order}: ${did.join(" ")}: ${String(x.reason)}`).toBeLessThan(500);
          else if (x.value instanceof Response) expect(x.value.status, `seed ${seed}, order ${order}: ${did.join(" ")}`).toBeLessThan(500);
        }
        const [row] = await env.admin.sql<{ max: number }[]>`select max_guests as max from public.party_details where plan_id = ${p.planId}`;
        const now = await toldIn(p.planId);
        // Who is in when the limit goes down stays in: never more than the highest limit of the round, or than were in before.
        expect(now, `seed ${seed}, order ${order}: ${did.join(" ")}`).toBeLessThanOrEqual(Math.max(high, was));
        if (now > was && r.length === 1) expect(now, `seed ${seed}, order ${order}: ${did.join(" ")}`).toBeLessThanOrEqual(row!.max);
        max = row!.max;
        was = now;
        most = Math.max(most, now);
      }
      await sameEverywhere(p).catch((e: Error) => { throw new Error(`seed ${seed}, order ${order}: ${did.join(" ")}\n${e.message}`); });
      // Everybody is back for the next order, and still nobody is one too many.
      for (const g of pool) await comeBack(g);
      for (const g of pool) await unblock(h, g);
      expect(await sameEverywhere(p), `seed ${seed}, order ${order}, all back: ${did.join(" ")}`).toBeLessThanOrEqual(Math.max(max!, was));
    }
    expect(most).toBeGreaterThan(1);
    for (const k of ["say", "leave", "back", "block", "unblock", "limit", "yes", "no", "approval"]) expect(seen[k]).toBeGreaterThan(20);
  }, 600_000);
});
