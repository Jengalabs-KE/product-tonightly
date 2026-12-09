/** ps14: the API's copy of the console's collection contract says the same as the console's. No database. */
import { randomUUID } from "node:crypto";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { collectionActions, errorCodeFromSqlState } from "../../src/modules/admin/contract";
import { buildAdminCall } from "../../src/modules/admin";

type Spec = { roles: readonly string[]; input: { safeParse(v: unknown): { success: boolean; data?: unknown } }; sql: { fn: string; args: readonly string[] } };

// Loaded by path: the console's files are compiled with the console's own TypeScript settings.
const CONSOLE = resolve(__dirname, "../../../admin/src");
const load = async <T>(file: string) => (await import(/* @vite-ignore */ `${CONSOLE}/${file}`)) as T;

const id = randomUUID();
const def = { slug: "a-b", title: " T ", occasion: "o", kind: "places", min_items: 1, max_items: 2, recheck_days: 30, never: [{ text: "x", check: null }], extra: 1 };
const SAMPLES: Record<keyof typeof collectionActions, unknown[]> = {
  "collection.define": [{ definitions: [def] }, { definitions: [] }, { definitions: [{ ...def, kind: "people" }] }, { definitions: [{ ...def, min_items: 0 }] }],
  "collection.start": [{ slug: "big-table" }, { slug: "Big Table" }, {}],
  "collection.add": [{ collectionId: id, placeId: id }, { collectionId: id, placeId: "11111111-1111-1111-1111-111111111111", confirmed: ["must:0"] }, { collectionId: id, placeId: id, confirmed: ["all"] }],
  "collection.remove": [{ collectionId: id, placeId: id, reason: " closed " }, { collectionId: id, placeId: id, reason: "no" }],
  "collection.addEvent": [{ collectionId: id, eventId: id }, { collectionId: id, placeId: id }],
  "collection.removeEvent": [{ collectionId: id, eventId: id, reason: "over" }, { collectionId: id, eventId: id }],
  "collection.publish": [{ collectionId: id, actorId: id }, { collectionId: "x" }, null],
  "collection.unpublish": [{ collectionId: id, reason: "wrong list" }, { collectionId: id, reason: "x".repeat(501) }],
};

describe("the API and the console agree", () => {
  it("on the actions, who may run them, the database functions and what input they take", async () => {
    const theirs = (await load<{ collectionActions: Record<string, Spec> }>("collections/contract.ts")).collectionActions;
    const ours = collectionActions as unknown as Record<string, Spec>;
    expect(Object.keys(ours).sort()).toEqual(Object.keys(theirs).sort());
    for (const [name, spec] of Object.entries(theirs)) {
      expect([...ours[name]!.roles], name).toEqual([...spec.roles]);
      expect(ours[name]!.sql, name).toEqual(spec.sql);
      for (const sample of SAMPLES[name as keyof typeof SAMPLES]) {
        const a = ours[name]!.input.safeParse(sample);
        const b = spec.input.safeParse(sample);
        expect(a.success, `${name} ${JSON.stringify(sample)}`).toBe(b.success);
        if (a.success) expect(a.data, name).toEqual(b.data);
      }
    }
  });

  it("on the error codes", async () => {
    const theirs = await load<{ errorCodeFromSqlState(s: string | undefined): string }>("contract/admin.ts");
    for (const s of ["42501", "P0002", "P0001", "55000", "23505", "40001", "40P01", "22023", "22P02", "22007", "22008", "22003", "23514", "23502", "23503", "42P01", undefined])
      expect(errorCodeFromSqlState(s), String(s)).toBe(theirs.errorCodeFromSqlState(s));
  });

  it("every action builds a call with one placeholder per value", () => {
    for (const name of Object.keys(collectionActions) as (keyof typeof collectionActions)[]) {
      const call = buildAdminCall(name, id, {});
      expect(call.values).toHaveLength(collectionActions[name].sql.args.length + 1);
      expect(new Set(call.text.match(/\$\d+/g)).size).toBe(call.values.length);
    }
  });
});
