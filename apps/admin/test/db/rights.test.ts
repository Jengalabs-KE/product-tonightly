import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { adminActions, canRun, type AdminActionName, type StaffRole } from "../../src/contract/admin.ts";
import { collectionActions } from "../../src/collections/contract.ts";
import { Db, codeOf, expectOk, type Who } from "./harness.ts";

const db = new Db();
beforeAll(() => db.open());
afterAll(() => db.close());
beforeEach(() => db.savepoint());
afterEach(() => db.rollbackTo());

const R = "A reason for the test";
/** A well-formed input for each action that points at nothing (so allowed roles get not_found or invalid). */
function dummy(name: AdminActionName): Record<string, unknown> {
  const id = randomUUID();
  const inputs: Record<AdminActionName, Record<string, unknown>> = {
    "queue.take": { itemId: id },
    "queue.release": { itemId: id },
    "queue.decide": { itemId: id, decision: "publish" },
    "queue.spotCheck": { checkId: id, correct: true },
    "place.edit": { placeId: id, changes: { website: "https://x.example.test" } },
    "placeKind.set": { placeId: id, kind: "everyday" },
    "listing.status": { table: "places", id, status: "hidden", reason: R },
    "merge.create": { kind: "place", keptId: id, mergedId: randomUUID(), reason: R },
    "merge.undo": { mergeId: id, reason: R },
    "event.edit": { eventId: id, changes: { status: "cancelled" } },
    "series.save": { seriesId: id, fields: { title: "x" } },
    "claim.decide": { claimId: id, decision: "verify" },
    "report.decide": { reportId: id, action: "dismiss", reason: R, seen: new Date().toISOString() },
    "report.appeal": { reportId: id, outcome: "upheld", reason: R },
    "report.removeWords": { reportId: id, reason: R },
    "takedown.targets": { requestId: id, targets: [] },
    "takedown.act": { requestId: id, action: "hide" },
    "takedown.replySent": { requestId: id },
    "pause.set": { scope: "venue", target: id, reason: R },
    "pause.lift": { pauseId: id, reason: R },
    "booking.resolve": { bookingId: id, outcome: "decline", expectedVersion: 0, note: R },
    "booking.takeOver": { bookingId: id, expectedVersion: 0 },
    "booking.release": { bookingId: id, expectedVersion: 0 },
    "budget.cap": { day: "2099-01-01", service: "none", capMicroUsd: 1, reason: R },
    "source.update": { sourceId: id, changes: { human_only: true }, reason: R },
    "source.purge": { sourceId: id, reason: R },
    "optout.add": { pattern: `never-${id}.example.test`, scope: "domain", reason: R },
    "switch.set": { scope: "city:nowhere-test", key: "vendor_sources", on: false, reason: R },
    "staff.set": { userId: id, role: "curator", grant: true },
    // ps30 area advisories: an area and an advisory that do not exist.
    "advisory.raise": { areaId: id, firstDay: "2099-01-01", lastDay: "2099-01-02", level: "hide", message: "A made-up closure for the test" },
    "advisory.lift": { advisoryId: id, reason: R },
    // ps29 editorial lane
    "editorial.add": { areaId: id, month: "2099-01-01", placeId: randomUUID(), reason: "A reason for the test pick" },
    "editorial.edit": { pickId: id, reason: "A reason for the test pick" },
    "editorial.remove": { pickId: id, why: R },
    "editorial.publish": { areaId: id, month: "2099-01-01" },
    "editorial.unpublish": { areaId: id, month: "2099-01-01", why: R },
    "handCheck.draw": { cityId: id, size: 100 },
    "handCheck.record": { itemId: id, isOpen: true, rightSpot: true, rightCategory: true, hoursRight: true },
    "own.takedown": { sourceId: id, kind: "place", itemId: id, reason: R },
  };
  return inputs[name];
}

const ROLES: [Who, StaffRole | null][] = [
  ["curator", "curator"],
  ["moderator", "moderator"],
  ["ops", "ops"],
  ["founder", "founder"],
  ["member", null],
  ["suspended", null],
];

describe("the database's role gates match the contract", () => {
  for (const name of Object.keys(adminActions) as AdminActionName[]) {
    it(name, async () => {
      for (const [who, role] of ROLES) {
        const allowed = role !== null && canRun(name, [role]);
        const code = codeOf(await db.act(who, name, dummy(name)));
        // Allowed roles reach the action (and find nothing, or succeed); everyone else is refused first.
        if (allowed) expect(code, `${name} as ${who}`).not.toBe("forbidden");
        else expect(code, `${name} as ${who}`).toBe("forbidden");
        await db.client.query("reset role");
      }
    });
  }

  it("an actor who is not the signed-in user is refused", async () => {
    await db.client.query(`select set_config('request.jwt.claim.sub', $1, true)`, [db.world.users.member]);
    expect(codeOf(await db.act("founder", "pause.set", { scope: "all", reason: R }))).toBe("forbidden");
    await db.client.query(`select set_config('request.jwt.claim.sub', '', true)`);
  });

  it("an unknown person is refused", async () => {
    expect(codeOf(await db.act(randomUUID(), "queue.take", { itemId: randomUUID() }))).toBe("forbidden");
  });
});

