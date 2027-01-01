/**
 * pxparty3-fix2: what a host decides while a guest is away (their account waits to be deleted, or staff paused it)
 * reaches the guest when they are back, whenever the host did it; a guest let in again hears that they can bring fewer;
 * after the party only a no or a call-off still goes out. And privacy, the host's guest list. Made-up people only.
 */
import { randomInt } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { adminApp } from "../../src/modules/admin";
import { notifyJobHandlers } from "../../src/modules/system/notify";
import { MockPush } from "../../src/modules/whatsapp/notify-lib";
import { ANON_KEY, AUTH_URL, authFetch, staffToken } from "../admin/fake-auth";
import { caller, expectApiError, signIn, testEnv, type TestEnv } from "../helpers";

let env: TestEnv;
/** A second copy of the API with its own connections, for steps at the same moment. */
let twin: TestEnv;
let admin: ReturnType<typeof adminApp>;
let started: Date;
let founder: Who;
beforeAll(async () => {
  env = await testEnv({ parties: true });
  twin = await testEnv({ parties: true });
  admin = adminApp(env.deps, { auth: { url: AUTH_URL, anonKey: ANON_KEY }, fetch: authFetch });
  started = (await env.admin.sql<{ now: Date }[]>`select now() as now`)[0]!.now;
  founder = await signIn(env);
  await env.admin.sql`insert into public.staff_roles (user_id, role) values (${founder.userId}, 'founder')`;
});
beforeEach(async () => {
  await env.admin.sql`delete from public.rate_limits`;
});
afterAll(async () => {
  // The files share a database: jobs left here would stand before the ones another file waits for.
  await env.admin.sql`delete from public.jobs where state = 'queued' and kind in ('blocks.settle', 'plan.organiser_gone') and created_at >= ${started}`;
  await twin.close();
  await env.close();
});

type Who = Awaited<ReturnType<typeof signIn>>;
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
const say = (p: P, g: Who, answer: "going" | "maybe" | "cant" = "going", plusOnes = 0) =>
  g.client.call("rsvpParty", { params: { planId: p.planId }, body: { linkCode: p.code, answer, plusOnes, answers: {} } });
const change = (p: P, body: Record<string, unknown>) => p.h.client.call("updateParty", { params: { planId: p.planId }, body: body as never });
const decide = (p: P, g: Who, accept: boolean) => p.h.client.call("decidePartyGuest", { params: { planId: p.planId, userId: g.userId }, body: { accept } });
const callOff = (p: P) => p.h.client.call("cancelParty", { params: { planId: p.planId } });
const leave = async (g: Who) => expect((await g.raw("POST", "/me/account-deletion", { confirm: "DELETE", keepTakes: false })).status).toBe(202);
const comeBack = (g: Who) => g.raw("DELETE", "/me/account-deletion");

/** Staff pause an account over a report, on either of the two staff routes. Returns the report. */
type Route = "app" | "console";
async function staff(g: Who, route: Route, action: "suspend" | "restore"): Promise<string> {
  // One a refused step left open would stand in the way.
  await env.admin.sql`update public.reports set status = 'dismissed' where reporter_id = ${founder.userId} and target_id = ${g.userId} and status in ('open', 'reviewing')`;
  const [r] = await env.admin.sql<{ id: string }[]>`
    insert into public.reports (reporter_id, target_table, target_id, reason, category) values (${founder.userId}, 'users', ${g.userId}, 'other', 'other') returning id`;
  const [v] = await env.admin.sql<{ seen: string; version: string }[]>`
    select to_json(updated_at) #>> '{}' as seen, to_char(updated_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') as version from public.reports where id = ${r!.id}`;
  const res = route === "app"
    ? await founder.raw("POST", `/staff/moderation/reports/${r!.id}/decision`, { version: v!.version, action, reason: "A reason for the test" })
    : await admin.request("http://api.test/admin/actions/report.decide", {
      method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${await staffToken(founder.userId)}` },
      body: JSON.stringify({ reportId: r!.id, action, reason: "A reason for the test", seen: v!.seen }) });
  expect(res.status, await res.clone().text()).toBe(200);
  return r!.id;
}
async function appealWon(g: Who, route: Route, reportId: string): Promise<void> {
  if (route === "console") {
    await env.admin.sql`update public.reports set appeal_state = 'requested' where id = ${reportId}`;
    const res = await admin.request("http://api.test/admin/actions/report.appeal", {
      method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${await staffToken(founder.userId)}` },
      body: JSON.stringify({ reportId, outcome: "overturned", reason: "A reason for the test" }) });
    expect(res.status, await res.clone().text()).toBe(200);
    return;
  }
  const [n] = await env.admin.sql<{ id: string }[]>`select id from public.moderation_notices where user_id = ${g.userId} and action = 'suspend' order by created_at desc limit 1`;
  expect((await g.raw("POST", `/me/moderation-notices/${n!.id}/appeal`, { text: "That was not me, please look again." })).status).toBe(200);
  const res = await founder.raw("POST", `/staff/moderation/notices/${n!.id}/appeal-decision`, { outcome: "overturned", reason: "A reason for the test" });
  expect(res.status, await res.clone().text()).toBe(200);
}

