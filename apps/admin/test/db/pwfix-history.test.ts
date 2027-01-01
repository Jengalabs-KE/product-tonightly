// pwfix-history: a place's history says who hid or removed it and why (walk finding M3), and a moved start
// never leaves an event ending before it begins (M4). Made-up people and listings only.
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { Db, codeOf, expectOk, type Who } from "./harness.ts";

const db = new Db();
beforeAll(() => db.open());
afterAll(() => db.close());
beforeEach(() => db.savepoint());
afterEach(() => db.rollbackTo());

const trail = (who: Who, place: string) =>
  db.asUser<{ actor: string | null; what: string; reason: string | null; via: string }>(
    who, `select actor, what, reason, via from public.admin_place_trail where place_id = $1 order by seq`, [place]);
const status = (table: "status" | "takedown", reason: string) => ({ via: table, reason });

describe("a place's history (M3)", () => {
  it("names who hid, showed and removed it, and why, to a curator", async () => {
    const set = (who: Who, to: string, reason: string) => db.act(who, "listing.status", { table: "places", id: db.world.place, status: to, reason }).then(expectOk);
    await set("curator", "hidden", "Closed for works");
    await set("curator2", "live", "Open again");
    await set("curator", "removed", "Not a real venue");
    const { curator, curator2 } = db.world.users;
    expect(await trail("curator", db.world.place)).toEqual([
      { actor: curator, what: "hidden", ...status("status", "Closed for works") },
      { actor: curator2, what: "live", ...status("status", "Open again") },
      { actor: curator, what: "removed", ...status("status", "Not a real venue") },
    ]);
  });

  it("includes a report decision and its appeal, and a takedown", async () => {
    const r = await db.one<{ id: string }>(`insert into public.reports (reporter_id, target_table, target_id, reason) values ($1, 'places', $2, 'wrong_hours') returning id`,
      [db.world.users.member, db.world.place]);
    expectOk(await db.act("moderator", "report.decide", { reportId: r.id, seen: await db.seen(r.id), action: "hide", reason: "Hours are wrong" }));
    await db.q(`update public.reports set appeal_state = 'requested' where id = $1`, [r.id]);
    expectOk(await db.act("moderator2", "report.appeal", { reportId: r.id, outcome: "overturned", reason: "Hours were right" }));
    const t = (await db.one<{ id: string }>(`insert into public.takedown_requests (channel, scope, legal_notice, due_at) values ('email', 'item', false, now()) returning id`)).id;
    expectOk(await db.act("curator", "takedown.targets", { requestId: t, targets: [{ table: "places", id: db.world.place }] }));
    expectOk(await db.act("curator", "takedown.act", { requestId: t, action: "hide", reason: "Owner asked" }));
    expectOk(await db.act("curator", "takedown.act", { requestId: t, action: "remove", reason: "Request upheld" }));
    expect((await trail("curator", db.world.place)).map((x) => [x.what, x.via, x.reason])).toEqual([
      ["hidden", "report", "Hours are wrong"],
      ["live", "appeal", "Hours were right"],
      ["hidden", "takedown", "Owner asked"],
      ["removed", "takedown", "Request upheld"],
    ]);
  });

  it("includes a merge into another place and its split", async () => {
    const m = expectOk(await db.act("curator", "merge.create", { kind: "place", keptId: db.world.place, mergedId: db.world.place2, reason: "Same venue" }));
    expectOk(await db.act("curator", "merge.undo", { mergeId: m.merge_id, reason: "Two venues after all" }));
    expect((await trail("curator", db.world.place2)).map((x) => [x.what, x.via, x.reason])).toEqual([
      ["hidden", "merge", "Same venue"],
      ["live", "split", "Two venues after all"],
    ]);
    expect(await trail("curator", db.world.place)).toEqual([]);
  });

  it("is for the Places desk only", async () => {
    expectOk(await db.act("curator", "listing.status", { table: "places", id: db.world.place, status: "hidden", reason: "Checking" }));
    for (const who of ["member", "moderator", "suspended"] as const) expect(await trail(who, db.world.place)).toEqual([]);
    for (const who of ["ops", "founder"] as const) expect(await trail(who, db.world.place)).toHaveLength(1);
  });
});

