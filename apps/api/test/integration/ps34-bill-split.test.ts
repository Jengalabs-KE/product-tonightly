/**
 * ps34 T40: the bill split. Equal or pick-your-items from a typed bill, service charge and VAT shared in proportion,
 * guests by the plan link, a who-has-paid list with the collector's M-Pesa number, and "Paid in cash". Plansy never
 * holds money. All people, places and numbers are made up.
 */
import type { SquareUpSplit } from "@tonightly/contracts";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { caller, expectApiError, type TestEnv } from "../helpers";
import { KITO, person, places, scenarioEnv, tableDay, type Who } from "../scenarios/driver";

let env: TestEnv;
beforeAll(async () => {
  env = await scenarioEnv();
});
afterAll(async () => env.close());

const NUMBER = "+254700000002"; // made up

type GuestClient = ReturnType<typeof caller>["client"];

/** An organiser who paid the bill, two members and one guest who came by the link, on a decided plan. */
async function table(): Promise<{ org: Who; b: Who; c: Who; guest: GuestClient; guestId: string; planId: string; linkCode: string }> {
  const ids = await places(env, [KITO]);
  const org = await person(env, "Wanjiru");
  const { plan } = await org.client.call("createPlan", { body: { occasion: "dinner", ...tableDay(), preset: "simple", options: ids } });
  const b = await person(env, "Brian");
  const c = await person(env, "Akinyi");
  for (const m of [b, c]) await m.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
  const j = await caller(env).client.call("joinGuestPlan", { params: { linkCode: plan.linkCode! }, body: { firstName: "Guest1" } });
  const guest = caller(env, { headers: { "x-guest-token": j.token } }).client;
  const [g] = await env.admin.sql<{ id: string }[]>`select id from public.plan_guests where plan_id = ${plan.id} and first_name = 'Guest1'`;
  await env.admin.sql`update public.plans set status = 'happened' where id = ${plan.id}`;
  return { org, b, c, guest, guestId: g!.id, planId: plan.id, linkCode: plan.linkCode! };
}

const body = (split: SquareUpSplit) => ({ split, payToNumber: NUMBER, shareNumber: true as const, venueName: "Made-up Grill" });

describe("T40 shares add up to the bill", () => {
  it("pick your items: service charge and VAT in proportion, a guest included, to the shilling", async () => {
    const t = await table();
    const members = [t.org.userId, t.b.userId, t.c.userId, t.guestId];
    // Items: 1,250 + 830 + 2,415 + 660 + a shared 1,800 platter. Service 10% and VAT 16% on top (typed as lines).
    const items = [
      { id: "a", unitPriceCents: 125_000, quantity: 1, sharedBy: [t.org.userId] },
      { id: "b", unitPriceCents: 83_000, quantity: 1, sharedBy: [t.b.userId] },
      { id: "c", unitPriceCents: 80_500, quantity: 3, sharedBy: [t.c.userId] },
      { id: "g", unitPriceCents: 66_000, quantity: 1, sharedBy: [t.guestId] },
      { id: "p", unitPriceCents: 180_000, quantity: 1, sharedBy: [] },
    ];
    const itemsCents = 125_000 + 83_000 + 241_500 + 66_000 + 180_000;
    const service = Math.round(itemsCents * 0.1);
    const vat = Math.round(itemsCents * 0.16);
    const extras = [{ label: "Service charge", amountCents: service }, { label: "VAT", amountCents: vat }];
    const { squareUp } = await t.org.client.call("createSquareUp", {
      params: { planId: t.planId }, body: body({ mode: "by_item", members, items, extras }),
    });
    const su = squareUp!;
    const sum = su.lines.reduce((n, l) => n + l.share, 0);
    expect(sum).toBe(su.totalShillings);
    // The typed bill in whole shillings (rounded up by the split maths, never down).
    expect(su.billShillings - (itemsCents + service + vat) / 100).toBeGreaterThanOrEqual(0);
    expect(su.billShillings - (itemsCents + service + vat) / 100).toBeLessThan(1);
    expect(su.lines.map((l) => l.userId)).toEqual(members);
    // Each person's part is what they had, plus the same 26% on top, within a shilling of rounding.
    const had = [125_000, 83_000, 241_500, 66_000].map((x) => (x + 180_000 / 4) / 100);
    su.lines.forEach((l, i) => expect(Math.abs(l.share - had[i]! * 1.26)).toBeLessThanOrEqual(1));
    expect(su.lines[3]).toMatchObject({ guest: true, name: "Guest1", state: "owed", paidIn: null });
    expect(su.lines[0]).toMatchObject({ guest: false, name: null, state: "confirmed" });
  });

  it("an equal split of an odd total still adds up to the shilling", async () => {
    const t = await table();
    const members = [t.org.userId, t.b.userId, t.c.userId, t.guestId];
    const { squareUp } = await t.org.client.call("createSquareUp", {
      params: { planId: t.planId }, body: body({ mode: "even", members, totalCents: 1_000_100 }),
    });
    const shares = squareUp!.lines.map((l) => l.share);
    expect(shares.reduce((a, b) => a + b, 0)).toBe(10_001);
    expect(Math.max(...shares) - Math.min(...shares)).toBeLessThanOrEqual(1);
  });

  it("a guest with no part in the split sees neither the bill nor the number", async () => {
    const t = await table();
    await t.org.client.call("createSquareUp", { params: { planId: t.planId }, body: body({ mode: "even", members: [t.org.userId, t.b.userId], totalCents: 200_000 }) });
    expect(await t.guest.call("getGuestSquareUp", { params: { linkCode: t.linkCode } })).toEqual({ squareUp: null });
  });

  it("someone outside the plan, or a guest of another plan, cannot be in the split", async () => {
    const t = await table();
    const u = await table();
    await expectApiError(t.org.client.call("createSquareUp", {
      params: { planId: t.planId }, body: body({ mode: "even", members: [t.org.userId, u.guestId], totalCents: 200_000 }),
    }), 400);
  });
});