/** The sender's round, for these people only: what waits for others in the shared database stays. */
async function drain(...to: Who[]): Promise<void> {
  await env.admin.sql`update public.notifications set deliver_after = now() + interval '1 day' where state = 'queued' and deliver_after is null and user_id <> all(${to.map((g) => g.userId)}::uuid[])`;
  await notifyJobHandlers(env.deps, new MockPush())["notify.drain"]!(env.deps, { payload: {} } as never);
}
/** What reached them: nobody here has a phone, so it is a line in their Activity. */
const heard = async (g: Who) => (await env.admin.sql<{ type: string }[]>`
  select type from public.notifications where user_id = ${g.userId} and channel = 'in_app' and content is not null order by type`).map((n) => n.type);
/** The rows of a guest as if the host had done it this long ago. */
const olderBy = (g: Who, by: string) => env.admin.sql`update public.notifications set created_at = created_at - ${by}::interval where user_id = ${g.userId}`;

/** Three guests who were told that they are in, and then the host's news: fewer plus-ones, a no, a call-off. */
async function threeWithNews() {
  const [p, off] = [await party(), await party()];
  const [fewer, no, called] = [await signIn(env, { guest: "Akinyi" }), await signIn(env, { guest: "Baraka" }), await signIn(env, { guest: "Chebet" })];
  await say(p, fewer, "going", 2);
  await say(p, no);
  await say(off, called);
  const all = [fewer, no, called];
  const news = async () => {
    await change(p, { plusOnesAllowed: 1 });
    await decide(p, no, false);
    await callOff(off);
  };
  const whatTheyHeard = async () => [await heard(fewer), await heard(no), await heard(called)];
  return { p, all, news, whatTheyHeard };
}
const EACH = [["party_updated"], ["party_declined"], ["party_cancelled"]];

