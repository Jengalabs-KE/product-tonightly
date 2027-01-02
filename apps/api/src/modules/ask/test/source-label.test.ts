/**
 * pdgmp fix2: a `google_maps_web` source row never labels a card. A place with an `osm` row is labelled
 * "OpenStreetMap"; one with only a `google_maps_web` row says "Plansy listing". Made-up places only.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ownWebsite, seedEvent, seedPlaces, testEnv, type TestEnv } from "../../../../test/helpers";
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

  it("gives no ticket link on its place's unchecked site, and a saved answer loses one; a seller's own stays (pxl6r)", async () => {
    const [id] = await seedPlaces(env, 1);
    const gig = await seedEvent(env, id!);
    const site = "https://unchecked.example";
    const ticket = `${site}/tickets/1`;
    await env.admin.sql`update public.places set website = ${site} where id = ${id!}`;
    await env.admin.sql`update public.events set ticket_url = ${ticket} where id = ${gig}`;
    const read = async () => (await new DbCatalog(env.deps).getEvent(gig))!;
    expect((await read()).ticketUrl).toBeUndefined();
    await ownWebsite(env, id!, site);
    const e = await read();
    expect([e.ticketUrl, e.sources.map((s) => s.url)]).toEqual([ticket, [`/events/${gig}`, ticket]]);

    const actions = [{ kind: "plan_this" }, { kind: "tickets", url: ticket }, { kind: "save" }];
    const saved = { kind: "options", options: [{ refId: gig, origin: "database", kind: "event", title: "Made-up", sources: e.sources, actions }] } as unknown as FinderAnswer;
    const sent = async (a: FinderAnswer = saved) => {
      const r = await stillShowable(env.deps, a);
      return r.kind === "options" ? r.options[0]! : undefined;
    };
    expect(await sent()).toMatchObject({ sources: e.sources, actions });
    await env.admin.sql`delete from public.place_website_checks where place_id = ${id!}`;
    const now = (await sent())!;
    expect(now.sources.map((s) => s.url)).toEqual([`/events/${gig}`]);
    expect(now.actions.map((x) => x.kind)).toEqual(["plan_this", "save"]);
    // The same link, saved without its "https://" (pxl6r-fix2).
    const bare = JSON.parse(JSON.stringify(saved).replaceAll(ticket, ticket.replace("https://", ""))) as FinderAnswer;
    expect(JSON.stringify(await sent(bare))).not.toContain("unchecked.example");
    const other = JSON.parse(JSON.stringify(saved).replaceAll(ticket, "https://seller.example/e/1")) as FinderAnswer;
    expect((await sent(other))!.actions).toHaveLength(3);
  });
});
