/**
 * pdgmp fix2: a `google_maps_web` source row never labels a card. A place with an `osm` row is labelled
 * "OpenStreetMap"; one with only a `google_maps_web` row says "Plansy listing". Made-up places only.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { seedPlaces, testEnv, type TestEnv } from "../../../../test/helpers";
import { DbCatalog } from "../catalog";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => env.close());

describe("card label ignores google_maps_web", () => {
  it("labels with the other source, or Plansy listing when there is none", async () => {
    const [withOsm, onlyGmaps] = await seedPlaces(env, 2);
    const row = (id: string, source: string) => env.admin.sql`insert into public.place_sources (place_id, source, source_id, licence, attribution)
                         values (${id}, ${source}, ${"test-" + source + "-" + id}, 'test', 'test')`;
    // The source starts paused and refuses new rows; the database is shared, so pause it again after.
    await env.admin.sql`update public.sources set paused = false where key = 'google_maps_web'`;
    try {
      await row(withOsm!, "google_maps_web");
      await row(withOsm!, "osm");
      await row(onlyGmaps!, "google_maps_web");
      const catalog = new DbCatalog(env.deps);
      expect((await catalog.get(withOsm!))!.sources[0]!.label).toBe("OpenStreetMap");
      expect((await catalog.get(onlyGmaps!))!.sources[0]!.label).toBe("Plansy listing");
    } finally {
      await env.admin.sql`update public.sources set paused = true where key = 'google_maps_web'`;
    }
  });
});
