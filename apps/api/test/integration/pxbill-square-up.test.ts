/**
 * pxbill: Square up at the same moment as a leave or an account deletion, and the clean-up of old Square ups.
 * All people, places and numbers are made up.
 */
import { readFileSync } from "node:fs";
import type { SquareUpSplit } from "@tonightly/contracts";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { connect, type Tx } from "../../src/lib/db";
import { expectApiError, TEST_DB_URL, type TestEnv } from "../helpers";
import { KITO, person, places, scenarioEnv, tableDay } from "../scenarios/driver";

let env: TestEnv;
beforeAll(async () => {
  env = await scenarioEnv();
});
afterAll(async () => env.close());

const NUMBER = "+254700000002"; // made up
const NOBODY = "00000000-0000-0000-0000-000000000000";

async function table() {
  const ids = await places(env, [KITO]);
  const org = await person(env, "Wanjiru");
  const { plan } = await org.client.call("createPlan", { body: { occasion: "dinner", ...tableDay(), preset: "simple", options: ids } });
  const b = await person(env, "Brian");
  const c = await person(env, "Akinyi");
  for (const m of [b, c]) await m.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
  await env.admin.sql`update public.plans set status = 'happened' where id = ${plan.id}`;
  return { org, b, c, planId: plan.id };
}
const body = (members: string[]) => ({ split: { mode: "even", members, totalCents: 300_000 } as SquareUpSplit, payToNumber: NUMBER, shareNumber: true as const });

/** Waits until something waits for a lock that this transaction holds. */
async function someoneWaits(tx: Tx): Promise<void> {
  const [me] = await tx<{ pid: number }[]>`select pg_backend_pid() as pid`;
  for (let i = 0; i < 200; i++) {
    const [w] = await env.admin.sql<{ n: number }[]>`
      select count(*)::int as n from pg_stat_activity where datname = current_database() and ${me!.pid} = any (pg_blocking_pids(pid))`;
    if (w!.n > 0) return;
    await new Promise((r) => setTimeout(r, 20));
  }
  throw new Error("nothing waited");
}

describe("starting a Square up while someone in it goes", () => {
  it.each(["leaves the plan", "deletes their account"])("a member %s at the same moment: neither fails on a lock", async (how) => {
    const t = await table();
    const leaves = how === "leaves the plan";
    let start: Promise<unknown> | undefined;
    // The other side has its first lock (the plan, or the account); the Square up starts; then it goes on.
    const other = env.admin.sql.begin(async (tx) => {
      if (leaves) await tx`select 1 from public.plans where id = ${t.planId} for update`;
      else await tx`select 1 from public.users where id = ${t.b.userId} for update`;
      start = t.org.client.call("createSquareUp", { params: { planId: t.planId }, body: body([t.org.userId, t.b.userId, t.c.userId]) }).then(() => null, (e: unknown) => e);
      await someoneWaits(tx);
      if (leaves) await tx`delete from public.plan_members where plan_id = ${t.planId} and user_id = ${t.b.userId}`;
      else await tx`select private.delete_account(${t.b.userId})`;
    }).then(() => "done", (e: { code?: string }) => e.code);
    expect(await other).toBe("done");
    expect(await start).toMatchObject({ status: 400, message: "Someone in the split isn't in this Plan." });
    // Nothing is half done, and the others can start one.
    const again = await t.org.client.call("createSquareUp", { params: { planId: t.planId }, body: body([t.org.userId, t.c.userId]) });
    expect(again.squareUp).toMatchObject({ status: "open", collectorId: t.org.userId });
  });

  it("the person starting it deletes their account at the same moment, alone in the plan: the deletion goes through", async () => {
    const t = await table();
    await env.admin.sql`delete from public.plan_members where plan_id = ${t.planId} and user_id <> ${t.org.userId}`;
    let start: Promise<unknown> | undefined;
    const other = env.admin.sql.begin(async (tx) => {
      await tx`select 1 from public.users where id = ${t.org.userId} for update`;
      start = t.org.client.call("createSquareUp", { params: { planId: t.planId }, body: body([t.org.userId]) }).then(() => null, (e: unknown) => e);
      await someoneWaits(tx);
      await tx`select private.delete_account(${t.org.userId})`; // deletes the empty plan too
    }).then(() => "done", (e: { code?: string }) => e.code);
    expect(await other).toBe("done");
    expect(await start).toMatchObject({ status: 400 });
    await expectApiError(t.b.client.call("getSquareUp", { params: { planId: t.planId } }), 404);
  });
});

