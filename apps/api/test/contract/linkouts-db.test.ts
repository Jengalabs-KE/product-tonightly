/** Contract tests: link-outs against the real database (live listings only, links from the record). */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { MemoryLinkoutStore } from "../../../../packages/analytics/src/linkouts";
import { mountLinkouts } from "../../src/modules/linkouts";
import { seedEvent, seedPlaces, testEnv, type TestEnv } from "../helpers";

let env: TestEnv;
let store: MemoryLinkoutStore;
beforeAll(async () => {
  env = await testEnv();
  store = new MemoryLinkoutStore();
  mountLinkouts(env.app, env.deps, { store });
});
afterAll(async () => env.close());

const tap = (path: string) => env.app.request(path, { headers: { "x-forwarded-for": "203.0.113.50" } });

describe("link-outs read from live listings", () => {
  it("place and event links come from the record; hidden listings are not linked to", async () => {
    const [p1] = await seedPlaces(env, 1);
    const e1 = await seedEvent(env, p1!);
    await env.admin.sql`update public.places set website = 'https://grill.example/' where id = ${p1!}`;
    await env.admin.sql`update public.events set ticket_url = 'https://tickets.example/gig' where id = ${e1}`;

    const site = await tap(`/out/place/${p1}/venue_site`);
    expect(site.status).toBe(302);
    expect(site.headers.get("location")).toBe("https://grill.example/");
    const ticket = await tap(`/out/event/${e1}/ticket`);
    expect(ticket.headers.get("location")).toBe("https://tickets.example/gig");
    const map = await tap(`/out/event/${e1}/directions`);
    expect(map.headers.get("location")).toMatch(/^https:\/\/www\.google\.com\/maps\/dir\/\?api=1&destination=-1\.29,36\.78$/);
    expect((await tap(`/out/event/${e1}/ticket?to=${encodeURIComponent("https://evil.example/")}`)).status).toBe(400);

    const counts = (await (await env.app.request(`/events/${e1}/linkouts`)).json()) as { totals: Record<string, number> };
    expect(counts.totals).toEqual({ ticket: 1, venue_site: 0, directions: 1 });

    await env.admin.sql`update public.places set listing_status = 'hidden' where id = ${p1!}`;
    expect((await tap(`/out/place/${p1}/venue_site`)).status).toBe(404);
    expect((await env.app.request(`/places/${p1}/linkouts`)).status).toBe(404);
  });
});
