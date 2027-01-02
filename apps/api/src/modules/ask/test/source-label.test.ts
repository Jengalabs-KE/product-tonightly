/**
 * pdgmp fix2: a `google_maps_web` source row never labels a card. A place with an `osm` row is labelled
 * "OpenStreetMap"; one with only a `google_maps_web` row says "Plansy listing". Made-up places only.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ownWebsite, seedPlaces, testEnv, type TestEnv } from "../../../../test/helpers";
import type { FinderAnswer } from "../agents";
import { DbCatalog } from "../catalog";
import { stillShowable } from "../stream";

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

describe("the source name goes with its own link (U45)", () => {
  it("credits the data source on our listing, and names the venue's site as theirs", async () => {
    const [id] = await seedPlaces(env, 1);
    await ownWebsite(env, id!, "https://venue.example");
    await env.admin.sql`insert into public.place_sources (place_id, source, source_id, licence, attribution)
                        values (${id!}, 'osm', ${"test-osm-site-" + id}, 'test', 'test')`;
    const [first, site] = (await new DbCatalog(env.deps).get(id!))!.sources;
    expect(first).toMatchObject({ label: "OpenStreetMap", url: `/places/${id}` });
    // The site's link carries no date of ours and no other source's name.
    expect(site).toEqual({ url: "https://venue.example", label: "Their website", seenAt: "" });
  });

  it("names no website that nobody checked, and a saved answer loses one that lost its mark (pxl6r)", async () => {
    const [id] = await seedPlaces(env, 1);
    await env.admin.sql`update public.places set website = 'https://unchecked.example' where id = ${id!}`;
    const catalog = new DbCatalog(env.deps);
    const labels = async () => (await catalog.get(id!))!.sources.map((s) => s.label);
    expect(await labels()).not.toContain("Their website");

    await ownWebsite(env, id!, "https://unchecked.example");
    const sources = (await catalog.get(id!))!.sources;
    expect(sources.map((s) => s.label)).toContain("Their website");
    const saved = { kind: "options", options: [{ refId: id, origin: "database", kind: "place", title: "Made-up", sources }] } as unknown as FinderAnswer;
    const sent = async () => {
      const a = await stillShowable(env.deps, saved);
      return a.kind === "options" ? a.options[0]!.sources : [];
    };
    expect(await sent()).toEqual(sources);
    await env.admin.sql`delete from public.place_website_checks where place_id = ${id!}`;
    expect((await sent()).map((s) => s.url)).toEqual([`/places/${id}`]);
  });
});
