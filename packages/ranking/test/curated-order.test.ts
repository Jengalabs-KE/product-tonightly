import { describe, expect, it } from "vitest";
import { createRanking } from "../src/client.js";
import type { Queryable } from "../src/db.js";

/** A published collection reads in the order the curator built it, not by score. Made-up IDs only. */
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const COLLECTION = id(900);
const row = (n: number, score: number, kind = "place") => ({ kind, id: id(n), score, parts: {}, flags: [], display: {} });

/** `items` is what public.curated_collections holds; null stands for "not a published curated collection". */
function fakeDb(rows: unknown[], items: unknown[] | null): Queryable {
  return {
    async query(text) {
      if (text.includes("ranking.settings")) return { rows: [{ s: { mix: { page: 10 } } }] } as never;
      if (text.includes("public.curated_collections")) return { rows: items ? [{ items }] : [] } as never;
      if (text.includes("ranking.feed")) return { rows } as never;
      return { rows: [] } as never;
    },
  };
}

const ids = async (db: Queryable, pageSize?: number, page?: number) =>
  (await createRanking({ db }).feed(null, "collections", { collectionId: COLLECTION, pageSize, page })).items.map((i) => i.id);

describe("the order of a curated collection", () => {
  const byScore = [row(3, 0.9), row(1, 0.6), row(2, 0.3)];

  it("follows the curator's list, whatever each venue scores", async () => {
    const items = [{ place_id: id(1) }, { place_id: id(2) }, { place_id: id(3) }];
    expect(await ids(fakeDb(byScore, items))).toEqual([id(1), id(2), id(3)]);
  });

  it("keeps that order across pages", async () => {
    const items = [{ place_id: id(1) }, { place_id: id(2) }, { place_id: id(3) }];
    expect(await ids(fakeDb(byScore, items), 2, 0)).toEqual([id(1), id(2)]);
    expect(await ids(fakeDb(byScore, items), 2, 1)).toEqual([id(3)]);
  });

  it("orders events the same way, and leaves out nothing the list does not name", async () => {
    const items = [{ event_id: id(2) }, { event_id: id(1) }];
    const rows = [row(1, 0.9, "event"), row(4, 0.8, "event"), row(2, 0.1, "event")];
    expect(await ids(fakeDb(rows, items))).toEqual([id(2), id(1), id(4)]);
  });

  it("leaves a list that is not a published curated collection in score order", async () => {
    expect(await ids(fakeDb(byScore, null))).toEqual([id(3), id(1), id(2)]);
  });
});
