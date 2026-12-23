/**
 * Trending now in the console, on the database (pltrend review round 1, finding 2). The /trending page
 * reads the queue through private.admin_trending_list and publishes through
 * private.admin_trending_decide, as the service role, with the staff member's ID (src/server/trending.ts, trending.list and trending.decide;
 * the API calls the same functions). GET /trending reads ranking.trending_feed.
 *
 * Needs the Trending migration in the test database. Everything runs in one rolled-back transaction.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { errorCodeFromSqlState } from "../../src/contract/admin.ts";
import { Db, type Who } from "./harness.ts";

const db = new Db();
beforeAll(() => db.open());
afterAll(() => db.close());
beforeEach(() => db.savepoint());
afterEach(() => db.rollbackTo());

type Out = { ok: true; result: unknown } | { ok: false; code: string; message: string };

/** One console call, the way src/server/api/local.ts makes it: service role, actor first. */
async function call(who: Who, text: string, values: unknown[]): Promise<Out> {
  await db.client.query("savepoint trending_call");
  try {
    await db.client.query("set local role service_role");
    const { rows } = await db.client.query(text, [db.world.users[who], ...values]);
    await db.client.query("reset role");
    await db.client.query("release savepoint trending_call");
    return { ok: true, result: rows[0]?.result ?? null };
  } catch (err) {
    await db.client.query("rollback to savepoint trending_call");
    await db.client.query("reset role");
    const e = err as { code?: string; message?: string };
    return { ok: false, code: errorCodeFromSqlState(e.code), message: e.message ?? "" };
  }
}

const list = (who: Who, status = "waiting") => call(who, "select private.admin_trending_list($1::uuid, $2, $3::uuid) as result", [status, db.world.nairobi]);
const decide = (who: Who, entry: string, decision: string, reason: string | null = null) =>
  call(who, "select private.admin_trending_decide($1::uuid, $2::uuid, $3, $4) as result", [entry, decision, reason]);

/** What GET /trending reads for the city: the published places still on the list. */
async function feed(): Promise<string[]> {
  return (await db.q<{ id: string }>("select id from ranking.trending_feed($1::uuid, 'place', 20)", [db.world.nairobi])).map((r) => r.id);
}

/** The hourly job's last step, with one trending place: it lands in the queue, waiting. */
async function queueOne(): Promise<string> {
  const reasons = [{ signal: "link_out", count: 5 }, { signal: "save", count: 5 }];
  await db.q("select ranking.store_trending(date_trunc('hour', now()), $1::jsonb, $2::jsonb)", [
    JSON.stringify([{ kind: "place", id: db.world.place, cityId: db.world.nairobi, rank: 1, score: 9.5, reasons, total: 10, last24h: 10, isNew: false }]),
    JSON.stringify([{ kind: "place", id: db.world.place, why: "entered", reasonText: "New on the list at #1 · 5 ticket or menu taps, 5 saves" }]),
  ]);
  return (await db.one<{ id: string }>("select id from ranking.trending_entries where item_id = $1 and status = 'waiting'", [db.world.place])).id;
}

describe("the Trending queue in the console", () => {
  it.each(["curator", "ops", "founder"] as Who[])("a %s sees the waiting item with its reasons", async (who) => {
    const entry = await queueOne();
    const r = await list(who);
    expect(r.ok).toBe(true);
    const rows = (r as { result: Record<string, unknown>[] }).result;
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      id: entry, kind: "place", item_id: db.world.place, rank: 1, why: "entered", status: "waiting", on_list: true,
      reason_text: "New on the list at #1 · 5 ticket or menu taps, 5 saves",
      reasons: [{ signal: "link_out", count: 5 }, { signal: "save", count: 5 }],
    });
    expect(typeof rows[0]!.title).toBe("string");
  });

  it.each(["moderator", "member", "suspended"] as Who[])("a %s cannot read the queue or publish", async (who) => {
    const entry = await queueOne();
    expect(await list(who)).toMatchObject({ ok: false, code: "forbidden" });
    expect(await decide(who, entry, "publish")).toMatchObject({ ok: false, code: "forbidden" });
    expect(await feed()).toEqual([]);
  });

  it.each(["curator", "ops", "founder"] as Who[])("Publish by a %s shows the item in the app's Trending list, once, with an audit row", async (who) => {
    const entry = await queueOne();
    // Waiting is not published.
    expect(await feed()).toEqual([]);
    expect(await decide(who, entry, "publish")).toEqual({ ok: true, result: { id: entry, status: "published" } });
    expect(await feed()).toEqual([db.world.place]);
    expect(((await list(who)) as { result: unknown[] }).result).toEqual([]);
    expect(((await list(who, "published")) as { result: { id: string }[] }).result.map((x) => x.id)).toEqual([entry]);
    const log = await db.q<{ actor: string; action: string }>(
      "select actor, action from public.audit_log where target_id = $1 and action like '%trending.publish'", [entry]);
    expect(log).toHaveLength(1);
    expect(log[0]!.actor).toBe(db.world.users[who]);
    // A second tap is refused, and nothing changes.
    expect(await decide(who, entry, "publish")).toMatchObject({ ok: false, code: "conflict" });
    expect(await feed()).toEqual([db.world.place]);
  });

  it("Reject and Take down need a reason; a taken-down item leaves the app's list", async () => {
    const entry = await queueOne();
    expect((await decide("curator", entry, "reject")).ok).toBe(false);
    expect(await decide("curator", entry, "publish")).toMatchObject({ ok: true });
    expect((await decide("curator", entry, "withdraw")).ok).toBe(false);
    expect(await feed()).toEqual([db.world.place]);
    expect(await decide("ops", entry, "withdraw", "The venue asked us to")).toEqual({ ok: true, result: { id: entry, status: "withdrawn" } });
    expect(await feed()).toEqual([]);
  });

  it("a cold start: a run with no activity leaves the queue and the app's list empty", async () => {
    await db.q("select ranking.store_trending(date_trunc('hour', now()), '[]'::jsonb, '[]'::jsonb)");
    expect(((await list("curator")) as { result: unknown[] }).result).toEqual([]);
    expect(await feed()).toEqual([]);
  });
});
