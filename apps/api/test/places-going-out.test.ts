/** pt26: GET /places with goingOut leaves everyday places out on the server, before the limit. Needs the database. */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { caller, seedPlaces, testEnv, type TestEnv } from "./helpers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => env.close());

describe("GET /places goingOut", () => {
  it("fills the list with going-out places even when the nearest are everyday ones", async () => {
    const ids = await seedPlaces(env, 6);
    // The three nearest to the first seeded point are everyday places.
    await env.admin.sql`update public.places set category = 'other' where id = any (${ids.slice(0, 3)}::uuid[])`;
    const visitor = caller(env);
    const near = `${-1.29},${36.78}`;
    const limit = 3;
    const plain = await visitor.client.call("searchPlaces", { query: { near, radiusM: 50_000, limit } });
    const going = await visitor.client.call("searchPlaces", { query: { near, radiusM: 50_000, limit, goingOut: "true" } });
    // Without goingOut: as before, everyday places are in the list.
    expect(plain.places.some((p) => p.category === "other")).toBe(true);
    // With it: none, and the list is still full, because the server leaves them out before the limit.
    expect(going.places.every((p) => p.category !== "other")).toBe(true);
    expect(going.places).toHaveLength(limit);
  });

  it("a name search without goingOut can still find an everyday place", async () => {
    const [id] = await seedPlaces(env, 1);
    await env.admin.sql`update public.places set category = 'other' where id = ${id!}`;
    const [row] = await env.admin.sql<{ name: string }[]>`select name from public.places where id = ${id!}`;
    const visitor = caller(env);
    const found = await visitor.client.call("searchPlaces", { query: { q: row!.name.slice(-6) } });
    expect(found.places.some((p) => p.id === id)).toBe(true);
  });
});