describe("T40 who has paid", () => {
  it("only the payer marks their own share; the collector confirms; cash either way; a guest pays back by the link", async () => {
    const t = await table();
    const members = [t.org.userId, t.b.userId, t.c.userId, t.guestId];
    await t.org.client.call("createSquareUp", { params: { planId: t.planId }, body: body({ mode: "even", members, totalCents: 400_000 }) });
    const share = (who: Who, userId: string, action: string) =>
      who.client.call("squareUpShare", { params: { planId: t.planId, userId }, body: { action: action as never } });

    // A member cannot mark someone else paid, in M-Pesa or in cash, nor a guest.
    await expectApiError(share(t.b, t.c.userId, "mark_paid"), 403);
    await expectApiError(share(t.b, t.c.userId, "paid_cash"), 403);
    await expectApiError(share(t.b, t.guestId, "mark_paid"), 403);
    await expectApiError(share(t.b, t.c.userId, "confirm"), 403);

    // Brian sends M-Pesa to the collector's number; the collector confirms.
    expect((await share(t.b, t.b.userId, "mark_paid")).squareUp!.lines[1]).toMatchObject({ state: "marked_paid", paidIn: "mpesa" });
    await share(t.org, t.b.userId, "confirm");
    // Akinyi says she paid in cash: marked, waiting for the collector.
    expect((await share(t.c, t.c.userId, "paid_cash")).squareUp!.lines[2]).toMatchObject({ state: "marked_paid", paidIn: "cash" });

    // The guest sees the list and the number to send to, and nothing without the token.
    const seen = (await t.guest.call("getGuestSquareUp", { params: { linkCode: t.linkCode } })).squareUp!;
    expect(seen.payTo).toEqual({ kind: "mpesa", number: NUMBER });
    expect(seen.lines.map((l) => l.state)).toEqual(["confirmed", "confirmed", "marked_paid", "owed"]);
    await expectApiError(caller(env).client.call("getGuestSquareUp", { params: { linkCode: t.linkCode } }), 401);
    // A guest has no app to remind.
    await expectApiError(share(t.org, t.guestId, "remind"), 409);
    // The guest pays back by M-Pesa from the link.
    const g = (await t.guest.call("guestPaidSquareUp", { params: { linkCode: t.linkCode }, body: { paidIn: "mpesa" } })).squareUp!;
    expect(g.lines[3]).toMatchObject({ you: true, guest: true, state: "marked_paid", paidIn: "mpesa" });
    // A guest is told no member ids, and not who the collector is by id.
    for (const out of [seen, g]) {
      expect(out).not.toHaveProperty("collectorId");
      for (const id of [t.org.userId, t.b.userId, t.c.userId]) expect(JSON.stringify(out)).not.toContain(id);
    }
    await expectApiError(t.guest.call("guestPaidSquareUp", { params: { linkCode: t.linkCode }, body: { paidIn: "mpesa" } }), 409);

    // The collector takes cash from Akinyi and confirms the guest: settled, and the number is no longer shown.
    expect((await share(t.org, t.c.userId, "paid_cash")).squareUp!.lines[2]).toMatchObject({ state: "confirmed", paidIn: "cash" });
    const done = (await share(t.org, t.guestId, "confirm")).squareUp!;
    expect(done.status).toBe("settled");
    expect(done.payTo).toBeNull();
    // Plansy holds no money: nothing about this Square up reached a payments table.
    const [p] = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.payment_intents where plan_id = ${t.planId}`;
    expect(p!.n).toBe(0);
  });

  it("the collector can take cash for someone who never marked it", async () => {
    const t = await table();
    await t.org.client.call("createSquareUp", {
      params: { planId: t.planId }, body: body({ mode: "even", members: [t.org.userId, t.guestId], totalCents: 100_000 }),
    });
    const r = await t.org.client.call("squareUpShare", { params: { planId: t.planId, userId: t.guestId }, body: { action: "paid_cash" } });
    expect(r.squareUp!.lines[1]).toMatchObject({ state: "confirmed", paidIn: "cash" });
    expect(r.squareUp!.status).toBe("settled");
  });
});

describe("T40 a guest's part outlives the guest", () => {
  it("removing a guest and resetting the link after a split keeps the total and does not settle", async () => {
    const t = await table();
    // Decided, not over yet: a second guest can still join by the link.
    await env.admin.sql`update public.plans set status = 'locked' where id = ${t.planId}`;
    const j = await caller(env).client.call("joinGuestPlan", { params: { linkCode: t.linkCode }, body: { firstName: "Guest2" } });
    const second = caller(env, { headers: { "x-guest-token": j.token } }).client;
    const [g2] = await env.admin.sql<{ id: string }[]>`select id from public.plan_guests where plan_id = ${t.planId} and first_name = 'Guest2'`;
    const members = [t.org.userId, t.b.userId, t.guestId, g2!.id];
    await t.org.client.call("createSquareUp", { params: { planId: t.planId }, body: body({ mode: "even", members, totalCents: 400_000 }) });
    const share = (userId: string, action: string) =>
      t.org.client.call("squareUpShare", { params: { planId: t.planId, userId }, body: { action: action as never } });
    await share(t.b.userId, "paid_cash");

    await t.org.client.call("removeGuest", { params: { planId: t.planId, guestId: t.guestId } });
    await expectApiError(t.guest.call("getGuestSquareUp", { params: { linkCode: t.linkCode } }), 401);
    const { linkCode } = await t.org.client.call("resetPlanLink", { params: { planId: t.planId }, query: { confirm: "true" } });
    const [left] = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.plan_guests where plan_id = ${t.planId}`;
    expect(left!.n).toBe(0);
    await expectApiError(second.call("getGuestSquareUp", { params: { linkCode } }), 401);

    const su = (await t.org.client.call("getSquareUp", { params: { planId: t.planId } })).squareUp!;
    expect(su.status).toBe("open");
    expect(su.lines).toHaveLength(4);
    expect(su.lines.reduce((n, l) => n + l.share, 0)).toBe(su.totalShillings);
    const orphans = su.lines.filter((l) => l.guest);
    expect(orphans.map((l) => l.name).sort()).toEqual(["Guest1", "Guest2"]);
    expect(orphans.map((l) => l.state)).toEqual(["owed", "owed"]);
    // Money already paid back means the collector cannot drop the bill.
    await expectApiError(t.org.client.call("discardSquareUp", { params: { planId: t.planId } }), 409);

    // The collector can still confirm one and let the other off; only then is it settled.
    const idOf = (name: string) => orphans.find((l) => l.name === name)!.userId;
    expect((await share(idOf("Guest1"), "confirm")).squareUp!.status).toBe("open");
    const done = (await share(idOf("Guest2"), "waive")).squareUp!;
    expect(done.status).toBe("settled");
    expect(done.lines.reduce((n, l) => n + l.share, 0)).toBe(done.totalShillings);

    // The copied name goes when the Plan does; the amounts stay for the Square up's own retention.
    await env.admin.sql`delete from public.plans where id = ${t.planId}`;
    const rows = await env.admin.sql<{ firstName: string | null }[]>`
      select s.first_name from public.square_up_guest_shares s join public.square_ups u on u.id = s.square_up_id where u.id = ${done.id}`;
    expect(rows.map((r) => r.firstName)).toEqual([null, null]);
  });
});

