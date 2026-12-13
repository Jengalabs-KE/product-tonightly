import { describe, expect, it } from "vitest";
import { adminActions, canRun, PLACE_KIND_DECISIONS, PLACE_KINDS } from "../../src/contract/admin.ts";
import { buildCall, runSqlAction, type SqlRunner } from "../../src/server/api/local.ts";
import { canOpen, screensFor } from "../../src/lib/roles.ts";
import { KIND_LABELS, kindLabel, kindTotals, sourceCategory } from "../../app/(console)/categories/kinds.ts";

const uuid = "00000000-0000-4000-8000-000000203001";
const set = adminActions["placeKind.set"].input;

describe("the Categories action (ps203)", () => {
  it("takes only the nine kinds, or outside the list", () => {
    expect(PLACE_KINDS).toEqual(["restaurant", "bar", "club", "lounge", "cafe", "rooftop", "live_music", "event_venue", "everyday"]);
    for (const kind of PLACE_KIND_DECISIONS) expect(set.safeParse({ placeId: uuid, kind }).success, kind).toBe(true);
    for (const kind of ["nightclub", "museum", "Bar", "other", "food", "", "bar; drop table places"]) {
      expect(set.safeParse({ placeId: uuid, kind }).success, kind).toBe(false);
    }
    expect(set.safeParse({ placeId: "not-a-uuid", kind: "bar" }).success).toBe(false);
    expect(set.safeParse({ placeId: uuid }).success).toBe(false);
    expect(set.safeParse({ placeId: uuid, kind: "bar", category: "food" }).success).toBe(false);
    expect(set.safeParse({ placeId: uuid, kind: "bar", reason: "ok" }).success).toBe(false);
    expect(set.safeParse({ placeId: uuid, kind: "bar", reason: "checked the menu" }).success).toBe(true);
  });

  it("is for curators, ops and the founder; not moderators", () => {
    expect(canRun("placeKind.set", ["curator"])).toBe(true);
    expect(canRun("placeKind.set", ["ops"])).toBe(true);
    expect(canRun("placeKind.set", ["founder"])).toBe(true);
    expect(canRun("placeKind.set", ["moderator"])).toBe(false);
    expect(canRun("placeKind.set", [])).toBe(false);
    expect(canOpen("categories", ["curator"])).toBe(true);
    expect(canOpen("categories", ["moderator"])).toBe(false);
    expect(screensFor(["moderator"])).not.toContain("categories");
  });

  it("calls the one database function, which checks the role again and writes the audit row", async () => {
    const c = buildCall("placeKind.set", { placeId: uuid, kind: "everyday" });
    expect(c.text).toBe("select private.admin_place_kind_set($1::uuid, $2, $3, $4) as result");
    expect(c.values).toEqual([uuid, "everyday", null]);
    const seen: string[] = [];
    const db: SqlRunner = {
      async query(text) {
        seen.push(text);
        if (text.startsWith("select private.")) throw Object.assign(new Error("not allowed for this staff role"), { code: "42501" });
        return { rows: [] };
      },
    };
    const r = await runSqlAction(db, uuid, "placeKind.set", { placeId: uuid, kind: "bar" });
    expect(r).toEqual({ ok: false, error: { code: "forbidden", message: "not allowed for this staff role" } });
    expect(seen).toContain("set local role service_role");
  });
});

describe("the Categories page helpers", () => {
  it("has a plain label for every decision", () => {
    expect(Object.keys(KIND_LABELS).sort()).toEqual([...PLACE_KIND_DECISIONS].sort());
    expect(kindLabel("live_music")).toBe("Live music");
    expect(kindLabel("nonsense")).toBe("—");
    expect(kindLabel(null)).toBe("—");
  });

  it("shows the source's words without repeats", () => {
    expect(sourceCategory({ subcategory: "bar", source_words: ["bar", "food_and_drink", "amenity=bar"] })).toBe("bar, food_and_drink, amenity=bar");
    expect(sourceCategory({ subcategory: null, source_words: null })).toBe("none");
  });

  it("adds up the tiles", () => {
    const t = kindTotals([
      { state: "pending", kind: null, places: 10 },
      { state: "sorted", kind: "bar", places: 4 },
      { state: "sorted", kind: "everyday", places: 7 },
      { state: "outside", kind: null, places: 2 },
      { state: "review", kind: null, places: 3 },
    ]);
    expect(t).toEqual({ pending: 10, sorted: 11, everyday: 7, outside: 2, review: 3 });
  });
});
