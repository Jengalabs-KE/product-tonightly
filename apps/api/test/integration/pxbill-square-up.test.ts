/**
 * pxbill: Square up at the same moment as a leave or an account deletion, and the clean-up of old Square ups.
 * All people, places and numbers are made up.
 */
import { readFileSync } from "node:fs";
import type { SquareUpSplit } from "@tonightly/contracts";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Tx } from "../../src/lib/db";
import { expectApiError, type TestEnv } from "../helpers";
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