describe("news made before the guest went away, and not sent yet", () => {
  it("reaches a guest who keeps the account: fewer plus-ones, a no, a call-off", async () => {
    const t = await threeWithNews();
    await t.news();
    for (const g of t.all) await olderBy(g, "2 hours");
    for (const g of t.all) await leave(g);
    await drain(...t.all);
    expect(await t.whatTheyHeard()).toEqual([[], [], []]);
    for (const g of t.all) expect((await comeBack(g)).status).toBe(200);
    await drain(...t.all);
    expect(await t.whatTheyHeard()).toEqual(EACH);
    // Once: coming back again says nothing twice.
    for (const g of t.all) await comeBack(g);
    await drain(...t.all);
    expect(await t.whatTheyHeard()).toEqual(EACH);
  });

  for (const route of ["app", "console"] as const) {
    it(`reaches a guest whose account staff paused and gave back (${route}), made before the pause or during it`, async () => {
      for (const before of [true, false]) {
        const t = await threeWithNews();
        if (before) await t.news();
        for (const g of t.all) await staff(g, route, "suspend");
        if (!before) await t.news();
        await drain(...t.all);
        expect(await t.whatTheyHeard()).toEqual([[], [], []]);
        for (const g of t.all) await staff(g, route, "restore");
        await drain(...t.all);
        expect(await t.whatTheyHeard()).toEqual(EACH);
      }
    });

    it(`reaches a guest whose appeal is won (${route})`, async () => {
      const p = await party();
      const g = await signIn(env, { guest: "Akinyi" });
      await say(p, g);
      const reportId = await staff(g, route, "suspend");
      await decide(p, g, false);
      await drain(g);
      expect(await heard(g)).toEqual([]);
      await appealWon(g, route, reportId);
      await drain(g);
      expect(await heard(g)).toEqual(["party_declined"]);
    });
  }

  it("paused and waiting to be deleted at once: said when both are over, in either order", async () => {
    for (const keepFirst of [true, false]) {
      const p = await party();
      const g = await signIn(env, { guest: "Akinyi" });
      await say(p, g);
      await decide(p, g, false);
      await leave(g);
      await staff(g, "console", "suspend");
      await drain(g);
      const back = [async () => { expect((await comeBack(g)).status).toBe(200); }, async () => { await staff(g, "console", "restore"); }];
      if (!keepFirst) back.reverse();
      await back[0]!();
      await drain(g);
      expect(await heard(g)).toEqual([]);
      await back[1]!();
      await drain(g);
      expect(await heard(g)).toEqual(["party_declined"]);
    }
  });

  it("kept in the very second the sender holds the news: it still goes out", async () => {
    const p = await party();
    const g = await signIn(env, { guest: "Akinyi" });
    await say(p, g);
    await decide(p, g, false);
    await leave(g);
    let back: Promise<Response> | undefined;
    // The sender read "waits to be deleted", and has not saved yet that it holds the news.
    await twin.admin.sql.begin(async (tx) => {
      await tx`select 1 from public.notifications where user_id = ${g.userId} and state = 'queued' for update`;
      await tx`select pg_advisory_xact_lock(hashtextextended(${"notify:" + g.userId}, 0))`;
      back = Promise.resolve(comeBack(g));
      await new Promise((r) => setTimeout(r, 400));
      await tx`update public.notifications set state = 'suppressed', suppression_reason = 'account_inactive', updated_at = now() where user_id = ${g.userId} and state = 'queued'`;
    });
    expect((await back!).status).toBe(200);
    await drain(g);
    expect(await heard(g)).toEqual(["party_declined"]);
  });
});

describe("after the party", () => {
  it("only a no or a call-off still goes out: nobody is told to come to a party that is over", async () => {
    for (const how of ["kept", "given back"] as const) {
      const [p, off] = [await party({ approvalNeeded: true }), await party()];
      const [inn, fewer, no, called] = [await signIn(env, { guest: "Akinyi" }), await signIn(env, { guest: "Baraka" }), await signIn(env, { guest: "Chebet" }), await signIn(env, { guest: "Dalmas" })];
      const all = [inn, fewer, no, called];
      for (const g of [inn, fewer, no]) await say(p, g, "going", g === fewer ? 2 : 0);
      await say(off, called);
      for (const g of [fewer, no]) await decide(p, g, true);
      await drain(...all);
      const before = await Promise.all(all.map(heard));
      for (const g of all) await (how === "kept" ? leave(g) : staff(g, "app", "suspend"));
      await decide(p, inn, true);
      await change(p, { plusOnesAllowed: 1 });
      await decide(p, no, false);
      await callOff(off);
      await p.h.client.call("postPartyMessage", { params: { planId: p.planId }, body: { body: "Bring a jacket." } });
      await drain(...all);
      await env.admin.sql`update public.plans set proposed_window = tstzrange(now() - interval '5 hours', now() - interval '1 hour', '[)') where id in (${p.planId}, ${off.planId})`;
      for (const g of all) await (how === "kept" ? comeBack(g) : staff(g, "app", "restore"));
      await drain(...all);
      const now = await Promise.all(all.map(heard));
      expect(now.map((x, i) => x.filter((n) => !before[i]!.includes(n)))).toEqual([[], [], ["party_declined"], ["party_cancelled"]]);
    }
  });
});

