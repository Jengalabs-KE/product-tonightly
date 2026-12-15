/**
 * pb2b (plan 19 row B2): the Plansy plan page in Me and "Tell me when it opens".
 *
 * Nobody can pay: there is no payment route, no tier column and no payment state (row B3). Every
 * account is on Free, and the figures come from the one settings file (packages/contracts tiers.ts).
 * Today's asks are read from the same counter that refuses an ask over the limit (B28), so the page
 * never shows a number the server does not keep. If the count cannot be read, it says null and the
 * app shows no number.
 */
import { asksPerDayFor, nextResetAt, remindLimitFor, type MyPlan, type TierId } from "@tonightly/contracts";
import type { Deps } from "../../deps";
import { handler } from "../../lib/http";
import { askRuntime } from "../ask/runtime";

async function asksUsed(deps: Deps, userId: string): Promise<number | null> {
  try {
    const rt = await askRuntime(deps);
    return await rt.tilly.finder.quota.used(userId, "asks");
  } catch {
    return null;
  }
}

async function myPlan(deps: Deps, userId: string): Promise<MyPlan> {
  const tier: TierId = "free";
  const [used, rows] = await Promise.all([
    asksUsed(deps, userId),
    deps.db.service(userId, (tx) => tx<{ askedAt: Date }[]>`select asked_at from public.plus_open_requests where user_id = ${userId}`),
  ]);
  const perDay = asksPerDayFor(tier);
  return {
    tier,
    asksUsedToday: used === null ? null : Math.min(used, perDay),
    asksPerDay: perDay,
    remindPerPlan: remindLimitFor(tier),
    resetsAt: nextResetAt(new Date()).toISOString(),
    notifyWhenOpenAt: rows[0] ? rows[0].askedAt.toISOString() : null,
  };
}

export const tierHandlers = {
  getMyPlan: handler("getMyPlan", async ({ deps, user }) => myPlan(deps, user.userId)),

  // Saves the date once (a second tap keeps the first date). Sends nothing: telling them later needs
  // the marketing consent (brief pb2b question 10).
  notifyWhenPlusOpens: handler("notifyWhenPlusOpens", async ({ deps, user }) => {
    await deps.db.service(user.userId, (tx) => tx`
      insert into public.plus_open_requests (user_id) values (${user.userId}) on conflict (user_id) do nothing`);
    return myPlan(deps, user.userId);
  }),
};
