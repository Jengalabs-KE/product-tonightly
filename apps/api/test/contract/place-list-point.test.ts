/**
 * The plain place list and the location consent: the phone's own place is left out unless the latest answer is a yes, by
 * the same rule as the feeds. A picked area stays, and a build that does not say where its point is from goes on as before.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { caller, seedPlaces, signIn, testEnv, type Caller, type TestEnv } from "../helpers";

let env: TestEnv;
let word: string;
const HERE = { lat: -1.2155, lng: 36.9155 };
beforeAll(async () => {
  env = await testEnv();
  const [id] = await seedPlaces(env, 1);
  await env.admin.sql`update public.places set location = extensions.st_setsrid(extensions.st_makepoint(${HERE.lng}, ${HERE.lat}), 4326)::extensions.geography where id = ${id!}`;
  const [row] = await env.admin.sql<{ name: string }[]>`select name from public.places where id = ${id!}`;
  word = row!.name;
});
afterAll(async () => env.close());

const answer = (p: Caller, granted: boolean) => p.client.call("recordConsent", { body: { type: "location", granted, wordingVersion: "c-loc-1", surface: "test" } });
/** Whether the list was measured from the point: only then does a place carry its distance. */
async function measured(p: Caller, pointFrom?: "device" | "area" | "map_pick"): Promise<boolean> {
  const { places } = await p.client.call("searchPlaces", { query: { q: word, near: HERE as never, pointFrom, radiusM: 500 } });
  expect(places.length).toBeGreaterThan(0);
  return places[0]!.distanceM !== null;
}

describe("the point of the plain place list", () => {
  it("after a no the phone's own place is left out; a picked one stays, and so does one that says nothing", async () => {
    const p = await signIn(env);
    await answer(p, true);
    expect(await measured(p, "device")).toBe(true);
    await answer(p, false);
    expect(await measured(p, "device")).toBe(false);
    expect([await measured(p, "area"), await measured(p, "map_pick"), await measured(p)]).toEqual([true, true, true]);
    await answer(p, true);
    expect(await measured(p, "device")).toBe(true);
  });

  it("with no answer it is left out too, as on the feeds; signed out nothing changes", async () => {
    expect(await measured(await signIn(env), "device")).toBe(false);
    expect(await measured(caller(env), "device")).toBe(true);
  });
});
