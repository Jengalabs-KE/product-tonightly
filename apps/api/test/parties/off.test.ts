/**
 * PARTIES off, the default: the API refuses every party route, and a party somebody already made shows
 * nowhere, not even as an ordinary plan. Nothing is deleted: with the setting on it is all still there.
 */
import { randomUUID } from "node:crypto";
import { routes, type RouteDef } from "@tonightly/contracts";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadConfig } from "../../src/config";
import { partyJobHandlers } from "../../src/modules/parties/jobs";
import { partyHandlers } from "../../src/modules/parties/routes";
import { notifyJobHandlers } from "../../src/modules/system/notify";
import { caller, signIn, testEnv, type Caller, type TestEnv } from "../helpers";

/** The same database twice: `on` makes the party, `off` is the app as the friends' test runs it. */
let on: TestEnv;
let off: TestEnv;
let host: Awaited<ReturnType<typeof signIn>>;
let guest: Awaited<ReturnType<typeof signIn>>;
let planId: string;
let code: string;
let ordinary: string;

const as = (env: TestEnv, who: Caller) => caller(env, { token: who.token });

beforeAll(async () => {
  on = await testEnv({ parties: true });
  off = await testEnv();
  host = await signIn(on);
  guest = await signIn(on, { guest: "Wanjiru" });
  const d = new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10);
  const window = { start: `${d}T16:00:00.000Z`, end: `${d}T19:00:00.000Z` };
  const v = await host.client.call("createParty", { body: { title: "Test birthday", type: "birthday", planDate: d, window, address: "House 14, Test Lane (made up)" } });
  planId = v.party.planId;
  code = v.host!.linkCode;
  await guest.client.call("rsvpParty", { params: { planId }, body: { linkCode: code, answer: "going" } });
  ordinary = (await host.client.call("createPlan", { body: { occasion: "dinner", planDate: d, proposedWindow: window } })).plan.id;
});
afterAll(async () => {
  await on.close();
  await off.close();
});

/** Every party route in the contract, with the real party's IDs in its address. */
const partyRoutes = Object.entries(routes as unknown as Record<string, RouteDef>).filter(([, d]) => d.path === "/parties" || d.path.startsWith("/parties/"));
const address = (path: string) => path.replace(":planId", planId).replace(":linkCode", code).replace(":userId", guest.userId);
const BODY: Record<string, unknown> = {
  updateParty: { title: "Changed" }, rsvpParty: { answer: "maybe", linkCode: "x" }, decidePartyGuest: { accept: false },
  postPartyMessage: { body: "Hello" }, reportParty: { reason: "spam" },
};

async function kept() {
  const [r] = await on.admin.sql`
    select (select count(*)::int from public.plans where kind = 'party') as parties, (select count(*)::int from public.party_details) as details,
           (select count(*)::int from public.party_rsvps) as answers, (select count(*)::int from public.plan_messages where plan_id = ${planId}) as messages,
           (select count(*)::int from public.reports where target_id = ${planId}) as reports,
           (select title || status || state_version from public.plans where id = ${planId}) as party`;
  return r;
}

describe("the setting", () => {
  it("is off unless PARTIES is exactly on", () => {
    expect(loadConfig({ TONIGHTLY_ENV: "test" }).parties).toBe(false);
    expect(loadConfig({ TONIGHTLY_ENV: "test", PARTIES: "true" }).parties).toBe(false);
    expect(loadConfig({ TONIGHTLY_ENV: "test", PARTIES: "on" }).parties).toBe(true);
  });
});

describe("every party route is refused", () => {
  it("the list below is every party handler", () => {
    expect(partyRoutes.map(([n]) => n).sort()).toEqual(Object.keys(partyHandlers).sort());
  });

  it.each(partyRoutes.map(([name, d]) => [name, d.method, d.path] as const))("%s: %s %s", async (name, method, path) => {
    const before = await kept();
    const body = method === "GET" ? undefined : (BODY[name] ?? {});
    // The host, the guest who is in, and someone signed out: the same words as an address we never had.
    for (const who of [as(off, host), as(off, guest), caller(off)]) {
      const r = await who.raw(method, address(path), body);
      expect(r.status).toBe(404);
      expect(await r.json()).toEqual({ error: { code: "not_found", message: "No such endpoint." } });
    }
    expect(await kept()).toEqual(before);
  });

  it("creating one with a good body too, and any other address under /parties", async () => {
    const d = new Date(Date.now() + 4 * 86_400_000).toISOString().slice(0, 10);
    const before = await kept();
    const made = await as(off, host).raw("POST", "/parties", { title: "Test party", type: "house_party", planDate: d, window: { start: `${d}T16:00:00.000Z`, end: `${d}T19:00:00.000Z` } });
    expect(made.status).toBe(404);
    for (const [m, p] of [["GET", "/parties/"], ["DELETE", `/parties/${planId}`], ["GET", `/parties/${planId}/anything/new`]] as const)
      expect((await as(off, host).raw(m, p)).status, `${m} ${p}`).toBe(404);
    expect(await kept()).toEqual(before);
  });
});