/** pxsplit2: the nightly run deletes every due account in one transaction and keeps each lock to the end. */
describe("the nightly deletion at the same moment", () => {
  const due = (id: string, daysAgo: number) => env.admin.sql`update public.users set deleted_at = now() - make_interval(days => ${daysAgo}) where id = ${id}`;
  const still = async (ids: string[]) => (await env.admin.sql`select 1 from public.users where id = any (${ids}::uuid[])`).length;
  const kept = (p: Promise<unknown>) => p.then((v) => v, (e: unknown) => e);
  const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

  it("two people of one split are due and someone starts that bill: neither fails on a lock", async () => {
    const t = await table();
    // Due in the opposite order to their IDs: the run used to lock them by date, the start locks them by ID.
    const [low, high] = [t.b.userId, t.c.userId].sort() as [string, string];
    await due(high, 2);
    await due(low, 1);
    let night: Promise<unknown> | undefined;
    let start: Promise<unknown> | undefined;
    // This holds the plan's members, so the run stops part way: after its first account, or before any.
    await env.admin.sql.begin(async (tx) => {
      await tx`select 1 from public.plan_members where plan_id = ${t.planId} for update`;
      night = kept(env.admin.sql.begin(async (n) => (await n<{ n: number }[]>`select private.delete_due_accounts() as n`)[0]!.n));
      await someoneWaits(tx);
      start = kept(t.org.client.call("createSquareUp", { params: { planId: t.planId }, body: body([t.org.userId, t.b.userId, t.c.userId]) }));
      await pause(300);
    });
    expect(await start).toMatchObject({ status: 400, message: "Someone in the split isn't in this Plan." });
    expect(await night).toBe(2);
    expect(await still([t.b.userId, t.c.userId])).toBe(0);
  });

  it("a reminder to someone whose account is being deleted: neither fails on a lock", async () => {
    const t = await table();
    const params = { planId: t.planId };
    await t.org.client.call("createSquareUp", { params, body: body([t.org.userId, t.b.userId, t.c.userId]) });
    await due(t.b.userId, 1);
    const remind = (userId: string) => t.org.client.call("squareUpShare", { params: { ...params, userId }, body: { action: "remind" } });
    let gone: Promise<unknown> | undefined;
    const night = env.admin.sql.begin(async (tx) => {
      await tx`select 1 from public.users where id = ${t.b.userId} for update`; // the run's first lock
      gone = kept(remind(t.b.userId));
      await someoneWaits(tx);
      return (await tx<{ n: number }[]>`select private.delete_due_accounts() as n`)[0]!.n;
    }).then((n) => n, (e: { code?: string }) => e.code);
    expect(await night).toBe(1);
    expect(await gone).toMatchObject({ status: 404, message: "They're not in this Square up." });
    // The others can still be reminded, once each time, and the bill is as it was: the deleted person's part stays, unnamed (pxleftshare).
    const left = (await remind(t.c.userId)).squareUp!;
    expect(left.lines.map((l) => [l.userId, l.share, l.remindersSent])).toEqual([[t.org.userId, 1000, 0], [t.c.userId, 1000, 1], [expect.any(String), 1000, 0]]);
    expect(left.lines[2]).toMatchObject({ left: true, name: null });
    expect(left.lines[2]!.userId).not.toBe(t.b.userId);
  });

  it("the run, reminders and new bills all at once, many times: every account goes and nothing answers Busy", async () => {
    for (let round = 0; round < 12; round++) {
      const t = await table();
      const params = { planId: t.planId };
      await t.org.client.call("createSquareUp", { params, body: body([t.org.userId, t.b.userId, t.c.userId]) });
      const next = await table();
      await due(t.b.userId, 1 + (round % 2));
      await due(t.c.userId, 2 - (round % 2));
      await due(next.b.userId, 3);
      await due(next.c.userId, 1);
      const remind = (userId: string) => kept(t.org.client.call("squareUpShare", { params: { ...params, userId }, body: { action: "remind" } }));
      const [night, ...rest] = await Promise.all([
        pause(round % 4).then(() => env.admin.sql<{ n: number }[]>`select private.delete_due_accounts() as n`),
        remind(t.b.userId),
        pause(round % 3).then(() => remind(t.c.userId)),
        pause(round % 5).then(() => kept(next.org.client.call("createSquareUp", { params: { planId: next.planId }, body: body([next.org.userId, next.b.userId, next.c.userId]) }))),
      ]);
      expect(night[0]!.n).toBe(4);
      expect(await still([t.b.userId, t.c.userId, next.b.userId, next.c.userId])).toBe(0);
      for (const r of rest) expect((r as { status?: number }).status, JSON.stringify(r)).not.toBe(503);
    }
  }, 120_000);

  /** Holds one account, waits until the run waits for it, then asks for another one that the run already has. */
  const crossing = (db: ReturnType<typeof connect>, holds: string, wants: string, takesBack = false) => {
    let ready!: () => void;
    const held = new Promise<void>((r) => { ready = r; });
    const done = db.sql.begin(async (tx) => {
      await tx`select 1 from public.users where id = ${holds} for update`;
      ready();
      await someoneWaits(tx);
      await pause(200); // the run has waited longer, so the run is the one that finds the deadlock and gives way
      await tx`select 1 from public.users where id = ${wants} for update`;
      if (!takesBack) return;
      await tx`update public.users set deleted_at = null where id = ${holds}`;
      await pause(200); // the run has read who is due by now, and waits
    }).then(() => "done", (e: { code?: string }) => e.code);
    return { held, done };
  };
  const logged = async (ids: string[]) =>
    (await env.admin.sql`select 1 from public.audit_log where action = 'account_deletion_failed' and target_id = any (${ids})`).length;

  it.each([
    ["once: the run tries again and everyone due goes", 1, false],
    ["three times: the run goes on one account at a time and everyone due goes", 3, false],
    ["three times, and the last one takes their request back: they stay, the rest go", 3, true],
  ])("another writer takes the same accounts in the other order, %s", async (_how, times, takesBack) => {
    const [t, u] = [await table(), await table()];
    const ids = [t.b.userId, t.c.userId, u.b.userId, u.c.userId].sort();
    for (const id of ids) await due(id, 1);
    // Each writer meets the run one account further on, so each of the run's tries can end in a deadlock.
    const others = connect(TEST_DB_URL, { max: 3 }); // their own connections: the shared ones are for the run and the watching
    const writers = ids.slice(1, 1 + times).map((id) => crossing(others, id, ids[0]!, takesBack && id === ids[3]));
    await Promise.all(writers.map((w) => w.held));
    const [night] = await env.admin.sql<{ n: number }[]>`select private.delete_due_accounts() as n`;
    expect(await Promise.all(writers.map((w) => w.done))).toEqual(writers.map(() => "done"));
    await others.close();
    expect(night!.n).toBe(takesBack ? 3 : 4);
    expect(await still(ids)).toBe(takesBack ? 1 : 0);
    if (takesBack) expect(await still([ids[3]!])).toBe(1);
    expect(await logged(ids)).toBe(0);
  }, 30_000);

  it("someone who takes the request back while the run waits for their account keeps it", async () => {
    const t = await table();
    await due(t.b.userId, 1);
    let night: Promise<unknown> | undefined;
    await env.admin.sql.begin(async (tx) => {
      await tx`update public.users set deleted_at = null where id = ${t.b.userId}`;
      night = kept(env.admin.sql<{ n: number }[]>`select private.delete_due_accounts() as n`.then((r) => r[0]!.n));
      await someoneWaits(tx);
    });
    expect(typeof (await night)).toBe("number"); // the run finished
    expect(await still([t.b.userId])).toBe(1);
  });
});

