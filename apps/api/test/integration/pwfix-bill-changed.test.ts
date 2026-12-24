/**
 * pwfix M1 and M2: "I've paid" is saved only for the bill and the amount the person saw, for guests and members, and
 * "What Plansy keeps about you" says a cancelled bill is cancelled. All people, places and numbers are made up.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { caller, expectApiError, type TestEnv } from "../helpers";
import { KITO, person, places, scenarioEnv, tableDay, type Who } from "../scenarios/driver";

let env: TestEnv;
beforeAll(async () => {
  env = await scenarioEnv();
});
afterAll(async () => env.close());

async function table() {
  const ids = await places(env, [KITO]);
  const org = await person(env, "Wanjiru");
  const { plan } = await org.client.call("createPlan", { body: { occasion: "dinner", ...tableDay(), preset: "simple", options: ids } });
  const b = await person(env, "Brian");
  await b.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
  const gp = { linkCode: plan.linkCode! };
  const j = await caller(env).client.call("joinGuestPlan", { params: gp, body: { firstName: "Guest1" } });
  const guest = caller(env, { headers: { "x-guest-token": j.token } }).client;
  const [g] = await env.admin.sql<{ id: string }[]>`select id from public.plan_guests where plan_id = ${plan.id} and first_name = 'Guest1'`;
  await env.admin.sql`update public.plans set status = 'happened' where id = ${plan.id}`;
  const params = { planId: plan.id };
  /** The payer shares a bill split evenly, each part `each` shillings. */
  const share = async (who: Who, each: number, others: string[]) => (await who.client.call("createSquareUp", {
    params, body: { split: { mode: "even", members: [who.userId, ...others], totalCents: each * 100 * (others.length + 1) }, payToNumber: "+254700000002", shareNumber: true },
  })).squareUp!;
  const startOver = (who: Who) => who.client.call("discardSquareUp", { params });
  const everyone = [b.userId, g!.id];
  const states = async () => (await org.client.call("getSquareUp", { params })).squareUp?.lines.slice(1).map((l) => l.state);
  const guestPaid = (seen?: { squareUpId: string; due: number }, paidIn: "mpesa" | "cash" = "mpesa") =>
    guest.call("guestPaidSquareUp", { params: gp, body: { paidIn, ...(seen ? { seen } : {}) } });
  const memberPaid = (seen?: { squareUpId: string; due: number }, action: "mark_paid" | "paid_cash" = "mark_paid") =>
    b.client.call("squareUpShare", { params: { ...params, userId: b.userId }, body: { action, ...(seen ? { seen } : {}) } });
  return { org, b, guest, gp, guestId: g!.id, planId: plan.id, share, startOver, everyone, states, guestPaid, memberPaid };
}

describe("M1: \"I've paid\" for a bill that has changed", () => {
  it("saves nothing and says what the part is now, for a guest and a member, by M-Pesa and in cash", async () => {
    const t = await table();
    const old = await t.share(t.org, 2751, t.everyone);
    await t.startOver(t.org);
    const now = await t.share(t.org, 5000, t.everyone);
    const seen = { squareUpId: old.id, due: 2751 };
    for (const tap of [() => t.guestPaid(seen), () => t.guestPaid(seen, "cash"), () => t.memberPaid(seen), () => t.memberPaid(seen, "paid_cash")]) {
      const e = await expectApiError(tap(), 409, "conflict");
      expect(e.message).toBe("The bill changed. Your part is now KSh 5,000. Have a look, then answer.");
    }
    expect(await t.states()).toEqual(["owed", "owed"]);
    // The bill they see now is saved.
    const right = { squareUpId: now.id, due: 5000 };
    expect((await t.guestPaid(right)).squareUp!.lines.find((l) => l.you)).toMatchObject({ state: "marked_paid", due: 5000 });
    await t.memberPaid(right);
    expect(await t.states()).toEqual(["marked_paid", "marked_paid"]);
  });

  it("the same amount on another bill, and another amount on the same bill, are refused too", async () => {
    const t = await table();
    const old = await t.share(t.org, 1000, t.everyone);
    await t.startOver(t.org);
    const now = await t.share(t.org, 1000, t.everyone);
    expect((await expectApiError(t.guestPaid({ squareUpId: old.id, due: 1000 }), 409)).message).toContain("Your part is still KSh 1,000.");
    expect((await expectApiError(t.memberPaid({ squareUpId: now.id, due: 900 }), 409)).message).toContain("Your part is now KSh 1,000.");
    expect(await t.states()).toEqual(["owed", "owed"]);
  });

  it("a bill taken back, or a new one without them, says so", async () => {
    const t = await table();
    const old = await t.share(t.org, 1000, t.everyone);
    const seen = { squareUpId: old.id, due: 1000 };
    await t.startOver(t.org);
    for (const tap of [() => t.guestPaid(seen), () => t.memberPaid(seen)]) expect((await expectApiError(tap(), 409)).message).toContain("That bill was taken back, so nothing is saved.");
    await t.share(t.org, 700, [t.b.userId]);
    const e = await expectApiError(t.guestPaid(seen), 409);
    expect(e.message).toContain("That bill was taken back");
    expect(e.message).not.toContain("700"); // not in it, so told nothing about it
  });

  it("a phone build that does not send what it showed still works", async () => {
    const t = await table();
    await t.share(t.org, 1000, t.everyone);
    expect((await t.memberPaid()).squareUp!.lines[1]!.state).toBe("marked_paid");
    expect((await t.guestPaid()).squareUp!.lines.find((l) => l.you)!.state).toBe("marked_paid");
  });
});

