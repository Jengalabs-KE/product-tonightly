/** A saved Tilly answer is checked again before it is sent (screen claim U11). Every name is made up. */
import { afterAll, beforeAll, expect, it } from "vitest";
import { seedEvent, seedPlaces, testEnv, type TestEnv } from "../../../../test/helpers";
import type { FinderAnswer, FinderOption } from "../agents";
import { stillShowable } from "../stream";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => env.close());

it("drops an event that is cancelled, sold out or has started, and says again how long ago the rest were checked", async () => {
  const [placeId] = await seedPlaces(env, 1);
  const events = await Promise.all([1, 2, 3, 4].map(() => seedEvent(env, placeId!)));
  await env.admin.sql`update public.events set status = 'cancelled' where id = ${events[1]!}`;
  await env.admin.sql`update public.events set status = 'sold_out' where id = ${events[2]!}`;
  await env.admin.sql`update public.events set starts_at = now() - interval '1 hour' where id = ${events[3]!}`;
  const checkedAt = new Date(Date.now() - 5 * 3_600_000).toISOString();
  const options = events.map((refId) => ({ refId, origin: "database", kind: "event", title: "Made-up", sources: [], freshness: { checkedAt, label: "checked 2h ago" } })) as unknown as FinderOption[];
  const a = await stillShowable(env.deps, { kind: "options", options } as unknown as FinderAnswer);
  expect(a.kind === "options" && a.options.map((o) => [o.refId, o.freshness.label])).toEqual([[events[0]!, "checked 5h ago"]]);
});