describe("pf37a the person who paid is gone", () => {
  const read = (t: Awaited<ReturnType<typeof table>>) => t.guest.call("getGuestSquareUp", { params: { linkCode: t.linkCode } });

  it("a guest with a part still reads the bill, without a number or any id, and cannot mark it", async () => {
    for (const how of ["leaves", "deletes"] as const) {
      const t = await table();
      await t.b.client.call("createSquareUp", { params: { planId: t.planId }, body: body({ mode: "even", members: [t.b.userId, t.c.userId, t.guestId], totalCents: 300_000 }) });
      if (how === "leaves") await env.admin.sql`delete from public.plan_members where plan_id = ${t.planId} and user_id = ${t.b.userId}`;
      else await env.admin.sql`select private.delete_account(${t.b.userId})`;
      const su = (await read(t)).squareUp!;
      expect(su).toMatchObject({ payerGone: true, status: "open", payTo: null, totalShillings: 3000 });
      expect(su.lines.find((l) => l.you)).toMatchObject({ name: "Guest1", due: 1000, state: "owed" });
      for (const x of [t.b.userId, t.c.userId, NUMBER]) expect(JSON.stringify(su)).not.toContain(x);
      await expectApiError(t.guest.call("guestPaidSquareUp", { params: { linkCode: t.linkCode }, body: { paidIn: "cash" } }), 404);
      // Once someone starts a new one, the guest sees that.
      await t.c.client.call("createSquareUp", { params: { planId: t.planId }, body: body({ mode: "even", members: [t.c.userId, t.guestId], totalCents: 200_000 }) });
      const next = (await read(t)).squareUp!;
      expect(next.payTo).toEqual({ kind: "mpesa", number: NUMBER });
      expect(next).not.toHaveProperty("payerGone");
    }
  });

  it("the organiser who paid deletes their account: member and guest both read that there is no organiser (pxsplit2)", async () => {
    const t = await table();
    const plan = async () => (await t.b.client.call("getPlan", { params: { planId: t.planId } })).plan;
    const card = () => t.guest.call("getGuestPlan", { params: { linkCode: t.linkCode } });
    expect((await card()).organiser).toBe("Wanjiru");
    await t.org.client.call("createSquareUp", { params: { planId: t.planId }, body: body({ mode: "even", members: [t.org.userId, t.b.userId, t.guestId], totalCents: 300_000 }) });
    await env.admin.sql`select private.delete_account(${t.org.userId})`;
    expect((await plan()).members.map((m) => m.role)).toEqual(["member", "member"]);
    expect((await card()).organiser).toBeNull();
    expect((await read(t)).squareUp).toMatchObject({ payerGone: true, payTo: null, hasOrganiser: false });
  });

  it("an \"I decide\" organiser who keeps their name off the link is still said to be there, and never named (pxsplit2)", async () => {
    const org = await person(env, "Kipenzi");
    const [placeId] = await places(env, [KITO]);
    const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Nairobi" }).format(new Date(Date.now() + 3 * 86_400_000));
    const { plan } = await org.client.call("createIDecide", { body: { placeId: placeId!, when: { day, time: "19:00" }, showName: false } });
    const link = { linkCode: plan.linkCode! };
    const payer = await person(env, "Brian");
    await payer.client.call("joinPlan", { body: link });
    await (await person(env, "Akinyi")).client.call("joinPlan", { body: link }); // someone to keep the plan once the other two are gone
    const j = await caller(env).client.call("joinGuestPlan", { params: link, body: { firstName: "Guest1", state: "in" } });
    const guest = caller(env, { headers: { "x-guest-token": j.token } }).client;
    const [g] = await env.admin.sql<{ id: string }[]>`select id from public.plan_guests where plan_id = ${plan.id}`;
    await env.admin.sql`update public.plans set status = 'happened' where id = ${plan.id}`;
    const seen = async () => (await guest.call("getGuestSquareUp", { params: link })).squareUp!;

    await payer.client.call("createSquareUp", { params: { planId: plan.id }, body: body({ mode: "even", members: [payer.userId, org.userId, g!.id], totalCents: 300_000 }) });
    expect(await seen()).not.toHaveProperty("hasOrganiser"); // said only when the page needs it
    await env.admin.sql`select private.delete_account(${payer.userId})`;
    expect(await seen()).toMatchObject({ payerGone: true, hasOrganiser: true });
    expect((await guest.call("getGuestPlan", { params: link })).organiser).toBeNull();
    const all = JSON.stringify([await seen(), await guest.call("getGuestPlan", { params: link })]);
    for (const hidden of ["Kipenzi", org.userId]) expect(all).not.toContain(hidden);

    // An organiser with no first name yet is there too.
    await env.admin.sql`update public.users set first_name = null where id = ${org.userId}`;
    expect((await seen()).hasOrganiser).toBe(true);
    await env.admin.sql`select private.delete_account(${org.userId})`;
    expect((await seen()).hasOrganiser).toBe(false);
  });

  it("a guest with no part in it, and one the payer dropped by hand, show nothing", async () => {
    const t = await table();
    await t.b.client.call("createSquareUp", { params: { planId: t.planId }, body: body({ mode: "even", members: [t.b.userId, t.guestId], totalCents: 200_000 }) });
    await t.b.client.call("discardSquareUp", { params: { planId: t.planId } });
    expect(await read(t)).toEqual({ squareUp: null });
    await t.b.client.call("createSquareUp", { params: { planId: t.planId }, body: body({ mode: "even", members: [t.b.userId, t.c.userId], totalCents: 200_000 }) });
    await env.admin.sql`delete from public.plan_members where plan_id = ${t.planId} and user_id = ${t.b.userId}`;
    expect(await read(t)).toEqual({ squareUp: null });
  });
});
