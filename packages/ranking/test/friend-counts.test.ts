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
const AT = new Date("2026-12-10T15:00:00Z");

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
    expect(await readFriendCounts(db, null, items, AT)).toEqual([]);
    expect(await readFriendCounts(db, undefined, items, AT)).toEqual([]);
    expect(await readFriendCounts(db, "", items, AT)).toEqual([]);
    expect(calls).toHaveLength(0);
  });

  it("an empty list, or one with nothing valid in it: nothing, and no query", async () => {
    const { db, calls } = fake([]);
    expect(await readFriendCounts(db, VIEWER, [], AT)).toEqual([]);
    const junk = [{ kind: "person", id: P1 }, { kind: "place", id: "nope" }, { kind: "place" }, null] as unknown as FriendCountItem[];
    expect(await readFriendCounts(db, VIEWER, junk, AT)).toEqual([]);
    expect(calls).toHaveLength(0);
  });

  it("a time that is not a time is refused", async () => {
    const { db } = fake([]);
    await expect(readFriendCounts(db, VIEWER, [{ kind: "place", id: P1 }], new Date("nope"))).rejects.toThrow(/time/);
  });
});

describe("readFriendCounts: what it asks", () => {
  it("calls ranking.friend_counts with the viewer, the clean list and the time", async () => {
    const { db, calls } = fake([]);
    await readFriendCounts(
      db,
      VIEWER,
      [
        { kind: "place", id: P1 },
        { kind: "place", id: P1.toUpperCase() },
        { kind: "event", id: E1 },
        { kind: "person", id: P2 } as unknown as FriendCountItem,
      ],
      AT,
    );
    expect(calls).toHaveLength(1);
    expect(calls[0]!.text).toContain("ranking.friend_counts(");
    expect(calls[0]!.values[0]).toBe(VIEWER);
    expect(JSON.parse(String(calls[0]!.values[1]))).toEqual([
      { kind: "place", id: P1 },
      { kind: "event", id: E1 },
    ]);
    expect(calls[0]!.values[2]).toBe("2026-12-10T15:00:00.000Z");
  });

  it("asks about at most 500 items", async () => {
    const { db, calls } = fake([]);
    const many: FriendCountItem[] = Array.from({ length: 700 }, (_, i) => ({
      kind: "place" as const,
      id: `00000000-0000-4000-9360-${String(i + 1).padStart(12, "0")}`,
    }));
    await readFriendCounts(db, VIEWER, many, AT);
    expect(JSON.parse(String(calls[0]!.values[1]))).toHaveLength(FRIEND_COUNT_MAX_ITEMS);
  });
});

describe("readFriendCounts: what comes back", () => {
  it("maps rows to four fields and nothing else (a person ID in a row never leaves)", async () => {
    const { db } = fake([
      { kind: "place", id: P1, going: 3, saved: 2, person_id: "00000000-0000-4000-9360-000000000102", handle: "test_a", name: "Test A" },
      { kind: "event", id: E1, going: "2", saved: "0" },
    ]);
    const out = await readFriendCounts(db, VIEWER, [{ kind: "place", id: P1 }, { kind: "event", id: E1 }], AT);
    expect(out).toEqual([
      { kind: "place", id: P1, going: 3, saved: 2 },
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
    const out = await readFriendCounts(db, VIEWER, [{ kind: "place", id: P1 }, { kind: "place", id: P2 }, { kind: "event", id: E1 }], AT);
    expect(out).toEqual([{ kind: "place", id: P2, going: 0, saved: 4 }]);
  });

  it("drops rows for items that were not asked about, and repeats", async () => {
    const { db } = fake([
      { kind: "place", id: P2, going: 5, saved: 5 },
      { kind: "place", id: P1, going: 2, saved: 0 },
      { kind: "place", id: P1, going: 9, saved: 9 },
      { kind: "person", id: P1, going: 9, saved: 9 },
    ]);
    const out = await readFriendCounts(db, VIEWER, [{ kind: "place", id: P1 }], AT);
    expect(out).toEqual([{ kind: "place", id: P1, going: 2, saved: 0 }]);
  });

  it("no rows from the database (consent off, nothing shared) is an empty list", async () => {
    const { db, calls } = fake([]);
    expect(await readFriendCounts(db, VIEWER, [{ kind: "place", id: P1 }], AT)).toEqual([]);
    expect(calls).toHaveLength(1);
  });
});