describe("rights", () => {
  it("the app roles can call no admin function; the service key can call only the actions", async () => {
    const fns = await db.q<{ name: string; sig: string; app: boolean; service: boolean }>(`
      select p.proname as name, p.oid::regprocedure::text as sig,
             has_function_privilege('authenticated', p.oid, 'EXECUTE') or has_function_privilege('anon', p.oid, 'EXECUTE') as app,
             has_function_privilege('service_role', p.oid, 'EXECUTE') as service
        from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'private' and p.proname like 'admin\\_%'`);
    const actionFns = new Set<string>(Object.values(adminActions).map((a) => a.sql.fn));
    // Trending now (pltrend) has its own two doors, called by the API's /staff/trending routes and by
    // src/server/trending.ts. Like the actions, they take the staff ID and check the role themselves
    // (test/db/trending.test.ts).
    const trendingFns = new Set(["admin_trending_decide", "admin_trending_list"]);
    // Good-for (docs/product/21, row pbp41) adds three doors of the same shape: service key only, the staff ID
    // passed in, the role checked inside (supabase/tests/pbp_good_for_test.sql).
    const goodForFns = new Set(["admin_goodfor_decide", "admin_goodfor_list", "admin_goodfor_sample"]);
    // Takedown of one item (ps2013, gap G7): the same shape, with the roles and the founder rule of takedown.act
    // (supabase/tests/ps2013_takedown_drill_test.sql).
    const itemTakedownFns = new Set(["admin_takedown_item"]);
    // The collections SQL is a separate file; once it is loaded, the service key may also run its six actions.
    const collectionFns = new Set<string>(Object.values(collectionActions).map((a) => a.sql.fn));
    expect(fns.length).toBeGreaterThan(actionFns.size);
    for (const f of fns) {
      expect(f.app, f.sig).toBe(false);
      expect(f.service, f.sig).toBe(actionFns.has(f.name) || trendingFns.has(f.name) || goodForFns.has(f.name) || itemTakedownFns.has(f.name) || collectionFns.has(f.name));
    }
    for (const fn of [...trendingFns, ...goodForFns, ...itemTakedownFns]) expect(fns.some((f) => f.name === fn), fn).toBe(true);
    for (const fn of actionFns) expect(fns.some((f) => f.name === fn), fn).toBe(true);
    // All six or none: a database with only some of the collection actions is a half-loaded file.
    if (fns.some((f) => collectionFns.has(f.name))) {
      for (const fn of collectionFns) expect(fns.some((f) => f.name === fn), fn).toBe(true);
    }
  });

  it("every security-definer function in this migration pins its search path", async () => {
    const loose = await db.q(`select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'private' and p.proname like 'admin\\_%' and p.prosecdef
        and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')`);
    expect(loose).toEqual([]);
  });

  it("the console views are readable by signed-in staff only, never by signed-out visitors", async () => {
    const views = ["admin_queue", "admin_quality_by_area", "admin_spend_daily", "admin_source_stats"];
    for (const v of views) {
      const r = await db.one<{ anon: boolean; auth: boolean }>(
        `select has_table_privilege('anon', $1, 'SELECT') as anon, has_table_privilege('authenticated', $1, 'SELECT') as auth`, [`public.${v}`]);
      expect(r, v).toEqual({ anon: false, auth: true });
      expect(await db.asUser("member", `select 1 from public.${v} limit 1`), `${v} as member`).toEqual([]);
    }
    expect((await db.asUser("ops", `select 1 from public.admin_quality_by_area limit 1`)).length).toBe(1);
    expect(await db.asUser("moderator", `select 1 from public.admin_quality_by_area limit 1`)).toEqual([]);
  });
});

describe("every admin action is logged", () => {
  it("each successful action writes exactly one audit row naming the staff member, and the chain stays whole", async () => {
    const before = (await db.one<{ n: number }>(`select count(*)::int as n from public.audit_log where action like 'admin.%'`)).n;
    let ok = 0;
    const run = async (who: Who, name: AdminActionName, input: Record<string, unknown>) => {
      expectOk(await db.act(who, name, input));
      ok++;
    };
    const { item } = await db.queueItem({ kind: "event", fields: { title: "Logged night", category: "nightlife", starts_at: new Date(Date.now() + 86_400_000).toISOString(), venue_text: "Somewhere" } });
    await run("curator", "queue.take", { itemId: item });
    await run("curator", "queue.decide", { itemId: item, decision: "publish" });
    await run("curator", "place.edit", { placeId: db.world.place, changes: { website: "https://logged.example.test" } });
    await run("curator", "event.edit", { eventId: db.world.event, changes: { status: "sold_out" } });
    const pause = expectOk(await db.act("ops", "pause.set", { scope: "agent", target: "finder", reason: R }));
    ok++;
    await run("ops", "pause.lift", { pauseId: pause.id, reason: R });
    await run("curator", "optout.add", { pattern: `logged-${randomUUID()}.example.test`, scope: "domain", reason: R });
    await run("founder", "staff.set", { userId: db.world.users.member, role: "moderator", grant: true });
    // A refused action writes nothing.
    expect(codeOf(await db.act("member", "queue.take", { itemId: item }))).toBe("forbidden");

    const rows = await db.q<{ actor: string | null; action: string }>(
      `select actor, action from public.audit_log where action like 'admin.%' order by seq desc limit $1`, [ok + 1]);
    const after = (await db.one<{ n: number }>(`select count(*)::int as n from public.audit_log where action like 'admin.%'`)).n;
    expect(after - before).toBe(ok);
    const staffIds = new Set(Object.values(db.world.users));
    for (const r of rows.slice(0, ok)) expect(staffIds.has(r.actor ?? ""), r.action).toBe(true);
    expect((await db.one<{ broken: unknown }>(`select private.verify_chain('audit_log') as broken`)).broken).toBeNull();
  });
});
