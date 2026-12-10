/**
 * Categories (ps203) against the local database: the review queue, the staff action and its audit
 * row, and the rule that the sorting job never overwrites a person. Needs the ps203 migration
 * (supabase/migrations/20261209140300_ps203_place_kinds.sql) applied to the local database.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { Db, codeOf } from "./harness.ts";

const db = new Db();
beforeAll(() => db.open());
afterAll(() => db.close());
beforeEach(() => db.savepoint());
afterEach(() => db.rollbackTo());

async function overturePlace(name: string, category: string): Promise<string> {
  const src = (await db.one<{ id: string }>(`select id from public.sources where key = 'overture'`)).id;
  return db.placeFrom(src, name, category, -1.27, 36.8);
}

const record = (place: string, verdict: string, method = "mapped", conf = 0.9, suggested: string | null = null) =>
  db.one<{ r: string }>(`select private.place_kind_record($1, $2, $3, $4, 'test', '{}', $5) as r`, [place, verdict, method, conf, suggested]);

const category = async (place: string) => (await db.one<{ category: string }>(`select category from public.places where id = $1`, [place])).category;

describe("the Categories queue and action", () => {
  it("a doubtful place waits in the queue, and a curator's choice sets it, with an audit row", async () => {
    const place = await overturePlace("Test Mystery Spot", "other");
    expect((await record(place, "review", "model", 0.4, "lounge")).r).toBe("review");

    const seen = await db.asUser<{ place_id: string; suggested: string }>("curator",
      `select place_id, suggested from public.admin_place_kind_queue where place_id = $1`, [place]);
    expect(seen).toEqual([{ place_id: place, suggested: "lounge" }]);
    expect(await db.asUser("member", `select place_id from public.admin_place_kind_queue where place_id = $1`, [place])).toEqual([]);

    expect(codeOf(await db.act("moderator", "placeKind.set", { placeId: place, kind: "lounge" }))).toBe("forbidden");
    expect(codeOf(await db.act("member", "placeKind.set", { placeId: place, kind: "lounge" }))).toBe("forbidden");
    const out = await db.ok("curator", "placeKind.set", { placeId: place, kind: "lounge", reason: "checked the menu" });
    expect(out).toMatchObject({ id: place, kind: "lounge", state: "sorted", category: "nightlife" });
    expect(await category(place)).toBe("nightlife");

    const audit = await db.audit("admin.place_kind.set", place);
    expect(audit).toHaveLength(1);
    expect(audit[0]!.actor).toBe(db.world.users.curator);
    expect(audit[0]!.detail).toMatchObject({ kind: "lounge", category_before: "other", category_after: "nightlife", staff_role: "curator" });
    expect(await db.asUser("curator", `select place_id from public.admin_place_kind_queue where place_id = $1`, [place])).toEqual([]);
  });

  it("the job never overwrites a person's decision", async () => {
    const place = await overturePlace("Test Corner Bar", "drinks");
    await db.ok("curator", "placeKind.set", { placeId: place, kind: "bar" });
    expect((await record(place, "everyday", "mapped", 0.95)).r).toBe("kept");
    expect(await category(place)).toBe("drinks");
    const row = await db.one<{ kind: string; method: string }>(`select kind, method from public.place_kinds where place_id = $1`, [place]);
    expect(row).toEqual({ kind: "bar", method: "person" });
  });

  it("an everyday ruling hides the place as our value; a source reload does not undo it", async () => {
    const place = await overturePlace("Test Office Hub", "business");
    expect((await record(place, "everyday")).r).toBe("sorted");
    expect(await category(place)).toBe("other");
    await db.q(`select set_config('tonightly.source', 'overture', true)`);
    await db.q(`update public.places set category = 'business', last_seen = now() where id = $1`, [place]);
    await db.q(`select set_config('tonightly.source', '', true)`);
    expect(await category(place)).toBe("other");
  });

  it("refuses a value off the list in the database too", async () => {
    const place = await overturePlace("Test Place", "other");
    await expect(db.q(`select private.admin_place_kind_set($1, $2, 'nightclub')`, [db.world.users.curator, place])).rejects.toMatchObject({ code: "22023" });
  });
});
