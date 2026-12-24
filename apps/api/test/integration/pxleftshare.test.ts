/**
 * pxleftshare: someone who owes part of a bill deletes their account. Asked for in the app and carried out by the
 * worker's own nightly job, as in real life. Their part stays, with nothing that says whose it was.
 * All people, places and numbers are made up.
 */
import type { SquareUpSplit } from "@tonightly/contracts";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { jobHandlers } from "../../src/worker/handlers";
import { Worker } from "../../src/worker/worker";
import { caller, expectApiError, type TestEnv } from "../helpers";
import { KITO, person, places, scenarioEnv, tableDay, type Who } from "../scenarios/driver";

let env: TestEnv;
beforeAll(async () => {
  env = await scenarioEnv();
});
afterAll(async () => env.close());

const NUMBER = "+254700000002"; // made up
const NO_ONE = "00000000-0000-0000-0000-000000000000";

/** Wanjiru paid; four members and, last, a guest by the link. */
async function table() {
  const ids = await places(env, [KITO]);
  const org = await person(env, "Wanjiru");
  const { plan } = await org.client.call("createPlan", { body: { occasion: "dinner", ...tableDay(), preset: "simple", options: ids } });
  const others: Who[] = [];
  for (const name of ["Brian", "Akinyi", "Otieno"]) {
    const m = await person(env, name);
    await m.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
    others.push(m);
  }
  const j = await caller(env).client.call("joinGuestPlan", { params: { linkCode: plan.linkCode! }, body: { firstName: "Guest1" } });
  const guest = caller(env, { headers: { "x-guest-token": j.token } }).client;
  const [g] = await env.admin.sql<{ id: string }[]>`select id from public.plan_guests where plan_id = ${plan.id}`;
  await env.admin.sql`update public.plans set status = 'happened' where id = ${plan.id}`;
  const [b, c, d] = others as [Who, Who, Who];
  return { org, b, c, d, guest, guestToken: j.token, guestId: g!.id, planId: plan.id, linkCode: plan.linkCode! };
}
type Table = Awaited<ReturnType<typeof table>>;

const start = async (t: Table, by: Who, members: string[], totalCents = 900_000) =>
  (await by.client.call("createSquareUp", {
    params: { planId: t.planId }, body: { split: { mode: "even", members, totalCents } as SquareUpSplit, payToNumber: NUMBER, shareNumber: true, venueName: "Made-up Grill" },
  })).squareUp!;
const read = async (t: Table, who: Who) => (await who.client.call("getSquareUp", { params: { planId: t.planId } })).squareUp!;
const act = (t: Table, who: Who, userId: string, action: string) =>
  who.client.call("squareUpShare", { params: { planId: t.planId, userId }, body: { action: action as never } });
const sum = (lines: { due: number }[]) => lines.reduce((n, l) => n + l.due, 0);

/** They ask in the app, the days to change their mind pass, and the nightly job runs on its schedule. */
async function deletesAccount(...people: Who[]) {
  for (const p of people) {
    expect((await p.raw("POST", "/me/account-deletion", { confirm: "DELETE", keepTakes: false })).status).toBe(202);
    await env.admin.sql`update public.users set deleted_at = now() - interval '1 minute' where id = ${p.userId}`;
  }
  await env.admin.sql`update public.job_schedules set next_run_at = now() - interval '1 minute' where name = 'retention_sweep'`;
  const ran = await new Worker(env.deps, { "system.retention_sweep": jobHandlers["system.retention_sweep"]! }).tick();
  expect(ran.jobs.map((j) => j.kind)).toContain("system.retention_sweep");
  for (const p of people) expect(await env.admin.sql`select 1 from public.users where id = ${p.userId}`).toHaveLength(0);
}