describe("fewer plus-ones, and let in again after a no", () => {
  it("the guest hears that they are in, and that they can bring fewer", async () => {
    const p = await party({ maxGuests: 3 });
    const g = await signIn(env, { guest: "Akinyi" });
    await say(p, g, "going", 2);
    await decide(p, g, false);
    await drain(g);
    await change(p, { plusOnesAllowed: 1 });
    await drain(g);
    expect(await heard(g)).toEqual(["party_declined"]);
    await change(p, { maxGuests: 2 });
    // Two places are enough: they may bring one, not two.
    expect(await decide(p, g, true)).toMatchObject({ accepted: true, plusOnes: 1 });
    await drain(g);
    expect(await heard(g)).toEqual(expect.arrayContaining(["party_accepted", "party_updated"]));
    expect((await g.client.call("getMyParty", { params: { planId: p.planId } })).rsvp).toMatchObject({ accepted: true, plusOnes: 1 });
  });

  it("the no counts the places they may take now, and a limit put back up takes nothing from them", async () => {
    const p = await party({ maxGuests: 2 });
    const [g, b] = [await signIn(env, { guest: "Akinyi" }), await signIn(env, { guest: "Baraka" })];
    await say(p, g, "going", 1);
    await decide(p, g, false);
    await say(p, b);
    await change(p, { plusOnesAllowed: 0 });
    await change(p, { plusOnesAllowed: 3 });
    expect((await expectApiError(decide(p, g, true), 409, "plan_full")).message).toBe("Only 1 place is left, and they need 2.");
    await change(p, { plusOnesAllowed: 0 });
    expect(await decide(p, g, true)).toMatchObject({ accepted: true, plusOnes: 0 });
  });

  it("cut first, then a no before it was said: said at the yes, once", async () => {
    const p = await party();
    const g = await signIn(env, { guest: "Akinyi" });
    await say(p, g, "going", 2);
    await change(p, { plusOnesAllowed: 1 });
    await decide(p, g, false);
    await drain(g);
    expect(await heard(g)).toEqual(["party_declined"]);
    for (let i = 0; i < 2; i++) {
      await decide(p, g, true);
      await drain(g);
      await decide(p, g, false);
      await drain(g);
    }
    await decide(p, g, true);
    await drain(g);
    expect((await heard(g)).filter((t) => t === "party_updated")).toEqual(["party_updated"]);
  });

  it("nothing about plus-ones to a guest who loses none", async () => {
    const p = await party();
    const g = await signIn(env, { guest: "Akinyi" });
    await say(p, g, "going", 1);
    await decide(p, g, false);
    await change(p, { plusOnesAllowed: 1 });
    await decide(p, g, true);
    await drain(g);
    expect(await heard(g)).toEqual(["party_accepted"]);
  });
});

