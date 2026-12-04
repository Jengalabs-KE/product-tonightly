import { describe, expect, it } from "vitest";
import { FRIEND_COUNT_FLOOR, FRIEND_COUNT_MAX_ITEMS, readFriendCounts, type FriendCountItem } from "../src/friendCounts.js";
import { readFriendCounts as fromIndex } from "../src/index.js";
import type { Queryable } from "../src/db.js";

// The rules themselves (consent, sharing, blocks, floor, past events) are proved on a real database in
// sql-tests/pbp36_001_friend_counts_test.sql. These tests only cover the thin call: when it asks, what it asks,
// and that nothing but the four count fields comes back. All IDs are made up.
const VIEWER = "00000000-0000-4000-9360-000000000101";
const P1 = "00000000-0000-4000-9360-000000000201";
const P2 = "00000000-0000-4000-9360-000000000202";
const E1 = "00000000-0000-4000-9360-000000000501";

function fake(rows: Record<string, unknown>[]) {
  const calls: { text: string; values: unknown[] }[] = [];
  const db: Queryable = {
    async query(text, values) {
      calls.push({ text, values: values ?? [] });
      return { rows } as never;
    },
  };
  return { db, calls };
}

describe("readFriendCounts: when it asks", () => {
  it("is exported from the package index", () => {
    expect(fromIndex).toBe(readFriendCounts);
    expect(FRIEND_COUNT_FLOOR).toBe(2);
  });

  it("signed out: nothing, and no query", async () => {
    const { db, calls } = fake([]);
    const items: FriendCountItem[] = [{ kind: "place", id: P1 }];
    expect(await readFriendCounts(db, null, items)).toEqual([]);
    expect(await readFriendCounts(db, undefined, items)).toEqual([]);
    expect(await readFriendCounts(db, "", items)).toEqual([]);
    expect(calls).toHaveLength(0);
  });

  it("an empty list, or one with nothing valid in it: nothing, and no query", async () => {
    const { db, calls } = fake([]);
    expect(await readFriendCounts(db, VIEWER, [])).toEqual([]);
    const junk = [{ kind: "person", id: P1 }, { kind: "place", id: "nope" }, { kind: "place" }, null] as unknown as FriendCountItem[];
    expect(await readFriendCounts(db, VIEWER, junk)).toEqual([]);
    expect(calls).toHaveLength(0);
  });

  it("takes no time argument: the function has three parameters", () => {
    expect(readFriendCounts.length).toBe(3);
  });
});

describe("readFriendCounts: what it asks", () => {
  it("calls ranking.friend_counts with the viewer, the clean list and the current time", async () => {
    const { db, calls } = fake([]);
    const before = Date.now();
    await readFriendCounts(db, VIEWER, [
      { kind: "place", id: P1 },
      { kind: "place", id: P1.toUpperCase() },
      { kind: "event", id: E1 },
      { kind: "person", id: P2 } as unknown as FriendCountItem,
    ]);
    const after = Date.now();
    expect(calls).toHaveLength(1);
    expect(calls[0]!.text).toContain("ranking.friend_counts(");
    expect(calls[0]!.values[0]).toBe(VIEWER);
    expect(JSON.parse(String(calls[0]!.values[1]))).toEqual([
      { kind: "place", id: P1 },
      { kind: "event", id: E1 },
    ]);
    const sent = new Date(String(calls[0]!.values[2])).getTime();
    expect(sent).toBeGreaterThanOrEqual(before);
    expect(sent).toBeLessThanOrEqual(after);
    expect(calls[0]!.values).toHaveLength(3);
  });

  it("asks about at most 500 items", async () => {
    const { db, calls } = fake([]);
    const many: FriendCountItem[] = Array.from({ length: 700 }, (_, i) => ({
      kind: "place" as const,
      id: `00000000-0000-4000-9360-${String(i + 1).padStart(12, "0")}`,
    }));
    await readFriendCounts(db, VIEWER, many);
    expect(JSON.parse(String(calls[0]!.values[1]))).toHaveLength(FRIEND_COUNT_MAX_ITEMS);
  });
});