describe("the migration tidies Square ups from before", () => {
  const file = new URL("../../../../supabase/migrations/20261223130000_pxbill_01_old_square_ups.sql", import.meta.url);

  it("settles the open ones on which nobody owes, and takes a gone payer's ID out of the saved split", async () => {
    const [done, guestOwes, waiting, gone] = await Promise.all([table(), table(), table(), table()]);
    const made = async (t: Awaited<ReturnType<typeof table>>, by = t.org) =>
      (await by.client.call("createSquareUp", { params: { planId: t.planId }, body: body([by.userId, t.c.userId]) })).squareUp!.id;
    const [d, g, w, x] = [await made(done), await made(guestOwes), await made(waiting), await made(gone, gone.b)];
    const sql = env.admin.sql;
    // As an old deletion left them: the last share that was owed is gone, the bill still open.
    await sql`delete from public.square_up_shares where square_up_id in (${d}, ${g}) and state = 'owed'`;
    await sql`insert into public.square_up_guest_shares (square_up_id, first_name, amount_minor, state) values (${g}, 'Testguest', 50000, 'owed')`;
    await sql`update public.square_up_shares set state = 'marked_paid' where square_up_id = ${w} and state = 'owed'`;
    // As the earlier clean-up left them: closed, the ID still in the split.
    await sql`update public.square_ups set status = 'cancelled', payer_gone = true, pay_to_number = null where id = ${x}`;

    await sql.unsafe(readFileSync(file, "utf8"));

    const row = async (id: string) =>
      (await sql<{ status: string; number: string | null; payerGone: boolean; members: string[] }[]>`
        select status, pay_to_number as number, payer_gone, draft -> 'members' as members from public.square_ups where id = ${id}`)[0]!;
    expect(await row(d)).toMatchObject({ status: "settled", number: null, payerGone: false });
    expect(await row(g)).toMatchObject({ status: "open", number: NUMBER });
    expect(await row(w)).toMatchObject({ status: "open", number: NUMBER });
    expect(await row(x)).toMatchObject({ status: "cancelled", payerGone: true, members: [NOBODY, gone.c.userId] });
    // An open one keeps its payer in the split.
    expect((await row(w)).members).toEqual([waiting.org.userId, waiting.c.userId]);
  });
});
