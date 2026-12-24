/**
 * The venue gives another time (walk 4, M2): the plan, the guest's page and the night follow the
 * table's time, and the friends are told. Needs the test database. Every name here is made up.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { caller, seedPlaces, signIn, testEnv, tomorrowEvening, type TestEnv } from "../helpers";
import { lockedPlan, ok, record } from "./bookings-self-helpers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => env.close());

const HOUR = 3600_000;
const plus = (iso: string, ms: number) => new Date(Date.parse(iso) + ms).toISOString();
const told = (planId: string) => env.admin.sql<{ userId: string; change: string }[]>`
  select user_id, payload ->> 'change' as change from public.notifications where type = 'plan_changed' and payload ->> 'planId' = ${planId}`;

describe("the venue gives another time", () => {
  async function asked() {
    const c = await lockedPlan(env);
    for (const p of [c.member, c.guest]) await p.client.call("setMyState", { params: { planId: c.planId }, body: { state: "in" } });
    await env.admin.sql`delete from public.notifications where payload ->> 'planId' = ${c.planId}`;
    const base = `/plans/${c.planId}/bookings`;
    const r = await ok(c.org, "POST", `${base}/self`, record(c), 201);
    const window = async () => (await c.member.client.call("getPlan", { params: { planId: c.planId } })).plan.agreedWindow;
    return { c, base, id: r.booking.id as string, window };
  }

  it("\"I decide\": a member can still answer before a late table, after the plan's own end", async () => {
    const { c, base, id } = await asked();
    await ok(c.org, "POST", `${base}/${id}/answer`, { answer: "another_time", slot: new Date(Date.now() + HOUR / 3).toISOString() });
    const ago = (ms: number) => new Date(Date.now() - ms).toISOString();
    // The plan's own time is over; the table is still ahead.
    await env.admin.sql`update public.plans set settings = settings || ${env.admin.sql.json({ i_decide: { rev: 1, show_name: true } })},
        proposed_window = tstzrange(${ago(4 * HOUR)}, ${ago(HOUR)}, '[)'), agreed_window = null where id = ${c.planId}`;
    const r = await c.member.client.call("setMyState", { params: { planId: c.planId }, body: { state: "out", rev: 1 } });
    expect(r.member.state).toBe("out");
  });

  it("a friend's plan shows the table's time, and the friends are told once, not the organiser", async () => {
    const { c, base, id, window } = await asked();
    const later = plus(c.slot, 1.5 * HOUR);
    await ok(c.org, "POST", `${base}/${id}/answer`, { answer: "another_time", slot: later });
    const w = await window();
    expect(w?.start).toBe(later);
    expect(Date.parse(w!.end)).toBeGreaterThanOrEqual(Date.parse(later) + HOUR);
    const rows = await told(c.planId);
    expect(rows.map((r) => r.change)).toEqual(rows.map(() => "time"));
    expect(rows.map((r) => r.userId)).toContain(c.member.userId);
    expect(rows.map((r) => r.userId)).not.toContain(c.org.userId);
    expect(new Set(rows.map((r) => r.userId)).size).toBe(rows.length);
  });

  it("a table that is cancelled gives the plan its own time back", async () => {
    const { c, base, id, window } = await asked();
    const before = await window();
    await ok(c.org, "POST", `${base}/${id}/answer`, { answer: "another_time", slot: plus(c.slot, HOUR) });
    await ok(c.org, "POST", `${base}/${id}/cancel`);
    expect(await window()).toEqual(before);
  });

  it("a yes to the plan's own time changes nothing and tells nobody", async () => {
    const { c, base, id, window } = await asked();
    await ok(c.org, "POST", `${base}/${id}/answer`, { answer: "yes" });
    expect((await window())?.start).toBe(new Date(c.slot).toISOString());
    expect(await told(c.planId)).toEqual([]);
  });

  it("an earlier table opens the night at its own time", async () => {
    const { c, base, id } = await asked();
    await ok(c.org, "POST", `${base}/${id}/answer`, { answer: "another_time", slot: new Date(Date.now() - HOUR).toISOString() });
    const r = await c.member.client.call("nightAskHomeSafe", { params: { planId: c.planId } });
    expect(r.outcome).toBe("sent");
  });

  it("a table recorded at another time by phone is told too, and the end moves when it must", async () => {
    const c = await lockedPlan(env);
    await c.member.client.call("setMyState", { params: { planId: c.planId }, body: { state: "in" } });
    const { plan } = await c.org.client.call("getPlan", { params: { planId: c.planId } });
    // Fifteen minutes before the plan's end.
    const slot = plus(plan.proposedWindow!.end, -HOUR / 4);
    await ok(c.org, "POST", `/plans/${c.planId}/bookings/self`, record(c, { saidYes: true, slot }), 201);
    const w = (await c.member.client.call("getPlan", { params: { planId: c.planId } })).plan.agreedWindow!;
    expect(w.start).toBe(slot);
    expect(Date.parse(w.end) - Date.parse(w.start)).toBeGreaterThanOrEqual(HOUR);
    expect((await told(c.planId)).map((r) => r.userId)).toContain(c.member.userId);
  });

  it("the guest's page shows the table's time", async () => {
    const org = await signIn(env);
    const [placeId] = await seedPlaces(env, 1);
    const t = tomorrowEvening();
    const { plan } = await org.client.call("createPlan", { body: { occasion: "dinner", ...t, preset: "simple", options: [placeId!] } });
    const link = { linkCode: plan.linkCode! };
    const joined = await caller(env).client.call("joinGuestPlan", { params: link, body: { firstName: "Baraka" } });
    const guest = caller(env, { headers: { "x-guest-token": joined.token } });
    await env.admin.sql`update public.plans set status = 'locked' where id = ${plan.id}`;
    const slot = plus(t.proposedWindow.start, 1.5 * HOUR);
    await ok(org, "POST", `/plans/${plan.id}/bookings/self`, { route: "call", placeId, slot, partySize: 2, saidYes: true }, 201);
    expect((await guest.client.call("getGuestPlan", { params: link })).window?.start).toBe(slot);
    // The picture under the link in a chat reads the preview.
    expect((await caller(env).client.call("planPreview", { params: link })).proposedWindow?.start).toBe(slot);
  });

});
