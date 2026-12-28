/**
 * JOIN on WhatsApp follows the app's join, with no web request behind it: nobody holds a browser's guest
 * token here, so a guest place on the plan is never touched, and a member is never added twice.
 * Made-up data only.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { tomorrowEvening } from "../../../../test/helpers";
import { caller, signIn, waEnv, waNumber, type WaEnv } from "./wa-helpers";

let e: WaEnv;
beforeAll(async () => {
  e = await waEnv();
});
afterAll(async () => {
  await e.close();
});

async function plan() {
  const org = await signIn(e);
  const { plan: p } = await org.client.call("createPlan", { body: { occasion: "dinner", preset: "simple", ...tomorrowEvening() } });
  return { org, id: p.id, code: p.linkCode! };
}
type P = Awaited<ReturnType<typeof plan>>;
const members = (p: P) => e.admin.sql<{ userId: string; state: string; joinedVia: string; joinApproved: boolean }[]>`
  select user_id, state, joined_via, join_approved from public.plan_members where plan_id = ${p.id} and role = 'member' order by created_at`;
const guests = (p: P) => e.admin.sql<{ firstName: string; state: string }[]>`select first_name, state from public.plan_guests where plan_id = ${p.id}`;
const joinedEvents = (p: P) => e.admin.sql`
  select 1 from public.whatsapp_agent_events where plan_ref = ${p.id} and type = 'joined'`;
const webGuest = (p: P, firstName: string) =>
  caller(e).client.call("joinGuestPlan", { params: { linkCode: p.code }, body: { firstName } });
const inCount = async (p: P) => (await caller(e).client.call("getGuestPlan", { params: { linkCode: p.code } })).inCount;

describe("JOIN on WhatsApp", () => {
  it("adds a new person once, and a second JOIN changes nothing", async () => {
    const p = await plan();
    const who = waNumber();
    await e.say(who, `JOIN ${p.code}`, { name: "Amani Demo" });
    expect(e.lastTo(who)?.text).toContain("Hi Amani, you're in the Dinner plan");
    const first = await members(p);
    expect(first).toMatchObject([{ state: "in", joinedVia: "whatsapp", joinApproved: true }]);
    await e.say(who, `JOIN ${p.code}`, { name: "Amani Demo" });
    expect(await members(p)).toEqual(first);
  });

  it("someone on the plan from the app is not added again, and one who said no is back in", async () => {
    const p = await plan();
    const b = await signIn(e);
    await b.client.call("joinPlan", { body: { linkCode: p.code } });
    await b.client.call("setMyState", { params: { planId: p.id }, body: { state: "out" } });
    await e.say(b.phone!.slice(1), `JOIN ${p.code}`);
    expect(await members(p)).toMatchObject([{ userId: b.userId, state: "in", joinedVia: "link" }]);
    expect(e.lastTo(b.phone!.slice(1))?.text).toBe("Welcome back. You're in the Dinner plan again. Tap below to vote.");
  });

  it("a web guest's place stays theirs, whatever the name", async () => {
    const p = await plan();
    await webGuest(p, "Amani");
    await e.say(waNumber(), `JOIN ${p.code}`, { name: "Amani Demo" });
    expect(await guests(p)).toEqual([{ firstName: "Amani", state: "in" }]);
    expect(await members(p)).toHaveLength(1);
    expect(await inCount(p)).toBe(3);
  });

  it("who joined here and holds a guest place in a browser is counted once when they say there it is theirs", async () => {
    const p = await plan();
    const b = await signIn(e);
    const { token } = await webGuest(p, "Amani");
    await e.say(b.phone!.slice(1), `JOIN ${p.code}`);
    expect(await inCount(p)).toBe(3);
    const r = await b.raw("POST", "/plans/join", { linkCode: p.code, guestPlace: "mine" }, { "x-guest-tokens": token });
    expect(r.status).toBe(200);
    expect(await guests(p)).toHaveLength(0);
    expect(await members(p)).toMatchObject([{ userId: b.userId, state: "in", joinedVia: "whatsapp" }]);
    expect(await inCount(p)).toBe(2);
  });

  it("a decided plan whose time is over counts nobody in and tells the booking agent nothing", async () => {
    const p = await plan();
    await e.admin.sql`update public.plans set status = 'locked', agreed_window = null,
      proposed_window = tstzrange(now() - interval '29 hours', now() - interval '26 hours') where id = ${p.id}`;
    const who = waNumber();
    await e.say(who, `JOIN ${p.code}`, { name: "Amani Demo" });
    expect(e.lastTo(who)?.text).toBe("The Dinner plan has ended, so it can't take new votes.");
    expect(await members(p)).toHaveLength(0);
    expect(await joinedEvents(p)).toHaveLength(0);
  });

  it("a new person who only gets a place in line is not told to the booking agent as joined", async () => {
    const p = await plan();
    await p.org.client.call("updatePlan", { params: { planId: p.id }, body: { seatLimit: 2 } });
    const b = await signIn(e);
    await b.client.call("joinPlan", { body: { linkCode: p.code } });
    const who = waNumber();
    await e.say(who, `JOIN ${p.code}`, { name: "Amani Demo" });
    expect(e.lastTo(who)?.text).toContain("in line");
    expect(await joinedEvents(p)).toHaveLength(0);
  });

  it.each(["locked", "voting"])("a plan (%s) with no time whose day has passed counts nobody in", async (status) => {
    const p = await plan();
    await e.admin.sql`update public.plans set status = ${status}, agreed_window = null, proposed_window = null,
      plan_date = current_date - 2 where id = ${p.id}`;
    const who = waNumber();
    await e.say(who, `JOIN ${p.code}`, { name: "Amani Demo" });
    expect(e.lastTo(who)?.text).toBe("The Dinner plan has ended, so it can't take new votes.");
    expect(await members(p)).toHaveLength(0);
  });

  it("a plan still open after its time counts nobody in", async () => {
    const p = await plan();
    await e.admin.sql`update public.plans set status = 'voting', agreed_window = null,
      proposed_window = tstzrange(now() - interval '29 hours', now() - interval '26 hours') where id = ${p.id}`;
    const who = waNumber();
    await e.say(who, `JOIN ${p.code}`, { name: "Amani Demo" });
    expect(e.lastTo(who)?.text).toBe("The Dinner plan has ended, so it can't take new votes.");
    expect(await members(p)).toHaveLength(0);
  });

  it("a plan with no time, on a day still to come, counts a person in", async () => {
    const p = await plan();
    await e.admin.sql`update public.plans set agreed_window = null, proposed_window = null where id = ${p.id}`;
    await e.say(waNumber(), `JOIN ${p.code}`, { name: "Amani Demo" });
    expect(await members(p)).toHaveLength(1);
  });

  it("where the organiser lets people in, they wait to be let in", async () => {
    const p = await plan();
    await e.admin.sql`update public.plans set settings = settings || '{"approval_needed": true}'::jsonb where id = ${p.id}`;
    const who = waNumber();
    await e.say(who, `JOIN ${p.code}`, { name: "Amani Demo" });
    expect(await members(p)).toMatchObject([{ joinApproved: false }]);
    expect(e.lastTo(who)?.text).not.toContain("you're in");
  });
});