describe("a correction on an event's page (pxread1)", () => {
  it("leaves the time when the facts were read as it is, whatever is corrected, and is still in the log", async () => {
    const read = "2026-12-03T08:00:00.000Z";
    for (const checked of [read, null]) {
      await db.q(`update public.events set last_checked = $2, last_seen = $3, price_from_minor = 7700 where id = $1`, [db.world.event, checked, read]);
      for (const changes of [{ title: "A clearer title" }, { price_from_minor: 5000 }, { starts_at: "2027-01-23T17:00:00Z", status: "sold_out" }]) {
        expectOk(await db.act("curator", "event.edit", { eventId: db.world.event, changes }));
        const e = await db.one<{ last_checked: Date | null; last_seen: Date }>(`select last_checked, last_seen from public.events where id = $1`, [db.world.event]);
        expect([e.last_checked?.toISOString() ?? null, e.last_seen.toISOString()]).toEqual([checked, read]);
      }
    }
    const e = await db.one<{ title: string; price: string; status: string }>(`select title, price_from_minor as price, status from public.events where id = $1`, [db.world.event]);
    expect(e).toEqual({ title: "A clearer title", price: "5000", status: "sold_out" });
    expect(await db.audit("admin.event.edit", db.world.event)).toHaveLength(6);
  });
});

describe("moving an event (M4)", () => {
  const times = () => db.one<{ starts_at: Date; ends_at: Date | null }>(`select starts_at, ends_at from public.events where id = $1`, [db.world.event]);
  const set = (from: string | null, to: string | null) => db.q(`update public.events set starts_at = $2, ends_at = $3 where id = $1`, [db.world.event, from, to]);
  const edit = (changes: Record<string, unknown>) => db.act("curator", "event.edit", { eventId: db.world.event, changes });
  const iso = async () => {
    const t = await times();
    return [t.starts_at.toISOString(), t.ends_at?.toISOString() ?? null];
  };

  beforeEach(() => set("2026-12-17T16:00:00Z", "2026-12-17T20:30:00Z"));

  it("moves the end by the same amount when only the start is changed, later or earlier", async () => {
    expectOk(await edit({ starts_at: "2027-01-23T17:00:00Z" }));
    expect(await iso()).toEqual(["2027-01-23T17:00:00.000Z", "2027-01-23T21:30:00.000Z"]);
    expectOk(await edit({ starts_at: "2027-01-22T17:00:00Z" }));
    expect(await iso()).toEqual(["2027-01-22T17:00:00.000Z", "2027-01-22T21:30:00.000Z"]);
    const log = await db.audit("admin.event.edit", db.world.event);
    expect(log[0]!.detail).toMatchObject({ changes: { ends_at: expect.any(String) } });
  });

  it("keeps an end the curator gives, and leaves an empty end empty", async () => {
    expectOk(await edit({ starts_at: "2027-01-23T17:00:00Z", ends_at: "2027-01-24T02:00:00Z" }));
    expect(await iso()).toEqual(["2027-01-23T17:00:00.000Z", "2027-01-24T02:00:00.000Z"]);
    expectOk(await edit({ ends_at: null }));
    expectOk(await edit({ starts_at: "2027-02-01T17:00:00Z" }));
    expect(await iso()).toEqual(["2027-02-01T17:00:00.000Z", null]);
  });

  it("refuses an end before the start and changes nothing", async () => {
    for (const changes of [{ ends_at: "2026-12-17T15:00:00Z" }, { starts_at: "2027-01-23T17:00:00Z", ends_at: "2027-01-23T16:00:00Z" }]) {
      expect(await edit(changes)).toMatchObject({ ok: false, error: { code: "invalid", message: expect.stringContaining("end is before the start") } });
    }
    expect(await iso()).toEqual(["2026-12-17T16:00:00.000Z", "2026-12-17T20:30:00.000Z"]);
  });

  it("still lets other fields be corrected on an event already saved the wrong way round, and takes a new end", async () => {
    await set("2027-01-23T17:00:00Z", "2026-12-17T20:30:00Z");
    expectOk(await edit({ title: "A clearer title" }));
    expect(codeOf(await edit({ starts_at: "2027-01-24T17:00:00Z" }))).toBe("invalid");
    expectOk(await edit({ ends_at: "2027-01-23T22:00:00Z" }));
    expect(await iso()).toEqual(["2027-01-23T17:00:00.000Z", "2027-01-23T22:00:00.000Z"]);
  });
});
