import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { nairobiDay } from "../../src/advisory/rules.ts";
import { Db, codeOf, expectOk } from "./harness.ts";

/**
 * Area advisories (ps30) through the console's actions, exactly as the API runs them: who may raise
 * and lift, the checks, the audit rows, and that a plan, pitch or booking is never touched.
 * Needs the local stack: `pnpm --filter @tonightly/admin test:db -- advisory`.
 */
const db = new Db();
const MIGRATIONS = join(import.meta.dirname, "../../../../supabase/migrations");

beforeAll(async () => {
  await db.open();
  // This part's migration, inside the test's transaction (idempotent; rolled back at the end).
  const file = readdirSync(MIGRATIONS).find((f) => f.endsWith("_ps30_advisory.sql"))!;
  await db.q(readFileSync(join(MIGRATIONS, file), "utf8"));
});
afterAll(() => db.close());
beforeEach(() => db.savepoint());
afterEach(() => db.rollbackTo());

const plus = (n: number) => {
  const d = new Date(`${nairobiDay()}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const MSG = "Made-up march in the area for this test";

async function area(): Promise<string> {
  if (db.world.areaId) return db.world.areaId;
  return (await db.one<{ id: string }>(`select id from public.areas order by slug limit 1`)).id;
}

describe("area advisories", () => {
  it("only ops and the founder raise, each raise writes an audit row", async () => {
    const input = { areaId: await area(), firstDay: plus(0), lastDay: plus(1), level: "hide", message: MSG };
    expect(codeOf(await db.act("curator", "advisory.raise", input))).toBe("forbidden");
    expect(codeOf(await db.act("moderator", "advisory.raise", input))).toBe("forbidden");
    expect(codeOf(await db.act("member", "advisory.raise", input))).toBe("forbidden");
    const r = expectOk(await db.act("ops", "advisory.raise", input));
    const log = await db.audit("admin.advisory.raise", r.id as string);
    expect(log).toHaveLength(1);
    expect(log[0]!.actor).toBe(db.world.users.ops);
    expect(log[0]!.detail).toMatchObject({ level: "hide", message: MSG, staff_role: "ops" });
    expectOk(await db.act("founder", "advisory.raise", { ...input, level: "warn" }));
  });

  it("refuses a last day before the first, more than 14 days, past days and a short message", async () => {
    const base = { areaId: await area(), level: "warn", message: MSG };
    expect(codeOf(await db.act("ops", "advisory.raise", { ...base, firstDay: plus(2), lastDay: plus(1) }))).toBe("invalid");
    expect(codeOf(await db.act("ops", "advisory.raise", { ...base, firstDay: plus(0), lastDay: plus(14) }))).toBe("invalid");
    expect(codeOf(await db.act("ops", "advisory.raise", { ...base, firstDay: plus(-3), lastDay: plus(-1) }))).toBe("invalid");
    expect(codeOf(await db.act("ops", "advisory.raise", { ...base, firstDay: plus(0), lastDay: plus(0), message: "Too short" }))).toBe("invalid");
    expectOk(await db.act("ops", "advisory.raise", { ...base, firstDay: plus(0), lastDay: plus(13) }));
  });

  it("lifting: ops and founder only, with a reason and an audit row, once", async () => {
    const r = expectOk(await db.act("ops", "advisory.raise", { areaId: await area(), firstDay: plus(0), lastDay: plus(0), level: "hide", message: MSG }));
    const id = r.id as string;
    expect(codeOf(await db.act("curator", "advisory.lift", { advisoryId: id, reason: "Roads open" }))).toBe("forbidden");
    expectOk(await db.act("founder", "advisory.lift", { advisoryId: id, reason: "Roads open" }));
    expect((await db.audit("admin.advisory.lift", id))[0]!.detail).toMatchObject({ reason: "Roads open", staff_role: "founder" });
    expect(codeOf(await db.act("ops", "advisory.lift", { advisoryId: id, reason: "Again" }))).toBe("conflict");
    const row = await db.one<{ lifted_at: Date | null }>(`select lifted_at from public.area_advisories where id = $1`, [id]);
    expect(row.lifted_at).not.toBeNull();
  });

  it("changes no plan, pitch, vote, booking or place", async () => {
    const count = async () =>
      db.one<{ n: string }>(`select (select count(*) from public.plans) || '/' || (select count(*) from public.pitches) || '/' ||
                                    (select count(*) from public.votes) || '/' || (select count(*) from public.bookings) as n`);
    const before = await count();
    const place = await db.one<{ listing_status: string; area_id: string | null }>(`select listing_status, area_id from public.places where id = $1`, [db.world.place]);
    expectOk(await db.act("ops", "advisory.raise", { areaId: place.area_id ?? (await area()), firstDay: plus(0), lastDay: plus(0), level: "hide", message: MSG }));
    expect(await count()).toEqual(before);
    expect((await db.one<{ listing_status: string }>(`select listing_status from public.places where id = $1`, [db.world.place])).listing_status).toBe(place.listing_status);
  });

  it("staff of the right role read the rows; members and curators read none; nobody writes directly", async () => {
    expectOk(await db.act("ops", "advisory.raise", { areaId: await area(), firstDay: plus(0), lastDay: plus(0), level: "warn", message: MSG }));
    expect((await db.asUser("founder", `select id from public.area_advisories`)).length).toBe(1);
    expect((await db.asUser("member", `select id from public.area_advisories`)).length).toBe(0);
    expect((await db.asUser("curator", `select id from public.area_advisories`)).length).toBe(0);
    await expect(
      db.asUser("founder", `insert into public.area_advisories (area_id, first_day, last_day, level, message) values ($1, current_date, current_date, 'hide', $2)`, [await area(), MSG]),
    ).rejects.toThrow(/permission denied/);
  });
});