describe("readFriendCounts: what comes back", () => {
  it("maps rows to four fields and nothing else (a person ID in a row never leaves)", async () => {
    const { db } = fake([
      { kind: "place", id: P1, going: 5, saved: 2, person_id: "00000000-0000-4000-9360-000000000102", handle: "test_a", name: "Test A" },
      { kind: "event", id: E1, going: "2", saved: "0" },
    ]);
    const out = await readFriendCounts(db, VIEWER, [{ kind: "place", id: P1 }, { kind: "event", id: E1 }]);
    expect(out).toEqual([
      { kind: "place", id: P1, going: 5, saved: 2 },
      { kind: "event", id: E1, going: 2, saved: 0 },
    ]);
    for (const row of out) expect(Object.keys(row).sort()).toEqual(["going", "id", "kind", "saved"]);
    expect(JSON.stringify(out)).not.toMatch(/handle|person|name|test_a/);
  });

  it("counts under 2 are 0, and a row with nothing left is dropped (the floor holds even if a row says 1)", async () => {
    const { db } = fake([
      { kind: "place", id: P1, going: 1, saved: 1 },
      { kind: "place", id: P2, going: 1, saved: 4 },
      { kind: "event", id: E1, going: 0, saved: 0 },
    ]);
    const out = await readFriendCounts(db, VIEWER, [{ kind: "place", id: P1 }, { kind: "place", id: P2 }, { kind: "event", id: E1 }]);
    expect(out).toEqual([{ kind: "place", id: P2, going: 0, saved: 2 }]);
  });

  it("only 0, 2 or 5 ever comes back: 1 to 0, 3 and 4 to 2, 6 and more to 5, junk to 0", async () => {
    const values = [0, 1, 2, 3, 4, 5, 6, 7, 500, 2.9, 4.99, -3, "3", "5", "x", null, undefined, Number.NaN, Number.POSITIVE_INFINITY];
    const rows = values.map((v, i) => ({
      kind: "place",
      id: `00000000-0000-4000-9360-${String(i + 1).padStart(12, "0")}`,
      going: v,
      saved: 5,
    }));
    const { db } = fake(rows);
    const asked: FriendCountItem[] = rows.map((r) => ({ kind: "place", id: r.id }));
    const out = await readFriendCounts(db, VIEWER, asked);
    expect(out).toHaveLength(rows.length);
    for (const row of out) {
      expect([0, 2, 5]).toContain(row.going);
      expect([0, 2, 5]).toContain(row.saved);
    }
    const byId = new Map(out.map((o) => [o.id, o.going]));
    const want = [0, 0, 2, 2, 2, 5, 5, 5, 5, 2, 2, 0, 2, 5, 0, 0, 0, 0, 0];
    values.forEach((_, i) => expect(byId.get(rows[i]!.id)).toBe(want[i]));
  });

  it("drops rows for items that were not asked about, and repeats", async () => {
    const { db } = fake([
      { kind: "place", id: P2, going: 5, saved: 5 },
      { kind: "place", id: P1, going: 2, saved: 0 },
      { kind: "place", id: P1, going: 9, saved: 9 },
      { kind: "person", id: P1, going: 9, saved: 9 },
    ]);
    const out = await readFriendCounts(db, VIEWER, [{ kind: "place", id: P1 }]);
    expect(out).toEqual([{ kind: "place", id: P1, going: 2, saved: 0 }]);
  });

  it("no rows from the database (consent off, nothing shared) is an empty list", async () => {
    const { db, calls } = fake([]);
    expect(await readFriendCounts(db, VIEWER, [{ kind: "place", id: P1 }])).toEqual([]);
    expect(calls).toHaveLength(1);
  });
});