describe("M2: cancelled bills in what we keep about a guest", () => {
  const bills = async (t: Awaited<ReturnType<typeof table>>) => (await t.guest.call("getGuestMyData", { params: t.gp })).bills;

  it("only the bill that stands is owed; the ones taken back are marked cancelled", async () => {
    const t = await table();
    for (const each of [2751, 5000]) {
      await t.share(t.org, each, t.everyone);
      await t.startOver(t.org);
    }
    await t.share(t.org, 750, t.everyone);
    expect(await bills(t)).toEqual([
      { amountMinor: 275_100, currency: "KES", state: "owed", cancelled: true },
      { amountMinor: 500_000, currency: "KES", state: "owed", cancelled: true },
      { amountMinor: 75_000, currency: "KES", state: "owed" },
    ]);
  });

  it("a bill whose payer is gone may still be owed, until a new one takes its place", async () => {
    const t = await table();
    await t.share(t.b, 1000, [t.guestId]);
    await env.admin.sql`delete from public.plan_members where plan_id = ${t.planId} and user_id = ${t.b.userId}`;
    expect(await bills(t)).toEqual([{ amountMinor: 100_000, currency: "KES", state: "owed" }]);
    await t.share(t.org, 1200, [t.guestId]);
    expect(await bills(t)).toEqual([{ amountMinor: 100_000, currency: "KES", state: "owed", cancelled: true }, { amountMinor: 120_000, currency: "KES", state: "owed" }]);
  });
});

describe("pwfix7: \"It hasn't arrived\" is kept, so the payer is told why", () => {
  it("says how they had paid, for a member and a guest, until the share changes again", async () => {
    const t = await table();
    await t.share(t.org, 1000, t.everyone);
    const params = { planId: t.planId };
    const refuse = (userId: string) => t.org.client.call("squareUpShare", { params: { ...params, userId }, body: { action: "not_received" } });
    const mine = async () => (await t.b.client.call("getSquareUp", { params })).squareUp!.lines.find((l) => l.userId === t.b.userId)!;
    const theirs = async () => (await t.guest.call("getGuestSquareUp", { params: t.gp })).squareUp!.lines.find((l) => l.you)!;

    await t.memberPaid();
    await t.guestPaid(undefined, "cash");
    await refuse(t.b.userId);
    await refuse(t.guestId);
    expect(await mine()).toMatchObject({ state: "owed", notArrived: "mpesa" });
    expect(await theirs()).toMatchObject({ state: "owed", notArrived: "cash" });
    // A reminder changes nothing about what was said.
    await t.org.client.call("squareUpShare", { params: { ...params, userId: t.b.userId }, body: { action: "remind" } });
    expect((await mine()).notArrived).toBe("mpesa");

    await t.memberPaid();
    await t.guestPaid();
    expect((await mine()).notArrived).toBeUndefined();
    expect((await theirs()).notArrived).toBeUndefined();
  });
});
