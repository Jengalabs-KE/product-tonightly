/**
 * Tilly reads events as the service key, which skips row-level security. So each read asks
 * `private.event_is_live` itself: an event only a paused or opted-out source found is not offered
 * (pu2 fix2, review finding 1). Made-up events only.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { nairobi, testEnv, type TestEnv } from "../../../../test/helpers";
import { DbCatalog } from "../catalog";
import { stillShowable } from "../stream";

const WORD = `zq${randomUUID().replace(/[^a-f]/g, "").slice(0, 8)}x`;

let env: TestEnv;
let catalog: DbCatalog;
let city: string;
let venue: string;
let noon: Date;
let to: Date;

let pausedEv: string;
let optedOutEv: string;
let liveSrcEv: string;
let mixedEv: string;
let noSrcEv: string;
const sources: string[] = [];

async function source(): Promise<string> {
  const key = `pu2fix2-${randomUUID().slice(0, 8)}`;
  const [s] = await env.admin.sql<{ id: string }[]>`
    insert into public.sources (key, type, name, url_or_handle, risk_tier, reliability, licence_class, paused, opted_out)
    values (${key}, 'site', ${`Made-up ${key}`}, ${`https://x.example.test/${key}`}, 2, 0.5, 'public_page', false, false)
    returning id`;
  sources.push(s!.id);
  return s!.id;
}

async function event(title: string, sourceIds: string[]): Promise<string> {
  const [e] = await env.admin.sql<{ id: string }[]>`
    insert into public.events (title, category, starts_at, ends_at, city_id, listing_status, label, place_id)
    values (${`Made-up ${WORD} ${title}`}, 'events', ${noon}, ${new Date(noon.getTime() + 3 * 3600_000)}, ${city}, 'live', 'verified', ${venue})
    returning id`;
  for (const sid of sourceIds) {
    await env.admin.sql`insert into public.event_sources (event_id, source_id, url) values (${e!.id}, ${sid}, ${`https://x.example.test/${randomUUID()}`})`;
  }
  return e!.id;
}

beforeAll(async () => {
  env = await testEnv();
  catalog = new DbCatalog(env.deps);
  city = await nairobi(env);
  noon = new Date(Date.now() + 86_400_000);
  noon.setUTCHours(9, 0, 0, 0);
  to = new Date(noon.getTime() + 86_400_000);
  const [area] = await env.admin.sql<{ id: string }[]>`select id from public.areas where city_id = ${city} order by name limit 1`;
  const [p] = await env.admin.sql<{ id: string }[]>`
    insert into public.places (name, category, location, city_id, area_id, listing_status, booking_method, confidence, last_verified)
    values (${`Made-up ${WORD} venue`}, 'food',
            extensions.st_setsrid(extensions.st_makepoint(36.81, -1.268), 4326)::extensions.geography,
            ${city}, ${area!.id}, 'live', 'walk_in', 0.9, now())
    returning id`;
  venue = p!.id;
  // A paused source cannot write, so all three start live and two are switched off after they found events.
  const paused = await source();
  const optedOut = await source();
  const live = await source();
  pausedEv = await event("paused", [paused]);
  optedOutEv = await event("opted-out", [optedOut]);
  liveSrcEv = await event("live", [live]);
  mixedEv = await event("mixed", [paused, live]);
  noSrcEv = await event("no-source", []);
  await env.admin.sql`update public.sources set paused = true where id = ${paused}`;
  await env.admin.sql`update public.sources set opted_out = true where id = ${optedOut}`;
  await env.admin.sql`select ranking.refresh_events(${[pausedEv, optedOutEv, liveSrcEv, mixedEv, noSrcEv]}::uuid[])`;
});

afterAll(async () => {
  await env.close();
});

const day = () => noon.toISOString().slice(0, 10);

describe("Tilly leaves out events from a paused or opted-out source", () => {
  it("find by title: a paused source's event is not returned, an opted-out one neither", async () => {
    expect(await catalog.findByTitle("Nairobi", `Made-up ${WORD} paused`, day())).toBeUndefined();
    expect(await catalog.findByTitle("Nairobi", `Made-up ${WORD} opted-out`, day())).toBeUndefined();
  });

  it("find by title: an event with a live source, a mixed one, or no source row still shows", async () => {
    expect((await catalog.findByTitle("Nairobi", `Made-up ${WORD} live`, day()))?.id).toBe(liveSrcEv);
    expect((await catalog.findByTitle("Nairobi", `Made-up ${WORD} mixed`, day()))?.id).toBe(mixedEv);
    expect((await catalog.findByTitle("Nairobi", `Made-up ${WORD} no-source`, day()))?.id).toBe(noSrcEv);
  });

  it("events at a venue: only the shown ones come back", async () => {
    const res = await catalog.searchEvents({ city: "Nairobi", venueId: venue, from: noon.toISOString(), to: to.toISOString() } as never);
    const got = res.data.map((e) => e.id).sort();
    expect(got).toEqual([liveSrcEv, mixedEv, noSrcEv].sort());
  });

  it("event search: only the shown ones come back", async () => {
    const res = await catalog.searchEvents({ city: "Nairobi", tags: [WORD], from: noon.toISOString(), to: to.toISOString() } as never);
    const got = res.data.map((e) => e.id);
    expect(got).not.toContain(pausedEv);
    expect(got).not.toContain(optedOutEv);
    expect(got).toContain(liveSrcEv);
  });

  it("the last check before an answer is sent drops the paused and opted-out events from a cached answer", async () => {
    const option = (refId: string) => ({ origin: "database", refId, sources: [], cautions: [] });
    const answer = { kind: "options", options: [pausedEv, optedOutEv, liveSrcEv, mixedEv, noSrcEv].map(option) };
    const out = (await stillShowable(env.deps, answer as never)) as unknown as { options: { refId: string }[] };
    expect(out.options.map((o) => o.refId).sort()).toEqual([liveSrcEv, mixedEv, noSrcEv].sort());
  });

  it("an event comes back when its paused source is switched on again", async () => {
    await env.admin.sql`update public.sources set paused = false where id = (select source_id from public.event_sources where event_id = ${pausedEv})`;
    expect((await catalog.findByTitle("Nairobi", `Made-up ${WORD} paused`, day()))?.id).toBe(pausedEv);
  });
});