describe("someone who owes part of a bill deletes their account", () => {
  it("KSh 9,000 by five stays by five: their KSh 1,800 is there, owed, and says nothing about who it was", async () => {
    const t = await table();
    const su = await start(t, t.org, [t.org.userId, t.b.userId, t.c.userId, t.d.userId, t.guestId]);
    await t.org.client.call("postMessage", { params: { planId: t.planId }, body: { body:
      "Square up for Made-up Grill: KSh 9,000 in all. Brian KSh 1,800, Akinyi KSh 1,800, Otieno KSh 1,800, Guest1 KSh 1,800. Please send it to Wanjiru on M-Pesa: +254 700 000 002. Then tap \"I've paid\" in Plansy." } });
    await act(t, t.org, t.b.userId, "remind");
    await deletesAccount(t.b);

    const seen = await read(t, t.org);
    expect(seen).toMatchObject({ id: su.id, status: "open", totalShillings: 9000, collectorId: t.org.userId, payTo: { number: NUMBER } });
    expect(seen.lines).toHaveLength(5);
    expect(seen.lines.map((l) => l.due)).toEqual([1800, 1800, 1800, 1800, 1800]);
    const left = seen.lines.filter((l) => l.left);
    expect(left).toHaveLength(1);
    expect(left[0]).toMatchObject({ due: 1800, state: "owed", guest: false, name: null, remindersSent: 1 });
    // The guest sees the same, still without any id.
    const guest = (await t.guest.call("getGuestSquareUp", { params: { linkCode: t.linkCode } })).squareUp!;
    expect(guest.lines).toHaveLength(5);
    expect(guest.lines.filter((l) => l.left)).toEqual([{ you: false, guest: false, left: true, name: null, share: 1800, due: 1800, state: "owed", paidIn: null }]);

    // Nothing of them is kept: not in the bill, its parts, the saved split or the chat.
    const kept = JSON.stringify(await env.admin.sql`
      select to_jsonb(s) as bill, (select jsonb_agg(to_jsonb(h)) from public.square_up_shares h where h.square_up_id = s.id) as members,
             (select jsonb_agg(to_jsonb(g)) from public.square_up_guest_shares g where g.square_up_id = s.id) as others,
             (select jsonb_agg(m.body) from public.plan_messages m where m.plan_id = s.plan_id) as chat
        from public.square_ups s where s.id = ${su.id}`);
    expect(kept).not.toContain(t.b.userId);
    expect(kept).not.toContain("Brian");
    expect(kept).toContain("in all. Someone who left KSh 1,800, Akinyi KSh 1,800, Otieno KSh 1,800, Guest1 KSh 1,800. Please");

    // Nobody to remind; only the payer can close it; then the rest pay and the bill is settled in full.
    const id = left[0]!.userId;
    await expectApiError(act(t, t.org, id, "remind"), 409);
    await expectApiError(act(t, t.c, id, "mark_paid"), 403);
    await expectApiError(act(t, t.c, id, "waive"), 403);
    for (const x of [t.c.userId, t.d.userId, t.guestId]) expect((await act(t, t.org, x, "confirm")).squareUp!.status).toBe("open");
    const done = (await act(t, t.org, id, "waive")).squareUp!;
    expect(done.status).toBe("settled");
    expect(sum(done.lines)).toBe(9000);
  });

  it("two go in one night, one of them with a part paid: each part stays as it was, and the last one owed keeps the bill open", async () => {
    const t = await table();
    await start(t, t.org, [t.org.userId, t.b.userId, t.c.userId], 600_000);
    await act(t, t.b, t.b.userId, "paid_cash");
    await deletesAccount(t.b, t.c);
    const seen = await read(t, t.org);
    expect(seen.status).toBe("open");
    expect(sum(seen.lines)).toBe(6000);
    const left = seen.lines.filter((l) => l.left);
    expect(left.map((l) => [l.state, l.paidIn]).sort()).toEqual([["marked_paid", "cash"], ["owed", null]]);
    // Each has its own id: one is confirmed, the other is not touched.
    const cash = left.find((l) => l.paidIn === "cash")!;
    const after = (await act(t, t.org, cash.userId, "confirm")).squareUp!;
    expect(after.lines.filter((l) => l.left).map((l) => l.state).sort()).toEqual(["confirmed", "owed"]);
    expect(after.status).toBe("open");
  });

  it("a settled bill stays settled and whole, and a payer who goes keeps their line too", async () => {
    const t = await table();
    await start(t, t.org, [t.org.userId, t.b.userId, t.c.userId], 600_000);
    await act(t, t.org, t.b.userId, "confirm");
    await act(t, t.org, t.c.userId, "confirm");
    await deletesAccount(t.b);
    expect(await read(t, t.c)).toMatchObject({ status: "settled", collectorId: t.org.userId });
    await deletesAccount(t.org);
    const seen = await read(t, t.c);
    expect(seen).toMatchObject({ status: "settled", collectorId: null });
    expect(sum(seen.lines)).toBe(6000);
    expect(seen.lines.filter((l) => l.left)).toHaveLength(2);
    expect(seen.lines.filter((l) => l.userId === NO_ONE)).toHaveLength(1);
  });

  it("the payer goes, then one who owed: the bill nobody can pay on any more still adds up", async () => {
    const t = await table();
    await start(t, t.b, [t.b.userId, t.c.userId, t.d.userId], 600_000);
    await deletesAccount(t.b);
    await deletesAccount(t.c);
    const seen = await read(t, t.d);
    expect(seen).toMatchObject({ payerGone: true, collectorId: null, payTo: null });
    expect(sum(seen.lines)).toBe(6000);
    expect(seen.lines.find((l) => l.userId === NO_ONE)).toMatchObject({ left: true, state: "confirmed" });
  });

  const post = (t: Table, entries: string) => t.org.client.call("postMessage", { params: { planId: t.planId }, body: { body:
    `Square up for Made-up Grill: KSh 6,000 in all. ${entries}. Please send it to Wanjiru on M-Pesa: +254 700 000 002. Then tap "I've paid" in Plansy.` } });
  const chat = async (t: Table) => (await env.admin.sql<{ body: string }[]>`select body from public.plan_messages where plan_id = ${t.planId}`).map((m) => m.body).join("\n");
  /** The plan is decided and still on, so somebody with a guest place can say it is theirs. */
  const stillOn = (t: Table) => env.admin.sql`
    update public.plans set status = 'locked', decided_pitch_id = (select id from public.pitches where plan_id = ${t.planId} limit 1) where id = ${t.planId}`;
  const claims = async (t: Table, who: Who) => {
    const res = await who.raw("POST", "/plans/join", { linkCode: t.linkCode, guestPlace: "mine" }, { "x-guest-tokens": t.guestToken });
    expect(((await res.json()) as { guestPlace?: object }).guestPlace).toBeDefined();
  };

  it("they were in the split by the link, then made an account under another name: the name they had as a guest goes too", async () => {
    const t = await table();
    await stillOn(t);
    const su = await start(t, t.org, [t.org.userId, t.b.userId, t.guestId], 600_000);
    await post(t, "Brian KSh 2,000, Guest1 KSh 2,000");
    const brenda = await person(env, "Brenda");
    await claims(t, brenda);
    expect((await read(t, t.org)).lines.map((l) => l.userId)).toContain(brenda.userId);
    // Their old name is not something the others are shown.
    expect(JSON.stringify(await read(t, t.org))).not.toContain("Guest1");
    await deletesAccount(brenda);
    expect(await chat(t)).toContain("in all. Brian KSh 2,000, Someone who left KSh 2,000. Please");
    const kept = JSON.stringify(await env.admin.sql`
      select (select jsonb_agg(to_jsonb(h)) from public.square_up_shares h where h.square_up_id = s.id) as members,
             (select jsonb_agg(to_jsonb(g)) from public.square_up_guest_shares g where g.square_up_id = s.id) as others, s.draft
        from public.square_ups s where s.id = ${su.id}`);
    for (const gone of ["Guest1", "Brenda", brenda.userId, t.guestId]) expect(kept).not.toContain(gone);
    expect(sum((await read(t, t.org)).lines)).toBe(6000);
  });

  it("they were in the split twice, as a guest and as a member: both parts stay, and both names go", async () => {
    const t = await table();
    await stillOn(t);
    await start(t, t.org, [t.org.userId, t.b.userId, t.guestId], 600_000);
    await post(t, "Brian KSh 2,000, Guest1 KSh 2,000");
    await claims(t, t.b);
    await deletesAccount(t.b);
    expect(await chat(t)).toContain("in all. Someone who left KSh 2,000, Someone who left KSh 2,000. Please");
    const seen = await read(t, t.org);
    expect(sum(seen.lines)).toBe(6000);
    expect(seen.lines.filter((l) => l.left).map((l) => l.name)).toEqual([null, null]);
  });

  it("they changed their name, before and after the message was posted: whichever name it has goes", async () => {
    const t = await table();
    await start(t, t.org, [t.org.userId, t.b.userId, t.c.userId], 600_000);
    const rename = (firstName: string) => t.b.client.call("updateMe", { body: { firstName } });
    await rename("Bryan");
    await post(t, "Bryan KSh 2,000, Akinyi KSh 2,000");
    await rename("Bee");
    await deletesAccount(t.b);
    expect(await chat(t)).toContain("in all. Someone who left KSh 2,000, Akinyi KSh 2,000. Please");
  });

  it("a reminder sent at the same moment never stops the deletion", async () => {
    // The reminder takes the bill's row and the person's account. Held apart by hand, so the order is certain:
    // the deletion has the account and has not reached the bill when the reminder arrives.
    const t = await table();
    await start(t, t.org, [t.org.userId, t.b.userId, t.c.userId], 600_000);
    let reminder: Promise<unknown> | undefined;
    await env.admin.sql.begin(async (tx) => {
      await tx`select 1 from public.users where id = ${t.b.userId} for update`;
      reminder = act(t, t.org, t.b.userId, "remind").then(() => "sent", (e: { status?: number }) => e.status);
      for (let i = 0, waiting = 0; i < 100 && !waiting; i++) {
        await new Promise((r) => setTimeout(r, 50));
        waiting = (await env.admin.sql`select 1 from pg_stat_activity where datname = current_database() and wait_event_type = 'Lock'`).length;
      }
      await tx`select private.delete_account(${t.b.userId}::uuid)`;
    });
    expect(await reminder).toBe(404);
    expect(sum((await read(t, t.org)).lines)).toBe(6000);
  });
});