describe("a party that already exists does not show", () => {
  it("not in the host's plans, which Today and Plans read; the ordinary plan stays", async () => {
    const ids = async (env: TestEnv, q = {}) => (await as(env, host).client.call("listPlans", { query: q })).plans.map((p) => p.id);
    expect(await ids(off)).toEqual([ordinary]);
    expect(await ids(off, { status: "gathering" })).not.toContain(planId);
    expect(await ids(on)).toEqual(expect.arrayContaining([ordinary, planId]));
  });

  it("not through a plan route: opening, calling off, its chat, its night", async () => {
    const before = await kept();
    const h = as(off, host);
    for (const [m, p] of [["GET", ""], ["PATCH", ""], ["POST", "/cancel"], ["GET", "/messages"], ["GET", "/night"], ["GET", "/bookings"], ["GET", "/guests"]] as const) {
      const r = await h.raw(m, `/plans/${planId}${p}`, m === "GET" ? undefined : {});
      expect(r.status, `${m} ${p}`).toBe(404);
      expect((await r.json() as { error: { message: string } }).error.message).toBe("No such Plan.");
    }
    expect(await kept()).toEqual(before);
    // The same answer as a plan that never was, signed in or out.
    expect((await h.raw("GET", `/plans/${randomUUID()}`)).status).toBe(404);
    expect((await caller(off).raw("GET", `/plans/${planId}`)).status).toBe(401);
  });

  it("an ordinary plan answers as before", async () => {
    const h = as(off, host);
    expect((await h.client.call("getPlan", { params: { planId: ordinary } })).plan.id).toBe(ordinary);
    expect((await h.raw("GET", `/plans/${ordinary}/messages`)).status).toBe(200);
    expect((await h.raw("GET", `/plans/${ordinary}/night`)).status).toBe((await as(on, host).raw("GET", `/plans/${ordinary}/night`)).status);
  });
});

describe("notices about parties", () => {
  it("one already sent is not in Activity, and the switch for them is not in Settings", async () => {
    const [n] = await on.admin.sql<{ id: string }[]>`
      insert into public.notifications (user_id, type, payload, state, channel, content)
      values (${host.userId}, 'party_reminder', ${on.admin.sql.json({ planId })}, 'sent', 'push',
              ${on.admin.sql.json({ title: "Party soon", body: "Test birthday", url: `tonightly://party/${planId}` })}) returning id`;
    const items = async (env: TestEnv) => (await as(env, host).client.call("listActivity", {})).items.map((i) => i.id);
    expect(await items(off)).not.toContain(n!.id);
    expect(await items(on)).toContain(n!.id);
    const types = async (env: TestEnv) => (await as(env, host).client.call("getNotificationSettings")).types.map((t) => t.type);
    expect(await types(on)).toEqual(expect.arrayContaining(["party_reminder", "party_accepted", "party_cancelled"]));
    expect((await types(off)).filter((t) => t.startsWith("party_"))).toEqual([]);
    expect(await types(off)).toEqual((await types(on)).filter((t) => !t.startsWith("party_")));
    expect((await as(off, host).raw("PUT", "/me/notification-settings/party_reminder", { push: false })).status).toBe(400);
  });

  it("no reminder is written, and one already waiting is held", async () => {
    const reminders = async () => (await on.admin.sql<{ n: number }[]>`select count(*)::int as n from public.notifications where type = 'party_reminder'`)[0]!.n;
    const [p] = await on.admin.sql<{ v: number }[]>`select state_version as v from public.plans where id = ${planId}`;
    const job = { payload: { planId, which: "three_hours", expectedVersion: p!.v } } as never;
    const before = await reminders();
    expect(await partyJobHandlers["party.reminder"]!(off.deps, job)).toEqual({ skipped: true });
    expect(await reminders()).toBe(before);

    // The sender takes the oldest waiting notices first, a set number at a time. Other test files leave
    // theirs in the shared test database, so put them off, or this one may not be reached.
    await on.admin.sql`update public.notifications set deliver_after = now() + interval '1 day' where state = 'queued'`;
    await on.admin.sql`update public.notifications set claimed_at = now() where state = 'sending'`;
    const [w] = await on.admin.sql<{ id: string }[]>`
      insert into public.notifications (user_id, type, payload) values (${host.userId}, 'party_reminder', ${on.admin.sql.json({ planId, which: "three_hours" })}) returning id`;
    const push = { send: async () => { throw new Error("nothing about a party may be sent"); }, receipts: async () => [] } as never;
    await notifyJobHandlers(off.deps, push)["notify.drain"]!(off.deps, { payload: {} } as never);
    const [after] = await on.admin.sql<{ state: string; content: unknown }[]>`select state, content from public.notifications where id = ${w!.id}`;
    expect(after).toEqual({ state: "suppressed", content: null });
  });
});