describe("privacy, the host's guest list", () => {
  it("every guest on it gets the host the same answers", async () => {
    const p = await party();
    const [a, b] = [await signIn(env), await signIn(env)];
    await env.admin.sql`update public.users set first_name = 'Test' where id = any(${[a.userId, b.userId]}::uuid[])`;
    for (const g of [a, b]) await say(p, g);
    await leave(b);
    const answers = async (g: Who) => {
      const out: unknown[] = [];
      const ask = async (method: string, path: string, body?: unknown) => {
        const r = await p.h.raw(method, path, body);
        out.push([method, r.status, JSON.parse((await r.text()).replaceAll(g.userId, "them").replace(/"(id|createdAt|blockedAt)":"(?!them)[^"]*"/g, '"$1":"-"'))]);
      };
      await ask("POST", "/reports", { targetType: "user", targetId: g.userId, reason: "threat", note: "Words" });
      await ask("GET", `/users/${g.userId}/block`);
      await ask("PUT", `/users/${g.userId}/block`);
      await ask("PUT", `/users/${g.userId}/block`);
      await ask("GET", "/me/blocks");
      await ask("POST", "/reports", { targetType: "user", targetId: g.userId, reason: "spam" });
      out.push((await p.h.client.call("listPartyGuests", { params: { planId: p.planId } })).guests.some((x) => x.userId === g.userId));
      await ask("DELETE", `/users/${g.userId}/block`);
      await ask("GET", "/me/blocks");
      return out;
    };
    const [first, second] = [await answers(a), await answers(b)];
    expect(first.slice(0, 3)).toMatchObject([["POST", 201, { report: { status: "open" } }], ["GET", 200, { plans: [], crews: [] }], ["PUT", 200, { blocked: true }]]);
    expect(second).toEqual(first);
    const stored = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.reports where reporter_id = ${p.h.userId} group by target_id`;
    expect(stored.map((r) => r.n)).toEqual([1, 1]);
  });

  it("an account that is gone is nobody, as before", async () => {
    const p = await party();
    const g = await signIn(env);
    await say(p, g);
    await leave(g);
    await env.admin.sql`update public.users set deleted_at = now() - interval '1 second' where id = ${g.userId}`;
    const r = await p.h.raw("PUT", `/users/${g.userId}/block`);
    expect([r.status, ((await r.json()) as { error: { message: string } }).error.message]).toEqual([404, "No such person."]);
    expect((await p.h.raw("POST", "/reports", { targetType: "user", targetId: g.userId, reason: "spam" })).status).toBe(404);
  });
});

describe("in any order", () => {
  const ORDERS = 300;
  it(`${ORDERS} random orders with news held on the way: what a guest last heard is what is so, and never more in than places`, async () => {
    const seed = Number(process.env.PARTY_SEED ?? randomInt(1, 2 ** 31));
    let s = seed;
    const rnd = (n: number) => {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      return Math.floor((s / 2 ** 32) * n);
    };
    const pick = <T>(xs: readonly T[]): T => xs[rnd(xs.length)]!;
    const h = await signIn(env);
    const pool: Who[] = [];
    for (let i = 0; i < 4; i++) pool.push(await signIn(env));
    const twins = new Map(pool.map((g) => [g.userId, Object.assign(caller(twin, { token: g.token, ip: g.ip }), { session: g.session, userId: g.userId }) as Who]));
    const did: Record<string, number> = {};
    let [compared, calledOff] = [0, 0];
    const held = new Set<string>();
    for (let order = 0; order < ORDERS; order++) {
      await env.admin.sql`delete from public.rate_limits`;
      await env.admin.sql`delete from public.notifications where user_id = any(${pool.map((g) => g.userId)}::uuid[])`;
      const p = await party({ maxGuests: 3 + rnd(5), approvalNeeded: rnd(3) === 0 }, h);
      /** What each guest believes: from their own answer's page, then from what reached them. `plus` null: told that it changed. */
      const believes = new Map<string, { in: boolean; no: boolean; off: boolean; plus: number | null }>();
      const read = new Set<string>();
      const log: string[] = [];
      const at = () => `seed ${seed}, order ${order}: ${log.join(" ")}`;
      const listen = async () => {
        const rows = await env.admin.sql<{ id: string; userId: string; type: string; what: string[] | null }[]>`
          select id, user_id, type, payload -> 'what' as what from public.notifications
           where user_id = any(${pool.map((g) => g.userId)}::uuid[]) and channel = 'in_app' and content is not null order by updated_at, id`;
        for (const n of rows) {
          if (read.has(n.id)) continue;
          read.add(n.id);
          const b = believes.get(n.userId);
          if (!b) continue;
          if (n.type === "party_accepted") Object.assign(b, { in: true, no: false });
          else if (n.type === "party_declined") Object.assign(b, { in: false, no: true });
          else if (n.type === "party_cancelled") b.off = true;
          else if (n.type === "party_updated" && n.what?.includes("plus_ones")) b.plus = null;
        }
      };
      let off = false;
      const step = async (via: "own" | "twin"): Promise<unknown> => {
        const g = pick(pool);
        const me = via === "own" ? g : twins.get(g.userId)!;
        const what = pick(["say", "say", "say", "leave", "leave", "back", "pause", "give", "send", "send", "yes", "yes", "no", "no", "fewer", "more", "limit", "approval", "block", "off", "gone", "gone", "gone"] as const);
        log.push(`${what}:${pool.indexOf(g)}`);
        did[what] = (did[what] ?? 0) + 1;
        switch (what) {
          case "say": {
            const v = await say(p, me, pick(["going", "going", "going", "maybe", "cant"] as const), rnd(4));
            believes.set(g.userId, { in: v.rsvp!.accepted, no: v.rsvp!.declined, off: false, plus: v.rsvp!.plusOnes });
            return;
          }
          case "leave": return g.raw("POST", "/me/account-deletion", { confirm: "DELETE", keepTakes: false });
          case "back": return me.raw("DELETE", "/me/account-deletion");
          case "pause": return env.admin.sql`update public.users set status = 'suspended' where id = ${g.userId}`;
          case "give": return staff(g, pick(["app", "console"] as const), "restore").catch(() => undefined);
          case "send": return drain(...pool);
          case "yes": return decide(p, g, true);
          case "no": return decide(p, g, false);
          case "fewer": return change(p, { plusOnesAllowed: rnd(2) });
          case "more": return change(p, { plusOnesAllowed: 3 });
          case "limit": return change(p, { maxGuests: 3 + rnd(5) });
          case "approval": return change(p, { approvalNeeded: rnd(2) === 0 });
          case "block": await h.raw("PUT", `/users/${g.userId}/block`); return h.raw("DELETE", `/users/${g.userId}/block`);
          case "gone": {
            // Away, with the host's news made just before or just after, and the sender coming by meanwhile.
            const go = () => (rnd(2) ? g.raw("POST", "/me/account-deletion", { confirm: "DELETE", keepTakes: false }) : env.admin.sql`update public.users set status = 'suspended' where id = ${g.userId}`);
            const news = pick([() => decide(p, g, false), () => decide(p, g, false), () => decide(p, g, true), () => change(p, { plusOnesAllowed: 0 })]);
            for (const f of rnd(2) ? [go, news] : [news, go]) await Promise.resolve(f()).catch((e: { status?: number }) => { if ((e.status ?? 500) >= 500) throw e; });
            return drain(...pool);
          }
          case "off": if (rnd(4) === 0) { off = true; return callOff(p); } return;
        }
      };
      const count = async () => (await env.admin.sql<{ n: number; max: number }[]>`
        select coalesce((select sum(1 + plus_ones) from public.party_rsvps where plan_id = d.plan_id and answer = 'going' and accepted and not declined), 0)::int as n, d.max_guests as max
          from public.party_details d where d.plan_id = ${p.planId}`)[0]!;
      // Most have answered before anything else happens.
      for (const g of pool.slice(rnd(2))) {
        await say(p, g, "going", rnd(3)).then((v) => believes.set(g.userId, { in: v.rsvp!.accepted, no: false, off: false, plus: v.rsvp!.plusOnes }), () => undefined);
      }
      let was = await count();
      for (let i = 0; i < 8; i++) {
        const r = await Promise.allSettled(Array.from({ length: 1 + rnd(2) }, (_, n) => step(n % 2 ? "twin" : "own")));
        for (const x of r) {
          if (x.status === "rejected") expect((x.reason as { status?: number }).status ?? 500, `${at()}: ${String(x.reason)}`).toBeLessThan(500);
          else if (x.value instanceof Response) expect(x.value.status, at()).toBeLessThan(500);
        }
        const now = await count();
        expect(now.n, at()).toBeLessThanOrEqual(Math.max(was.n, was.max, now.max));
        was = now;
        await listen();
        for (const n of await env.admin.sql<{ id: string }[]>`select id from public.notifications where user_id = any(${pool.map((g) => g.userId)}::uuid[]) and suppression_reason = 'account_inactive'`) held.add(n.id);
      }
      // Everybody is back, and everything that can go out is out.
      for (const g of pool) {
        expect((await comeBack(g)).status, at()).toBe(200);
        const [u] = await env.admin.sql<{ status: string }[]>`select status from public.users where id = ${g.userId}`;
        if (u!.status === "suspended") await staff(g, pick(["app", "console"] as const), "restore");
      }
      await drain(...pool);
      await listen();
      if (off) calledOff++;
      const rows = await env.admin.sql<{ userId: string; answer: string; accepted: boolean; declined: boolean; plusOnes: number }[]>`
        select user_id, answer, accepted, declined, plus_ones from public.party_rsvps where plan_id = ${p.planId}`;
      for (const r of rows) {
        const b = believes.get(r.userId);
        // Somebody who said "Can't go" has nothing to be told.
        if (!b || r.answer === "cant") continue;
        compared++;
        const who = `${at()}, guest ${pool.findIndex((g) => g.userId === r.userId)}: ${JSON.stringify({ b, r })}`;
        // Called off: nobody goes on believing that they are in.
        if (off) { expect(b.off || !b.in, who).toBe(true); continue; }
        expect({ in: b.in, no: b.no }, who).toEqual({ in: r.accepted, no: r.declined });
        if (r.accepted && b.plus !== null) expect(b.plus, who).toBe(r.plusOnes);
      }
    }
    for (const k of ["say", "leave", "back", "pause", "give", "send", "yes", "no", "fewer", "more", "limit", "approval", "block"]) expect(did[k], k).toBeGreaterThan(50);
    expect(compared).toBeGreaterThan(300);
    expect(held.size).toBeGreaterThan(150);
    expect(calledOff).toBeGreaterThan(10);
  }, 600_000);
});