describe("someone who owes part of a bill leaves the plan", () => {
  const reminders = (userId: string) =>
    env.admin.sql`select 1 from public.notifications where user_id = ${userId} and type = 'squareup_reminder'`;

  it("keeps their first name, and is not sent a reminder they cannot open", async () => {
    const t = await table();
    await start(t, t.org, [t.org.userId, t.b.userId, t.c.userId, t.guestId]);
    await env.admin.sql`update public.plans set status = 'locked' where id = ${t.planId}`;
    await t.b.client.call("removeMember", { params: { planId: t.planId, userId: t.b.userId } });
    await expectApiError(read(t, t.b), 404);

    for (const who of [t.org, t.c]) {
      const line = (await read(t, who)).lines.find((l) => l.userId === t.b.userId)!;
      expect(line).toMatchObject({ name: "Brian", due: 2250, state: "owed", guest: false });
    }
    // The guest by the link never saw members' names, and still doesn't.
    const guest = (await t.guest.call("getGuestSquareUp", { params: { linkCode: t.linkCode } })).squareUp!;
    expect(guest.lines.filter((l) => !l.guest).map((l) => l.name)).toEqual([null, null, null]);

    // The payer's own WhatsApp reminder still counts; nothing is queued for a page that is shut to them.
    const after = (await act(t, t.org, t.b.userId, "remind")).squareUp!;
    expect(after.lines.find((l) => l.userId === t.b.userId)).toMatchObject({ remindersSent: 1, name: "Brian" });
    expect(await reminders(t.b.userId)).toHaveLength(0);
    // Someone still in the plan is reminded in the app as before.
    await act(t, t.org, t.c.userId, "remind");
    expect(await reminders(t.c.userId)).toHaveLength(1);

    // Once they ask for their account to be deleted, the others no longer see the name.
    await env.admin.sql`update public.users set deleted_at = now() + interval '7 days' where id = ${t.b.userId}`;
    expect((await read(t, t.org)).lines.find((l) => l.userId === t.b.userId)).toMatchObject({ name: null, due: 2250 });
  });
});
